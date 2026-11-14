// Dựng môi trường chạy thử TRONG MÁY trên chain giả lập (npx hardhat node):
// deploy TestUSDC + SlowBlockCover, tạo 3 thị trường, nạp sẵn tiền vào contract, tạo lịch sử block có vài lần kẹt,
// rồi để scripts/miner-local.js ra block tiếp. KHÔNG dùng cho testnet.
// Chạy: FUND=0xví1,0xví2 npx hardhat run scripts/seed-local.js --network localhost
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

// Bộ sinh số ngẫu nhiên cố định để lần nào chạy cũng ra cùng một lịch sử
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main() {
  const p = ethers.provider;
  const [deployer] = await ethers.getSigners();
  const rand = rng(11);
  const genesis = (await p.getBlock(0)).timestamp; // chain bắt đầu từ vài giờ trước (LOCAL_BACK_HOURS)
  const now = Math.floor(Date.now() / 1000);
  const next = (ts) => p.send("evm_setNextBlockTimestamp", [ts]);

  // Lịch sử phủ kín từ block đầu đến bây giờ, không có khoảng trống nào ở đầu chain
  const target = now - genesis - 20;
  const gaps = [];
  let sum = 0;
  while (sum < target - 160) { // chừa chỗ cho ba lần kẹt cộng thêm bên dưới
    const g = 8 + Math.floor(rand() * 9); // 8 đến 16 giây
    gaps.push(g);
    sum += g;
  }
  // ba lần kẹt ở các vị trí 28%, 64%, 80% của lịch sử: 71s, 63s, 46s
  gaps[Math.floor(gaps.length * 0.28)] = 71;
  gaps[Math.floor(gaps.length * 0.64)] = 63;
  gaps[Math.floor(gaps.length * 0.8)] = 46;

  await next(genesis + 12); // block đầu tiên ngay sau genesis

  const usdc = await (await ethers.getContractFactory("TestUSDC")).deploy();
  const cover = await (await ethers.getContractFactory("SlowBlockCover")).deploy(await usdc.getAddress(), 100_000, 1_000_000); // mua tối thiểu 0.1, tối đa 1 USDC
  await cover.createMarket(60, 3600); // kẹt hơn 60s, gói 1 giờ
  await cover.createMarket(60, 21600); // kẹt hơn 60s, gói 6 giờ
  await cover.createMarket(40, 3600); // thị trường demo: kẹt hơn 40s

  const fund = (process.env.FUND || "").split(",").map((s) => s.trim()).filter(Boolean);
  for (const a of [deployer.address, ...fund]) {
    await usdc.mint(a, 1_000_000_000n); // 1000 USDC giả
    if (a !== deployer.address) await (await deployer.sendTransaction({ to: a, value: ethers.parseEther("10") })).wait();
  }
  await usdc.transfer(await cover.getAddress(), 3_000_000n); // chủ contract nạp sẵn 3 USDC bằng cách chuyển thẳng

  let ts = (await p.getBlock("latest")).timestamp;
  for (const g of gaps) {
    ts += g;
    await next(ts);
    await p.send("evm_mine", []);
  }
  // Đồng bộ giờ chain với giờ thật để block mới ra đúng giờ hiện tại
  const drift = Math.floor(Date.now() / 1000) - (await p.getBlock("latest")).timestamp;
  if (drift > 2) await p.send("evm_increaseTime", [drift - 1]);
  // Từ đây chạy scripts/miner-local.js để chain tiếp tục ra block mỗi 8 đến 16 giây

  const env = [
    "NEXT_PUBLIC_CHAIN=local",
    "NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545",
    `NEXT_PUBLIC_COVER_ADDRESS=${await cover.getAddress()}`,
    `NEXT_PUBLIC_USDC_ADDRESS=${await usdc.getAddress()}`,
  ].join("\n");
  fs.writeFileSync(path.join(__dirname, "../../web/.env.local"), env + "\n");
  console.log(env);
  console.log(`Block ${await p.getBlockNumber()}, ${fund.length} ví được nạp tiền, tiền nạp sẵn 3 USDC, 3 thị trường.`);
}
main().catch((e) => { console.error(e); process.exit(1); });
