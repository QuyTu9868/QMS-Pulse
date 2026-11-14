// Cho chain giả lập ra block đều đặn, mỗi 8 đến 16 giây (giống nhịp của QMS). Để chạy nền, dừng bằng Ctrl+C.
// Chạy: npx hardhat run scripts/miner-local.js --network localhost
const { ethers } = require("hardhat");

async function main() {
  const p = ethers.provider;
  for (;;) {
    await new Promise((r) => setTimeout(r, 8000 + Math.floor(Math.random() * 8000)));
    await p.send("evm_mine", []); // không đặt giờ: block lấy giờ thật cộng độ lệch hiện có
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
