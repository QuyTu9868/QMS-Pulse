// Xem và rút tiền trong contract (chỉ ví deployer rút được).
// Xem:  npx hardhat run scripts/pot.js --network qmsTestnet
// Rút:  ACTION=withdraw AMOUNT=1 npx hardhat run scripts/pot.js --network qmsTestnet   (AMOUNT tính bằng USDC)
// Nạp tiền: chuyển USDC thẳng tới địa chỉ contract bằng ví, không cần script.
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

async function main() {
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "../deployments/qmsTestnet.json"), "utf8"));
  const [me] = await ethers.getSigners();
  const cover = await ethers.getContractAt("SlowBlockCover", dep.cover, me);
  const usd = (v) => Number(v) / 1e6;
  const show = async () => {
    console.log("Contract:", dep.cover);
    console.log("Số dư trong contract:", usd(await cover.poolAssets()), "USDC");
    console.log("Tiền có thể phải trả (các gói đang chạy):", usd(await cover.exposure()), "USDC");
    console.log("Còn mua được tối đa mỗi gói:", usd(await cover.maxBuyable()), "USDC");
    console.log("Số gói đã bán:", Number(await cover.policyCount()));
  };
  await show();
  if (process.env.ACTION === "withdraw") {
    const amount = BigInt(Math.round(Number(process.env.AMOUNT) * 1e6));
    const tx = await cover.withdraw(amount);
    await tx.wait(2);
    console.log("Đã rút", usd(amount), "USDC về", me.address);
    await show();
  }
}
main().catch((e) => { console.error(e.shortMessage || e.message || e); process.exit(1); });
