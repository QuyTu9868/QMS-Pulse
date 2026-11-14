// Bộ test đầu cuối của QMS Pulse trên chain giả lập Hardhat (tiền test), ví giả lập ký bằng tài khoản Hardhat số 0.
// Chain được dựng bởi contracts/scripts/seed-local.js: quỹ nạp sẵn 3 USDC, 3 thị trường (60s/1h, 60s/6h, 40s/1h),
// lịch sử có 3 lần kẹt (71s, 63s, 46s). Các test trong nhóm "luồng chính" chạy nối tiếp trên cùng trạng thái.
import { ACC, ACC2, COVER, buy, connect, expect, marketRow, stall, stamps, test, tickets, usdcOf } from "./helpers";

test.afterEach(async ({ pageErrors }) => {
  expect(pageErrors, "trang không được có lỗi javascript chưa bắt").toEqual([]);
});

test.describe("trang giới thiệu và cửa vào", () => {
  test("trang giới thiệu có đồng hồ block sống và các liên kết", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Delay cover for the QMS chain." })).toBeVisible();
    await expect(page.getByText(/since block #\d/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Example ticket, not yours")).toBeVisible();
    await expect(page.getByRole("link", { name: "QMS faucet" })).toHaveAttribute("href", /faucet\.testnet\.qms\.finance/);
    await expect(page.getByText("Test USDC: one button inside the app gives you 10 for free")).toBeVisible();
    await expect(page.getByText("Read this before you trust it")).toBeVisible();
  });

  test("chưa kết nối ví thì /app đưa về trang giới thiệu, kết nối xong tự vào /app", async ({ page }) => {
    await page.goto("/app");
    await page.waitForURL(/localhost:3000\/$/);
    await expect(page.getByRole("button", { name: "Connect wallet to start" })).toBeVisible();
    await connect(page);
    await expect(page.getByText("Cover desk")).toBeVisible();
  });
});

test.describe.serial("luồng chính", () => {
  test("bảng theo dõi hiện dữ liệu thật của chain: đồng hồ, biểu đồ, các lần kẹt, xác suất", async ({ page }) => {
    await connect(page);
    await expect(page.getByRole("img", { name: /Block timing over the last/ })).toBeVisible();
    await page.getByRole("button", { name: "6 h", exact: true }).click();
    await expect(page.getByRole("img", { name: /2 stalls above 60 seconds/ })).toBeVisible(); // 71s và 63s
    await expect(page.getByText("1:11").first()).toBeVisible();
    await expect(page.getByText("1:03").first()).toBeVisible();
    await expect(page.locator(".keys div", { hasText: "Longest gap" })).toContainText("1:11");
    await page.getByRole("button", { name: "40 s", exact: true }).click(); // thêm lần kẹt 46s
    await expect(page.getByRole("img", { name: /3 stalls above 40 seconds/ })).toBeVisible();
    await expect(page.getByText("0:46").first()).toBeVisible();
    await expect(page.locator(".keys div", { hasText: "Chance of one in the next hour" })).toContainText(/\d+(\.\d)?%/);
    await expect(page.locator(".status-word")).toHaveText(/On time|Late|Stalled/);
  });

  test("form mua gói kiểm số tiền: dưới mức tối thiểu, trên mức tối đa, nút nhanh", async ({ page }) => {
    await connect(page);
    await marketRow(page, "1:00").getByRole("button", { name: "Buy" }).click();
    await page.locator("#stake").fill("0.05");
    await expect(page.getByText("The smallest amount is 0.1 USDC.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve 0.05 USDC" })).toBeDisabled();
    await page.locator("#stake").fill("2");
    await expect(page.getByText("The largest amount is 1 USDC.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve 2 USDC" })).toBeDisabled();
    await page.getByRole("button", { name: "0.5", exact: true }).click();
    await expect(page.locator("#stake")).toHaveValue("0.5");
    await expect(page.getByText("You pay 0.5 USDC.")).toContainText("you receive 1 USDC");
    await expect(page.getByRole("button", { name: "Approve 0.5 USDC" })).toBeEnabled();
    await page.getByRole("button", { name: "0.1", exact: true }).click();
    await expect(page.getByText("You pay 0.1 USDC.")).toContainText("you receive 0.2 USDC");
  });

  test("sai mạng: báo Wrong network, nút Switch đưa về đúng mạng", async ({ page }) => {
    await connect(page);
    await page.evaluate(() => (window as unknown as { __mock: { setChain: (h: string) => void } }).__mock.setChain("0x1"));
    await expect(page.locator(".netstatus")).toContainText("Wrong network");
    await marketRow(page, "1:00").getByRole("button", { name: "Buy" }).click();
    await expect(page.getByRole("button", { name: "Approve 1 USDC" })).toHaveCount(0); // điều kiện tiên quyết đứng trước
    await page.getByRole("button", { name: "Switch to Hardhat" }).click();
    await expect(page.locator(".netstatus")).not.toContainText("Wrong network");
    await expect(page.getByRole("button", { name: "Approve 1 USDC" })).toBeVisible();
  });

  test("từ chối trong ví: báo lỗi dễ hiểu và nút dùng lại được", async ({ page }) => {
    await connect(page);
    await marketRow(page, "1:00").getByRole("button", { name: "Buy" }).click();
    await page.locator("#stake").fill("0.5");
    await page.evaluate(() => ((window as unknown as { __mock: { rejectNext: boolean } }).__mock.rejectNext = true));
    await page.getByRole("button", { name: "Approve 0.5 USDC" }).click();
    await expect(page.getByText("You rejected the request in your wallet.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve 0.5 USDC" })).toBeEnabled();
    expect(await usdcOf(COVER)).toBeCloseTo(3, 6); // chưa mất đồng nào
  });

  test("mua hai gói với số tiền khác nhau: vé xuất hiện, quỹ và ví đổi đúng", async ({ page }) => {
    await connect(page);
    const walletBefore = await usdcOf(ACC);
    await buy(page, "1:00", "0.5"); // thị trường 60s
    await buy(page, "0:40", "0.1"); // thị trường demo 40s
    await expect(tickets(page)).toHaveCount(2);
    await expect(page.getByLabel(/Ticket T-0001/)).toContainText("Paid 0.5 USDC · pays 1 USDC");
    await expect(page.getByLabel(/Ticket T-0002/)).toContainText("Paid 0.1 USDC · pays 0.2 USDC");
    await expect(page.getByText(/The pot holds 3\.6 USDC/)).toBeVisible();
    expect(walletBefore - (await usdcOf(ACC))).toBeCloseTo(0.6, 6);
    expect(await usdcOf(COVER)).toBeCloseTo(3.6, 6);
  });

  test("giới hạn sức chứa: mua tới khi quỹ không đỡ nổi thì chặn và nói rõ còn mua được bao nhiêu", async ({ page }) => {
    await connect(page);
    await buy(page, "1:00", "1");
    await buy(page, "1:00", "1");
    await expect(tickets(page)).toHaveCount(4);
    await marketRow(page, "1:00").getByRole("button", { name: "Buy" }).click();
    await page.locator("#stake").fill("0.5");
    await expect(page.getByText("The pot can only back up to 0.4 USDC more right now.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve 0.5 USDC" })).toBeDisabled();
    await page.locator("#stake").fill("0.4");
    await expect(page.getByText("The pot can only back up")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Approve 0.4 USDC" })).toBeEnabled();
  });

  test("chưa có chỗ kẹt trong thời gian của gói thì không có nút đòi tiền", async ({ page }) => {
    await connect(page);
    await expect(tickets(page)).toHaveCount(4);
    await expect(stamps(page, "Claim now")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Claim / })).toHaveCount(0);
  });

  test("chain kẹt 70 giây: mọi vé đủ điều kiện hiện Claim now, đòi từng vé nhận đúng gấp đôi", async ({ page }) => {
    await connect(page);
    const walletBefore = await usdcOf(ACC);
    stall(70);
    await expect(stamps(page, "Claim now")).toHaveCount(4, { timeout: 120_000 });
    await expect(page.getByText("1:10").first()).toBeVisible(); // lần kẹt mới trong danh sách
    for (let i = 1; i <= 4; i++) {
      await page.getByRole("button", { name: /^Claim / }).first().click();
      await expect(stamps(page, "Paid")).toHaveCount(i, { timeout: 90_000 });
    }
    await expect(stamps(page, "Claim now")).toHaveCount(0);
    // tiền trả: 2 x (0.5 + 0.1 + 1 + 1) = 5.2
    expect((await usdcOf(ACC)) - walletBefore).toBeCloseTo(5.2, 6);
    expect(await usdcOf(COVER)).toBeCloseTo(0.4, 6); // 5.6 trong quỹ trừ 5.2 đã trả
  });

  test("gói mua SAU lần kẹt không đòi được lần kẹt cũ, nhưng đòi được lần kẹt mới", async ({ page }) => {
    await connect(page);
    await buy(page, "0:40", "0.1");
    const ticket = page.getByLabel(/Ticket T-0005/);
    await expect(ticket.locator(".stamp")).toHaveText("Valid", { timeout: 90_000 }); // đã có hiệu lực (sau 3 block)
    await expect(stamps(page, "Claim now")).toHaveCount(0); // lần kẹt 70s nằm trước lúc gói có hiệu lực
    stall(65); // 65s > 40s
    await expect(ticket.locator(".stamp")).toHaveText("Claim now", { timeout: 120_000 });
    const before = await usdcOf(ACC);
    await ticket.getByRole("button", { name: /^Claim / }).click();
    await expect(ticket.locator(".stamp")).toHaveText("Paid", { timeout: 90_000 });
    expect((await usdcOf(ACC)) - before).toBeCloseTo(0.2, 6);
  });
});

