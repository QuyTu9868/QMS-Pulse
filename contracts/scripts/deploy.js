// Deploy lên QMS testnet: token test pUSDC, contract SlowBlockCover, 3 thị trường, nạp sẵn tiền vào contract.
// Chạy kiểm tra (chỉ đọc):  ACTION=check npx hardhat run scripts/deploy.js --network qmsTestnet
// Chạy thật:                npx hardhat run scripts/deploy.js --network qmsTestnet
// Biến tuỳ chọn: POT (pUSDC nạp sẵn vào contract, mặc định 5), MINT (pUSDC mint cho ví deployer, mặc định 100),
//                TOKEN và COVER (địa chỉ đã deploy, để chạy tiếp phần còn thiếu mà không deploy lại).
// Khóa ví lấy từ .env (PRIVATE_KEY), không bao giờ được in ra.
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

const MIN_STAKE = 100_000n; // 0.1 USDC
const MAX_STAKE = 1_000_000n; // 1 USDC
const MARKETS = [
  [60, 3600], // kẹt hơn 60 giây, gói 1 giờ
  [60, 21600], // kẹt hơn 60 giây, gói 6 giờ
  [40, 3600], // thị trường demo: kẹt hơn 40 giây, gói 1 giờ
];
const CONFIRMATIONS = 2; // QMS chưa có finalized, chờ 2 block
const usd = (v) => Number(v) / 1e6;
const units = (x) => BigInt(Math.round(Number(x) * 1e6));

async function main() {
  const net = await ethers.provider.getNetwork();
  if (net.chainId !== 19480n) throw new Error(`Sai mạng: chain ${net.chainId}, cần 19480 (QMS testnet)`);
  const signers = await ethers.getSigners();
  if (!signers.length) throw new Error("Không có ví ký: kiểm tra PRIVATE_KEY trong .env");
  const me = signers[0];
  const qms = await ethers.provider.getBalance(me.address);
  const fee = await ethers.provider.getFeeData();
  console.log("Ví deploy:", me.address);
  console.log("QMS (gas):", ethers.formatEther(qms), "| giá gas:", fee.gasPrice?.toString(), "wei");
  const pot = units(process.env.POT ?? 5);
  const mintAmount = units(process.env.MINT ?? 100);
  console.log("Sẽ mint", usd(mintAmount), "pUSDC cho ví deploy và nạp sẵn", usd(pot), "pUSDC vào contract");
  if (process.env.ACTION === "check") {
    console.log("Chế độ kiểm tra: không gửi giao dịch nào.");
    return;
  }
  if (qms === 0n) throw new Error("Ví không có QMS để trả gas");

  // 1. Token test
  let token;
  if (process.env.TOKEN) {
    token = await ethers.getContractAt("TestUSDC", process.env.TOKEN, me);
  } else {
    token = await (await ethers.getContractFactory("TestUSDC", me)).deploy();
    await token.deploymentTransaction().wait(CONFIRMATIONS);
    console.log("Đã deploy token pUSDC:", await token.getAddress());
  }
  const tokenAddr = await token.getAddress();
  if ((await token.balanceOf(me.address)) < pot + 1_000_000n) {
    await (await token.mint(me.address, mintAmount)).wait(CONFIRMATIONS);
    console.log("Đã mint", usd(mintAmount), "pUSDC cho", me.address);
  }

  // 2. Contract bảo hiểm (hoặc dùng lại nếu có COVER)
  let cover;
  let deployTx = "(dùng lại contract có sẵn)";
  if (process.env.COVER) {
    cover = await ethers.getContractAt("SlowBlockCover", process.env.COVER, me);
  } else {
    cover = await (await ethers.getContractFactory("SlowBlockCover", me)).deploy(tokenAddr, MIN_STAKE, MAX_STAKE);
    const r = await cover.deploymentTransaction().wait(CONFIRMATIONS);
    deployTx = r.hash;
    console.log("Đã deploy SlowBlockCover:", await cover.getAddress(), "tx", r.hash);
  }
  const addr = await cover.getAddress();

  // 3. Thị trường còn thiếu
  const have = Number(await cover.marketCount());
  for (let i = have; i < MARKETS.length; i++) {
    await (await cover.createMarket(MARKETS[i][0], MARKETS[i][1])).wait(CONFIRMATIONS);
    console.log(`Thị trường ${i}: kẹt hơn ${MARKETS[i][0]}s, gói ${MARKETS[i][1] / 3600}h`);
  }

  // 4. Nạp sẵn tiền (chỉ khi contract chưa có tiền)
  if ((await token.balanceOf(addr)) === 0n && pot > 0n) {
    await (await token.transfer(addr, pot)).wait(CONFIRMATIONS);
    console.log("Đã nạp sẵn", usd(pot), "pUSDC vào contract");
  }

  // 5. Đọc lại để kiểm và lưu kết quả
  const out = {
    network: "QMS Testnet",
    chainId: 19480,
    cover: addr,
    token: tokenAddr,
    owner: await cover.owner(),
    coverToken: await cover.token(),
    minStake: usd(await cover.minStake()),
    maxStake: usd(await cover.maxStake()),
    markets: Number(await cover.marketCount()),
    pot: usd(await cover.poolAssets()),
    deployerBalance: usd(await token.balanceOf(me.address)),
    deployTx,
    date: new Date().toISOString(),
  };
  if (out.owner !== me.address || out.coverToken !== tokenAddr || out.markets !== MARKETS.length) {
    throw new Error("Kiểm tra sau deploy không khớp: " + JSON.stringify(out));
  }
  fs.mkdirSync(path.join(__dirname, "../deployments"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "../deployments/qmsTestnet.json"), JSON.stringify(out, null, 2) + "\n");
  const env = `NEXT_PUBLIC_COVER_ADDRESS=${addr}\nNEXT_PUBLIC_USDC_ADDRESS=${tokenAddr}\n`;
  fs.writeFileSync(path.join(__dirname, "../../web/.env.production.local"), env);
  fs.writeFileSync(path.join(__dirname, "../../web/.env.local"), env);
  console.log(JSON.stringify(out, null, 2));
  console.log("Đã ghi contracts/deployments/qmsTestnet.json, web/.env.local và web/.env.production.local");
}
main().catch((e) => { console.error(e.shortMessage || e.message || e); process.exit(1); });
