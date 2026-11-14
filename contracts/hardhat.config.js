// Hardhat config: dùng để compile và deploy lên QMS testnet
require("@nomicfoundation/hardhat-toolbox");
const path = require("path");
// Khóa ví nằm ở file .env ở thư mục gốc của dự án (không bao giờ in ra màn hình)
require("dotenv").config({ path: path.join(__dirname, "../.env") });
require("dotenv").config(); // thêm .env trong thư mục contracts nếu có

module.exports = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 } } },
  paths: { sources: "./src" }, // dùng chung thư mục src với Foundry
  networks: {
    // Chain giả lập trong máy: LOCAL_BACK_HOURS cho nó khởi động từ vài giờ trước, để tạo được lịch sử block
    hardhat: process.env.LOCAL_BACK_HOURS
      ? { initialDate: new Date(Date.now() - Number(process.env.LOCAL_BACK_HOURS) * 3600e3).toISOString() }
      : {},
    qmsTestnet: {
      url: process.env.QMS_RPC_URL || "https://rpc.testnet.qms.finance",
      chainId: 19480,
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY.startsWith("0x") ? process.env.PRIVATE_KEY : "0x" + process.env.PRIVATE_KEY] : [],
    },
  },
};
