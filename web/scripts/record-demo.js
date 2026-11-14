// Quay video demo QMS Pulse bằng Playwright (có con trỏ giả, phụ đề trên màn hình, tăng tốc đoạn chờ), ghép bằng ffmpeg.
//   node scripts/record-demo.js part1    Phần 1: dữ liệu và contract THẬT trên QMS testnet (chỉ đọc, không cần ví).
//                                        Cần web đang chạy ở cổng 3000 với NEXT_PUBLIC_DEV_SKIP_GUARD=1 và cấu hình QMS.
//   node scripts/record-demo.js part2    Phần 2: toàn bộ luồng trên chain giả lập (ví giả lập), để ép được lần kẹt.
//                                        Cần: hardhat node + seed-local + miner-local và web chạy với cấu hình local.
//   node scripts/record-demo.js assemble Ghép hai phần thành video/qms-pulse-demo.mp4
// Kết quả nằm ở thư mục video/ ở gốc dự án. Không dùng khóa ví nào.
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { chromium } = require("playwright");

const BASE = "http://localhost:3000";
const OUT = path.join(__dirname, "../../video");
const RAW = path.join(OUT, "raw");
fs.mkdirSync(RAW, { recursive: true });
const W = 1600;
const H = 900;
const ACC = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const ACC2 = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const COVER_QMS = "0x5Df8...Adc7";

// ---------------------------------------------------------------- lớp phủ: phụ đề, thẻ tiêu đề, con trỏ giả
const overlay = () => {
  const css = `
  #__ov{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:Barlow,system-ui,sans-serif}
  nextjs-portal{display:none!important}
  #__cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%);max-width:1180px;background:rgba(22,20,15,.94);color:#f6f1de;
    font-size:30px;line-height:1.3;font-weight:500;padding:14px 28px;border-top:4px solid #ffd21f;text-align:center;display:none}
  #__card{position:fixed;inset:0;background:#f6f1de;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:18px;padding:60px}
  #__card h1{font-family:"Barlow Condensed",Barlow,sans-serif;font-weight:700;font-size:120px;line-height:1;margin:0;color:#16140f;letter-spacing:-1px}
  #__card p{font-size:34px;line-height:1.35;max-width:1100px;margin:0;color:#3a362b;font-weight:500}
  #__card .bar{width:280px;height:14px;background:#ffd21f;border:3px solid #16140f}
  #__cur{position:fixed;left:0;top:0;width:34px;height:34px;transition:left .7s cubic-bezier(.2,.8,.2,1),top .7s cubic-bezier(.2,.8,.2,1);display:none}`;
  const build = () => {
    if (document.getElementById("__ov")) return;
    const root = document.createElement("div");
    root.id = "__ov";
    root.innerHTML = `<style>${css}</style><div id="__card"></div><div id="__cap"></div>
      <div id="__cur"><svg width="34" height="34" viewBox="0 0 24 24"><path d="M3 2l17 10-7.5 1.5L9 21z" fill="#16140f" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>`;
    document.documentElement.appendChild(root);
    render();
  };
  const render = () => {
    const ss = sessionStorage;
    const cap = document.getElementById("__cap");
    const card = document.getElementById("__card");
    const cur = document.getElementById("__cur");
    if (!cap) return;
    cap.style.display = ss.__cap ? "block" : "none";
    cap.textContent = ss.__cap || "";
    const c = ss.__card ? JSON.parse(ss.__card) : null;
    card.style.display = c ? "flex" : "none";
    card.innerHTML = c ? `<h1>${c.title}</h1><div class="bar"></div><p>${c.sub}</p>` : "";
    if (ss.__cur) {
      const [x, y] = JSON.parse(ss.__cur);
      cur.style.display = "block";
      cur.style.left = x + "px";
      cur.style.top = y + "px";
    }
  };
  window.__cap = (t) => { sessionStorage.__cap = t || ""; render(); };
  window.__card = (title, sub) => { if (title) sessionStorage.__card = JSON.stringify({ title, sub }); else delete sessionStorage.__card; render(); };
  window.__cursor = (x, y) => { sessionStorage.__cur = JSON.stringify([x, y]); render(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
};

// ---------------------------------------------------------------- ví giả lập (chỉ cho phần 2, chain giả lập)
async function installWallet(ctx) {
  await ctx.exposeFunction("__rpc", async (method, params) => {
    try {
      const r = await fetch("http://127.0.0.1:8545", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      const j = await r.json();
      return j.error ? { error: j.error.message } : { result: j.result };
    } catch (e) {
      return { error: String(e) };
    }
  });
  await ctx.addInitScript(({ ACC }) => {
    const mock = { chainId: "0x7a69", account: ACC, listeners: {} };
    window.__mock = mock;
    mock.setAccount = (a) => { mock.account = a; (mock.listeners.accountsChanged || []).forEach((f) => f([a])); };
    window.ethereum = {
      isMetaMask: true,
      request: async ({ method, params }) => {
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [mock.account];
        if (method === "eth_chainId") return mock.chainId;
        if (method === "net_version") return "31337";
        if (["wallet_switchEthereumChain", "wallet_addEthereumChain", "wallet_requestPermissions", "wallet_revokePermissions"].includes(method)) return null;
        if (method === "eth_sendTransaction") params = [{ ...params[0], from: mock.account }];
        const r = await window.__rpc(method, params || []);
        if (r.error) { const e = new Error(r.error); e.code = -32000; throw e; }
        return r.result;
      },
      on: (ev, fn) => { (mock.listeners[ev] ||= []).push(fn); },
      removeListener: () => {},
    };
  }, { ACC });
}

// ---------------------------------------------------------------- công cụ quay
let LAST = null; // trang đang quay, để chụp ảnh khi có lỗi
async function start(browser, name, wallet) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: path.join(RAW, name), size: { width: W, height: H } } });
  await ctx.addInitScript(overlay);
  if (wallet) await installWallet(ctx);
  const page = await ctx.newPage();
  LAST = page;
  const T0 = Date.now();
  const segs = []; // các đoạn tăng tốc [bắt đầu giây, kết thúc giây, hệ số]
  const t = () => (Date.now() - T0) / 1000;
  const h = {
    page,
    ctx,
    segs,
    cap: async (text, hold = 3800) => { await page.evaluate((x) => window.__cap(x), text); if (hold) await page.waitForTimeout(hold); },
    card: async (title, sub, hold = 4500) => { await page.evaluate(([a, b]) => window.__card(a, b), [title, sub]); await page.waitForTimeout(hold); await page.evaluate(() => window.__card("")); },
    point: async (loc) => {
      const b = await loc.boundingBox();
      await page.evaluate(([x, y]) => window.__cursor(x, y), [b.x + b.width / 2 - 6, b.y + b.height / 2 - 4]);
      await page.waitForTimeout(800);
    },
    click: async (loc) => {
      try {
        await loc.scrollIntoViewIfNeeded({ timeout: 20000 });
        await h.point(loc);
        await loc.click({ timeout: 20000 });
      } catch (e) {
        throw new Error("không bấm được " + loc.toString() + ": " + e.message.split(String.fromCharCode(10))[0]);
      }
      await page.waitForTimeout(500);
    },
    // chạy fn và đánh dấu đoạn đó sẽ được tăng tốc khi ghép video
    fast: async (label, fn, speed = 8) => {
      await h.cap(label, 0);
      const s = t();
      await fn();
      segs.push([s, t(), speed]);
    },
    scroll: async (y, wait = 1800) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: "smooth" }), y); await page.waitForTimeout(wait); },
    finish: async () => {
      await page.waitForTimeout(600);
      await ctx.close();
      const file = await page.video().path();
      fs.writeFileSync(path.join(RAW, name + ".json"), JSON.stringify({ file, segs }, null, 1));
      console.log(name, "->", file, "tăng tốc:", segs.length, "đoạn");
    },
  };
  return h;
}

