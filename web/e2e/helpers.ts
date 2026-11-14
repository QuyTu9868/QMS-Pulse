/* eslint-disable @typescript-eslint/no-explicit-any */
// Công cụ cho test đầu cuối: ví giả lập nối vào chain Hardhat, đọc số dư qua RPC, tạo lần kẹt.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { test as base, expect, type Page } from "@playwright/test";

const ENV = fs.readFileSync(path.join(__dirname, "../.env.local"), "utf8");
const env = (k: string) => ENV.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]?.trim() ?? "";

export const COVER = env("NEXT_PUBLIC_COVER_ADDRESS");
export const USDC = env("NEXT_PUBLIC_USDC_ADDRESS");
export const ACC = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"; // tài khoản số 0 của Hardhat, tiền test
export const ACC2 = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"; // tài khoản số 1: có ETH giả nhưng chưa có USDC, dùng cho "người dùng mới"
const RPC = "http://127.0.0.1:8545";

export async function rpc(method: string, params: unknown[] = []) {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = (await r.json()) as { result?: string; error?: { message: string } };
  if (j.error) throw new Error(j.error.message);
  return j.result as string;
}

/** Số dư USDC (đơn vị USDC) của một địa chỉ */
export async function usdcOf(addr: string): Promise<number> {
  const data = "0x70a08231" + addr.slice(2).toLowerCase().padStart(64, "0");
  return Number(BigInt(await rpc("eth_call", [{ to: USDC, data }, "latest"]))) / 1e6;
}

/** Tạo một lần chain bị kẹt `gap` giây (sau vài block bình thường) */
export function stall(gap = 70) {
  execSync("npx hardhat run scripts/stall-local.js --network localhost", {
    cwd: path.join(__dirname, "../../contracts"),
    env: { ...process.env, GAP: String(gap) },
    stdio: "pipe",
  });
}

/** Ví giả lập: ký bằng tài khoản Hardhat số 0 qua RPC, cho phép đổi mạng và từ chối giao dịch tiếp theo */
async function installWallet(page: Page) {
  await page.context().exposeFunction("__rpc", async (method: string, params: unknown[]) => {
    try {
      return { result: await rpc(method, params) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  });
  await page.context().addInitScript(({ ACC }) => {
    const mock: any = { chainId: "0x7a69", account: ACC, rejectNext: false, listeners: {} };
    (window as any).__mock = mock;
    mock.setChain = (hex: string) => {
      mock.chainId = hex;
      (mock.listeners.chainChanged || []).forEach((f: any) => f(hex));
    };
    mock.setAccount = (addr: string) => {
      mock.account = addr;
      (mock.listeners.accountsChanged || []).forEach((f: any) => f([addr]));
    };
    (window as any).ethereum = {
      isMetaMask: true,
      request: async ({ method, params }: { method: string; params?: any[] }) => {
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [mock.account];
        if (method === "eth_chainId") return mock.chainId;
        if (method === "net_version") return String(parseInt(mock.chainId, 16));
        if (method === "wallet_switchEthereumChain") { mock.setChain(params![0].chainId); return null; }
        if (["wallet_addEthereumChain", "wallet_requestPermissions", "wallet_revokePermissions"].includes(method)) return null;
        if (method === "eth_sendTransaction" && mock.rejectNext) {
          mock.rejectNext = false;
          const e: any = new Error("User rejected the request.");
          e.code = 4001;
          throw e;
        }
        if (method === "eth_sendTransaction") params = [{ ...params![0], from: mock.account }]; // ký bằng tài khoản đang chọn
        const r = await (window as any).__rpc(method, params || []);
        if (r.error) { const e: any = new Error(r.error); e.code = -32000; throw e; }
        return r.result;
      },
      on: (ev: string, fn: any) => { (mock.listeners[ev] ||= []).push(fn); },
      removeListener: (ev: string, fn: any) => { mock.listeners[ev] = (mock.listeners[ev] || []).filter((f: any) => f !== fn); },
    };
  }, { ACC });
}

/** test có sẵn ví giả lập và tự ghi lại lỗi javascript chưa được bắt của trang */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: async ({}, run) => { await run([]); },
  page: async ({ page, pageErrors }, run) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await installWallet(page);
    await run(page);
  },
});
export { expect };

// ------------------------------------------------------------------ thao tác dùng chung

/** Vào trang giới thiệu, kết nối ví, chờ bảng theo dõi tải xong */
export async function connect(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Connect wallet to start" }).click();
  await page.getByText("MetaMask", { exact: true }).first().click();
  await page.waitForURL("**/app");
  await expect(page.getByText("since the last block")).toBeVisible();
  await expect(page.getByText(/Reading the last blocks/)).toHaveCount(0, { timeout: 90_000 });
}

export const tickets = (page: Page) => page.locator('article[aria-label^="Ticket"]');
export const stamps = (page: Page, text: string) => page.locator(".stamp", { hasText: text });
// Chỉ tìm trong quầy bán gói, vì các bảng khác cũng có chuỗi giờ như "1:00"
export const marketRow = (page: Page, text: string) => page.locator('section[aria-labelledby="desk-title"] tr', { hasText: text }).first();

/** Mua một gói: chọn thị trường, nhập số tiền, approve rồi mua, chờ vé mới xuất hiện */
export async function buy(page: Page, rowText: string, stake: string) {
  const before = await tickets(page).count();
  await marketRow(page, rowText).getByRole("button", { name: "Buy" }).click();
  await page.locator("#stake").fill(stake);
  await page.getByRole("button", { name: `Approve ${stake} USDC` }).click();
  await expect(page.getByRole("button", { name: "Buy cover" })).toBeVisible();
  await page.getByRole("button", { name: "Buy cover" }).click();
  await expect(tickets(page)).toHaveCount(before + 1);
}
