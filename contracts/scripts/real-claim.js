// Thử đòi tiền THẬT trên QMS testnet: mua 1 gói demo 0.1 pUSDC bằng ví deployer, canh tới khi chain kẹt thật
// (hai block liền nhau cách nhau hơn ngưỡng 40s của thị trường demo), dựng bằng chứng từ block thật rồi đòi tiền.
// Chạy: npx hardhat run scripts/real-claim.js --network qmsTestnet   (có thể chờ tới ~1 giờ cho tới khi có lần kẹt)
const { ethers } = require("hardhat");
const dep = require("../deployments/qmsTestnet.json");

const STAKE = 100_000n; // 0.1 pUSDC
const MARKET = 2; // thị trường demo: kẹt hơn 40s, gói 1 giờ
const CONFIRMATIONS = 2;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Dựng header thô giống web/lib/header.ts
const REQ = ["parentHash", "sha3Uncles", "miner", "stateRoot", "transactionsRoot", "receiptsRoot", "logsBloom", "difficulty", "number", "gasLimit", "gasUsed", "timestamp", "extraData", "mixHash", "nonce"];
const OPT = ["baseFeePerGas", "withdrawalsRoot", "blobGasUsed", "excessBlobGas", "parentBeaconBlockRoot", "requestsHash"];
const QTY = new Set(["difficulty", "number", "gasLimit", "gasUsed", "timestamp", "baseFeePerGas", "blobGasUsed", "excessBlobGas"]);
const field = (k, v) => (QTY.has(k) ? (BigInt(v) === 0n ? "0x" : ethers.toBeHex(BigInt(v))) : v);
function rawHeader(b) {
  const vals = REQ.map((k) => field(k, b[k]));
  for (const k of OPT) {
    if (b[k] === undefined) break;
    vals.push(field(k, b[k]));
  }
  return ethers.encodeRlp(vals);
}
const block = (n) => ethers.provider.send("eth_getBlockByNumber", ["0x" + n.toString(16), false]);

async function main() {
  const [me] = await ethers.getSigners();
  const token = await ethers.getContractAt("TestUSDC", dep.token, me);
  const cover = await ethers.getContractAt("SlowBlockCover", dep.cover, me);
  const bal0 = await token.balanceOf(me.address);

  await (await token.approve(dep.cover, STAKE)).wait(CONFIRMATIONS);
  const id = Number(await cover.policyCount());
  await (await cover.buyCover(MARKET, STAKE)).wait(CONFIRMATIONS);
  const p = await cover.getPolicy(id);
  const start = Number(p.startBlock);
  const end = Number(p.end);
  const thr = Number((await cover.getMarket(MARKET)).thresholdSec);
  console.log(`Đã mua gói #${id}: có hiệu lực từ block ${start}, hết hạn ${new Date(end * 1000).toISOString()}, canh kẹt hơn ${thr}s`);

  // Canh từng cặp block từ lúc gói có hiệu lực
  let n = start;
  let cur = null;
  let found = null;
  while (!found && Date.now() / 1000 < end + 60) {
    const tip = await ethers.provider.getBlockNumber();
    while (n < tip && !found) {
      const a = cur && cur.n === n ? cur.b : await block(n);
      const b = await block(n + 1);
      const gap = Number(b.timestamp) - Number(a.timestamp);
      if (gap > thr && Number(a.timestamp) < end) found = { a, b, gap };
      cur = { n: n + 1, b };
      n++;
    }
    if (!found) await sleep(10_000);
  }
  if (!found) {
    console.log("Hết hạn gói mà chưa có lần kẹt nào trong thời gian đó. Chạy lại script để thử gói khác.");
    process.exit(2);
  }
  console.log(`Thấy lần kẹt ${found.gap}s giữa block ${Number(found.a.number)} và ${Number(found.b.number)}`);

  const hN = rawHeader(found.a);
  const hN1 = rawHeader(found.b);
  if (ethers.keccak256(hN) !== found.a.hash || ethers.keccak256(hN1) !== found.b.hash) throw new Error("Header dựng lại không khớp mã hash block");
  await cover.claim.staticCall(id, hN, hN1); // mô phỏng trước, nếu sai sẽ báo lý do
  console.log("Mô phỏng đòi tiền: hợp lệ. Gửi thật...");
  await (await cover.claim(id, hN, hN1)).wait(CONFIRMATIONS);

  const bal1 = await token.balanceOf(me.address);
  const after = await cover.getPolicy(id);
  const net = Number(bal1 - bal0) / 1e6;
  console.log(`Đã đòi tiền. Gói #${id} claimed=${after.claimed}. Số dư pUSDC thay đổi so với trước khi mua: ${net} (kỳ vọng +0.1 = nhận 0.2, đã trả 0.1)`);
  if (!after.claimed || Math.abs(net - 0.1) > 1e-9) throw new Error("Kết quả không như kỳ vọng");
  console.log("OK: đòi tiền thật trên QMS thành công qua đường EIP-2935 hoặc BLOCKHASH.");
}
main().catch((e) => { console.error(e.shortMessage || e.message || e); process.exit(1); });