// ---------------------------------------------------------------- PHẦN 1: QMS testnet thật
async function part1(browser) {
  const v = await start(browser, "part1", false);
  const p = v.page;
  await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await p.waitForSelector("text=since block #", { timeout: 60000 });
  await v.card("QMS Pulse", "Delay cover for the QMS chain. Live block timing, and cover that pays double when blocks stall.");
  await v.cap("The QMS chain makes a block about every 12 seconds, but not evenly.");
  await v.cap("When two blocks are far apart, everything on the chain waits.");
  await v.cap("QMS Pulse shows that rhythm live, and pays you if the chain stalls while you hold a ticket.", 4500);
  await v.scroll(560);
  await v.cap("Buy 0.1 to 1 USDC of cover. If two blocks are more than the threshold apart, you receive double.", 4500);
  await v.cap("No oracle and no judge: the proof is the chain's own block headers.", 4200);
  await v.scroll(1100);
  await v.cap("The limits are written on the page: block times are set by the block producer, so the main market only pays above 60 seconds.", 5500);
  await v.scroll(0, 1200);

  await v.cap("Part 1: live data and the live contract on QMS testnet.", 3500);
  await p.goto(BASE + "/app", { waitUntil: "domcontentloaded" });
  await v.fast("Reading the last 8,000 blocks straight from the QMS RPC (sped up)", async () => {
    await p.waitForSelector("text=since the last block", { timeout: 60000 });
    await p.waitForFunction(() => !document.body.innerText.includes("Reading the last blocks"), null, { timeout: 120000 });
  });
  await v.cap("How long ago the last block arrived. Normal is about 12 seconds.", 4200);
  await v.cap("The timetable: a healthy chain climbs in a straight line, a flat red run is a stall.", 4800);
  await p.hover("svg[role=img]"); // cho thấy dòng đọc khi trỏ vào biểu đồ
  const chart = p.locator("svg[role=img]");
  const box = await chart.boundingBox();
  for (let i = 0; i < 6; i++) { await p.mouse.move(box.x + 120 + i * 110, box.y + 90); await p.waitForTimeout(450); }
  await v.click(p.getByRole("button", { name: "6 h", exact: true }));
  await v.cap("Switch the window to 6 or 26 hours, and the stall threshold to 40 or 60 seconds.", 4200);
  await v.click(p.getByRole("button", { name: "26 h", exact: true }));
  await p.waitForTimeout(1500);
  await v.scroll(520, 1500);
  await v.cap("Key figures from real blocks: average gap, the slowest 1 in 100, the longest gap, and how often a 1 hour cover would have paid.", 5800);
  await v.scroll(0, 1000);
  await v.cap("On the right: the cover desk reads three markets live from the contract on QMS testnet.", 4800);
  await v.cap("Each ticket pays double what you paid, from a pot the contract holds. The pot is shown here.", 4800);
  await v.cap("Contract " + COVER_QMS + " on QMS testnet, chain ID 19480.", 4200);
  await v.cap("Next: the full flow, on a local replica of the chain so a stall can be triggered on demand.", 5000);
  await v.finish();
}

