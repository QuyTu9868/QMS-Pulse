// Tạo một lần chain bị kẹt trên chain giả lập: ra vài block bình thường rồi một block trễ GAP giây (mặc định 70).
// Chạy: GAP=70 npx hardhat run scripts/stall-local.js --network localhost
const { ethers } = require("hardhat");

async function main() {
  const p = ethers.provider;
  const gap = Number(process.env.GAP || 70);
  let ts = (await p.getBlock("latest")).timestamp;
  for (let i = 0; i < 4; i++) { // vài block bình thường để các gói vừa mua kịp có hiệu lực (sau 3 block)
    ts += 11;
    await p.send("evm_setNextBlockTimestamp", [ts]);
    await p.send("evm_mine", []);
  }
  const before = await p.getBlock("latest");
  ts += gap;
  await p.send("evm_setNextBlockTimestamp", [ts]);
  await p.send("evm_mine", []);
  console.log(`Kẹt ${gap}s giữa block ${before.number} và ${before.number + 1}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
