// Dựng lại header thô (RLP) của một block từ dữ liệu RPC, để nộp làm bằng chứng cho contract.
// Mã hash của header dựng lại phải bằng đúng mã hash block mà RPC trả về.
import { keccak256, toRlp, type Hex } from "viem";
import { RPC_URL } from "./pulse";

type RpcBlock = Record<string, string | undefined> & { hash: string; number: string; timestamp: string };

// Thứ tự các trường header của Ethereum. Từ baseFeePerGas trở đi là trường tuỳ chọn (tuỳ hard fork).
const REQUIRED = [
  "parentHash", "sha3Uncles", "miner", "stateRoot", "transactionsRoot", "receiptsRoot", "logsBloom",
  "difficulty", "number", "gasLimit", "gasUsed", "timestamp", "extraData", "mixHash", "nonce",
] as const;
const OPTIONAL = ["baseFeePerGas", "withdrawalsRoot", "blobGasUsed", "excessBlobGas", "parentBeaconBlockRoot", "requestsHash"] as const;

// Các trường là số: RLP ghi số nguyên ngắn nhất, số 0 là chuỗi rỗng
const QUANTITIES = new Set(["difficulty", "number", "gasLimit", "gasUsed", "timestamp", "baseFeePerGas", "blobGasUsed", "excessBlobGas"]);

function field(name: string, value: string): Hex {
  if (!QUANTITIES.has(name)) return value as Hex; // trường chuỗi byte giữ nguyên
  if (BigInt(value) === 0n) return "0x";
  const hex = BigInt(value).toString(16);
  return ("0x" + (hex.length % 2 ? "0" + hex : hex)) as Hex;
}

/** Header thô (hex) của block, dựng từ dữ liệu `eth_getBlockByNumber` */
export function rawHeader(block: RpcBlock): Hex {
  const values: Hex[] = REQUIRED.map((k) => {
    const v = block[k];
    if (v === undefined) throw new Error(`Block thiếu trường ${k}`);
    return field(k, v);
  });
  for (const k of OPTIONAL) {
    const v = block[k];
    if (v === undefined) break; // các trường tuỳ chọn phải liền nhau
    values.push(field(k, v));
  }
  return toRlp(values, "hex");
}

export async function fetchBlock(n: number | "latest", signal?: AbortSignal): Promise<RpcBlock> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBlockByNumber", params: [n === "latest" ? "latest" : "0x" + n.toString(16), false] }),
    signal,
  });
  const j = (await res.json()) as { result?: RpcBlock; error?: { message: string } };
  if (!j.result) throw new Error(j.error?.message ?? `Không tìm thấy block ${n}`);
  return j.result;
}

/** Lấy header thô của hai block liền nhau N và N+1, kiểm mã hash trước khi trả về */
export async function fetchProofHeaders(n: number, signal?: AbortSignal): Promise<{ headerN: Hex; headerN1: Hex }> {
  const [a, b] = await Promise.all([fetchBlock(n, signal), fetchBlock(n + 1, signal)]);
  const headerN = rawHeader(a);
  const headerN1 = rawHeader(b);
  if (keccak256(headerN) !== a.hash || keccak256(headerN1) !== b.hash) {
    throw new Error("Header dựng lại không khớp mã hash block. Không thể dùng làm bằng chứng.");
  }
  return { headerN, headerN1 };
}