// ---------------------------------------------------------------- PHẦN 2: luồng đầy đủ trên chain giả lập
async function part2(browser) {
  const v = await start(browser, "part2", true);
  const p = v.page;
  const desk = p.locator('section[aria-labelledby="desk-title"]');
  await p.goto(BASE + "/robots.txt", { waitUntil: "domcontentloaded" }); // trang trống chỉ để hiện thẻ tiêu đề
  await v.card("Full flow", "Recorded on a local replica of the QMS chain, so a stall can be triggered on demand. The same contract is live on QMS testnet.", 6500);
  await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await v.cap("Step 1: connect a wallet. MetaMask and Rabby are supported.", 0);
  const connectBtn = p.getByRole("button", { name: "Connect wallet to start" });
  try { // ví đã cấp quyền sẽ tự kết nối lại sau ~2 giây, nên phải bấm ngay
    await connectBtn.click({ timeout: 4000 });
    await p.getByText("MetaMask", { exact: true }).first().click({ timeout: 4000 });
  } catch {
    // đã tự kết nối xong trước khi kịp bấm: bỏ qua
  }
  await p.waitForURL("**/app", { timeout: 60000 });
  await v.fast("Loading block history (sped up)", async () => {
    await p.waitForSelector("text=since the last block");
    await p.waitForFunction(() => !document.body.innerText.includes("Reading the last blocks"), null, { timeout: 120000 });
  }, 6);
  await v.cap("Connected. You land on the dashboard.", 3200);
  await v.click(p.getByRole("button", { name: "6 h", exact: true }));
  await v.cap("This replica chain already had two stalls: 1:11 and 1:03.", 4800);
  await v.scroll(620, 1500);
  await v.scroll(0, 800);

  await v.cap("Step 2: buy cover on the 40 second demo market.", 3500);
  await v.click(desk.locator("tr", { hasText: "0:40" }).first().getByRole("button", { name: "Buy" }));
  await v.cap("Choose how much to pay, from 0.1 to 1 USDC.", 3200);
  await v.click(p.getByRole("button", { name: "0.5", exact: true }));
  await v.cap("Pay 0.5 USDC. If the chain stalls, you receive 1 USDC.", 4500);
  await v.cap("Cover steps are explicit: connect, allow the payment, then buy.", 3800);
  await v.click(p.getByRole("button", { name: "Approve 0.5 USDC" }));
  await p.getByRole("button", { name: "Buy cover" }).waitFor();
  await v.cap("Payment allowed. Now buy the cover.", 2800);
  await v.click(p.getByRole("button", { name: "Buy cover" }));
  await p.locator('article[aria-label^="Ticket"]').first().waitFor();
  await v.cap("Your ticket appears. It starts protecting 3 blocks after purchase.", 4200);

  await v.fast("Waiting 3 blocks for the cover to start (sped up)", async () => {
    await p.locator(".stamp", { hasText: "Valid" }).first().waitFor({ timeout: 120000 });
  }, 6);
  await v.cap("The ticket is now valid. If two blocks come more than 40 seconds apart, it pays.", 4800);

  await v.cap("Step 3: the chain stalls. We trigger a 70 second gap on the replica.", 3500);
  await v.fast("The chain stalls for 70 seconds (simulated)", async () => {
    execSync("npx hardhat run scripts/stall-local.js --network localhost", { cwd: path.join(__dirname, "../../contracts"), env: { ...process.env, GAP: "70" }, stdio: "pipe" });
    await p.locator(".stamp", { hasText: "Claim now" }).first().waitFor({ timeout: 120000 });
  }, 4);
  await v.scroll(0, 600);
  await v.cap("The stall shows up in the timetable, and the ticket finds it by itself.", 4800);
  await v.cap("It says CLAIM NOW, with the exact blocks and the gap.", 4200);

  await v.cap("Step 4: claim. The app builds the proof from the two block headers.", 3800);
  await v.click(p.getByRole("button", { name: /^Claim / }).first());
  await p.locator(".stamp", { hasText: "Paid" }).first().waitFor({ timeout: 120000 });
  await v.cap("The contract checks both headers against the chain's own block hashes, then pays.", 5000);
  await v.cap("Paid: 1 USDC for a 0.5 USDC ticket. No oracle, no judge, no claims form.", 5200);

  await v.cap("New here with no test USDC? One button gives you 10 for free.", 3800);
  await p.evaluate((a) => window.__mock.setAccount(a), ACC2);
  await p.waitForTimeout(1500);
  await v.click(desk.locator("tr", { hasText: "0:40" }).first().getByRole("button", { name: "Buy" }));
  await v.click(p.getByRole("button", { name: "Get 10 test USDC" }));
  await p.getByText("Your USDC: 10").waitFor({ timeout: 60000 });
  await v.cap("Ten test USDC, straight from the app. No swap needed.", 4200);

  await v.card("QMS Pulse", "Live on QMS testnet  |  cover contract " + COVER_QMS + "  |  Built for the QMS Builder Program", 6500);
  await v.finish();
}