test.describe("người dùng mới chưa có USDC", () => {
  test("lấy 10 USDC test bằng nút faucet rồi mua được gói", async ({ page }) => {
    await connect(page);
    await page.evaluate((a) => (window as unknown as { __mock: { setAccount: (x: string) => void } }).__mock.setAccount(a), ACC2);
    await expect(page.getByText("No tickets yet")).toBeVisible(); // ví mới chưa có vé
    expect(await usdcOf(ACC2)).toBe(0);
    await marketRow(page, "0:40").getByRole("button", { name: "Buy" }).click();
    await page.locator("#stake").fill("0.1");
    await expect(page.getByText("You hold 0 USDC.")).toBeVisible(); // chưa đủ tiền, nói rõ lý do
    await page.getByRole("button", { name: "Get 10 test USDC" }).click();
    await expect(page.getByText("Your USDC: 10")).toBeVisible();
    expect(await usdcOf(ACC2)).toBe(10);
    await expect(page.getByText("You hold 0 USDC.")).toHaveCount(0);
    await page.getByRole("button", { name: "Approve 0.1 USDC" }).click();
    await expect(page.getByRole("button", { name: "Buy cover" })).toBeVisible();
    await page.getByRole("button", { name: "Buy cover" }).click();
    await expect(tickets(page)).toHaveCount(1);
    await expect(page.getByLabel(/Ticket T-0006/)).toContainText("Paid 0.1 USDC · pays 0.2 USDC");
  });
});

test.describe("điện thoại", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("không tràn ngang, nút Buy nằm trong màn hình, mở được form mua", async ({ page }) => {
    await connect(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const buttons = page.locator('section[aria-labelledby="desk-title"] tbody').getByRole("button", { name: "Buy" });
    await expect(buttons).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const box = await buttons.nth(i).boundingBox();
      expect(box && box.x + box.width).toBeLessThanOrEqual(390);
    }
    await marketRow(page, "0:40").getByRole("button", { name: "Buy" }).click();
    await expect(page.locator("#stake")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.getByText("Cover desk")).toBeVisible();
    await expect(page.getByText("My tickets")).toBeVisible();
  });
});