// ---------------------------------------------------------------- ghép video
function duration(f) {
  return Number(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).toString().trim());
}
function toMp4(name) {
  const { file, segs } = JSON.parse(fs.readFileSync(path.join(RAW, name + ".json"), "utf8"));
  const dur = duration(file);
  const pieces = [];
  let t = 0;
  for (const [s, e, sp] of segs.sort((a, b) => a[0] - b[0])) {
    if (s > t) pieces.push([t, s, 1]);
    pieces.push([s, e, sp]);
    t = e;
  }
  if (t < dur) pieces.push([t, dur, 1]);
  const parts = pieces.map(([a, b, sp], i) => `[0:v]trim=start=${a.toFixed(3)}:end=${b.toFixed(3)},setpts=(PTS-STARTPTS)/${sp},fps=25[v${i}]`);
  const filter = parts.join(";") + ";" + pieces.map((_, i) => `[v${i}]`).join("") + `concat=n=${pieces.length}:v=1:a=0[out]`;
  const script = path.join(RAW, name + ".filter.txt");
  fs.writeFileSync(script, filter);
  const out = path.join(OUT, name + ".mp4");
  execSync(`ffmpeg -y -loglevel error -i "${file}" -/filter_complex "${script}" -map "[out]" -c:v libx264 -pix_fmt yuv420p -crf 20 -preset medium "${out}"`, { stdio: "inherit" });
  console.log(name, "mp4", duration(out).toFixed(1), "giây");
  return out;
}
function assemble() {
  const a = toMp4("part1");
  const b = toMp4("part2");
  const list = path.join(RAW, "list.txt");
  fs.writeFileSync(list, `file '${a.replace(/\\/g, "/")}'\nfile '${b.replace(/\\/g, "/")}'\n`);
  const final = path.join(OUT, "qms-pulse-demo.mp4");
  execSync(`ffmpeg -y -loglevel error -f concat -safe 0 -i "${list}" -c copy "${final}"`, { stdio: "inherit" });
  console.log("Video cuối:", final, duration(final).toFixed(1), "giây");
}

(async () => {
  const mode = process.argv[2];
  if (mode === "assemble") return assemble();
  if (mode === "one") return void toMp4(process.argv[3]); // xuất riêng một phần để xem thử
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    if (mode === "part1") await part1(browser);
    else if (mode === "part2") await part2(browser);
    else console.log("Dùng: part1 | part2 | assemble");
  } catch (e) {
    if (LAST) await LAST.screenshot({ path: path.join(RAW, "error.png") }).catch(() => {});
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error("LỖI:", e.message.split("\n")[0]); process.exit(1); });
