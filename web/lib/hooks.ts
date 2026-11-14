"use client";
// Hook đọc dữ liệu chain và contract, gửi giao dịch có báo từng giai đoạn
import { useEffect, useMemo, useRef, useState } from "react";
import { useReadContract, useReadContracts, useWriteContract, usePublicClient } from "wagmi";
import { erc20Abi, type Abi } from "viem";
import { coverAbi } from "./coverAbi";
import { COVER_ADDRESS, USDC_ADDRESS, CONFIRMATIONS, appChain } from "./config";
import { useToast } from "./toast";
import { fetchBlockTimes, gapsOf, latestBlock, loadRecentBlockTimes, type BlockTime } from "./pulse";

const cover = { address: COVER_ADDRESS, abi: coverAbi } as const;
const POLL = 10_000;

// ------------------------------------------------------------------ giờ và dữ liệu block

/** Đồng hồ theo giây, dùng cho đếm ngược */
export function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Giờ của `count` block gần nhất, tự cập nhật block mới. Tải lần đầu có thanh tiến độ. */
export function usePulse(count = 8000) {
  const [times, setTimes] = useState<BlockTime[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>({ done: 0, total: count });
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<BlockTime[]>([]);

  useEffect(() => {
    const ac = new AbortController();
    let timer: ReturnType<typeof setInterval> | undefined;

    async function boot() {
      try {
        setError(null);
        setProgress({ done: 0, total: count });
        const all = await loadRecentBlockTimes(count, (done, total) => setProgress({ done, total }), ac.signal);
        ref.current = all;
        setTimes(all);
        setProgress(null);
      } catch (e) {
        if (!ac.signal.aborted) {
          setError(e instanceof Error ? e.message : "Could not read the chain.");
          setProgress(null);
        }
      }
    }

    async function tick() {
      try {
        const [tip] = await latestBlock(ac.signal);
        const last = ref.current.length ? ref.current[ref.current.length - 1][0] : tip;
        if (tip < last) return void boot(); // chain reset: số block quay về từ đầu
        if (tip > last) {
          const fresh = await fetchBlockTimes(last + 1, tip, { signal: ac.signal });
          ref.current = [...ref.current, ...fresh].slice(-count);
          setTimes(ref.current);
        }
      } catch {
        // lỗi mạng thoáng qua, lần sau thử lại
      }
    }

    boot().then(() => {
      if (!ac.signal.aborted) timer = setInterval(tick, 5000);
    });
    return () => {
      ac.abort();
      if (timer) clearInterval(timer);
    };
  }, [count]);

  const gaps = useMemo(() => gapsOf(times), [times]);
  return { times, gaps, progress, error, tip: times.length ? times[times.length - 1] : null };
}

// ------------------------------------------------------------------ contract: thị trường, gói, giới hạn

export type Market = { id: number; thresholdSec: number; durationSec: number; active: boolean };
export type Policy = { id: number; holder: `0x${string}`; marketId: number; startBlock: number; end: number; claimed: boolean; stake: bigint };

export function useMarkets() {
  const n = useReadContract({ ...cover, functionName: "marketCount", query: { refetchInterval: POLL } });
  const count = Number(n.data ?? 0n);
  const r = useReadContracts({
    contracts: Array.from({ length: count }, (_, i) => ({ ...cover, functionName: "getMarket", args: [BigInt(i)] }) as const),
    query: { enabled: count > 0, refetchInterval: POLL },
  });
  const markets: Market[] = [];
  r.data?.forEach((x, i) => {
    const m = x.result as { thresholdSec: bigint; durationSec: bigint; active: boolean } | undefined;
    if (m) markets.push({ id: i, thresholdSec: Number(m.thresholdSec), durationSec: Number(m.durationSec), active: m.active });
  });
  return { markets, loading: n.isLoading || (count > 0 && r.isLoading), error: n.error || r.error };
}

/** Các gói của một ví (đọc tối đa 300 gói mới nhất) */
export function usePolicies(holder?: `0x${string}`) {
  const n = useReadContract({ ...cover, functionName: "policyCount", query: { refetchInterval: POLL } });
  const total = Number(n.data ?? 0n);
  const first = Math.max(0, total - 300);
  const r = useReadContracts({
    contracts: Array.from({ length: total - first }, (_, i) => ({ ...cover, functionName: "getPolicy", args: [BigInt(first + i)] }) as const),
    query: { enabled: total > 0, refetchInterval: POLL },
  });
  const policies: Policy[] = [];
  r.data?.forEach((x, i) => {
    const p = x.result as { holder: `0x${string}`; marketId: number; startBlock: bigint; end: bigint; claimed: boolean; stake: bigint } | undefined;
    if (p && holder && p.holder.toLowerCase() === holder.toLowerCase()) {
      policies.push({ id: first + i, holder: p.holder, marketId: Number(p.marketId), startBlock: Number(p.startBlock), end: Number(p.end), claimed: p.claimed, stake: p.stake });
    }
  });
  const refetch = async () => {
    await n.refetch();
    await r.refetch();
  };
  return { policies: policies.reverse(), loading: n.isLoading || (total > 0 && r.isLoading), refetch };
}

/** Giới hạn mua gói và số tiền contract đang giữ */
export function useLimits() {
  const r = useReadContracts({
    contracts: [
      { ...cover, functionName: "minStake" },
      { ...cover, functionName: "maxStake" },
      { ...cover, functionName: "maxBuyable" },
      { ...cover, functionName: "poolAssets" },
      { ...cover, functionName: "exposure" },
    ],
    query: { refetchInterval: POLL },
  });
  const v = (i: number) => (r.data?.[i]?.result as bigint | undefined) ?? 0n;
  return { minStake: v(0), maxStake: v(1), maxBuyable: v(2), pot: v(3), exposure: v(4), loading: r.isLoading, refetch: r.refetch };
}

/** Số dư USDC của ví và mức đã cho phép contract lấy */
export function useUsdc(account?: `0x${string}`) {
  const bal = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: account ? [account] : undefined, query: { enabled: !!account, refetchInterval: POLL } });
  const allow = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: "allowance", args: account ? [account, COVER_ADDRESS] : undefined, query: { enabled: !!account, refetchInterval: POLL } });
  return {
    balance: (bal.data as bigint | undefined) ?? 0n,
    allowance: (allow.data as bigint | undefined) ?? 0n,
    refetch: async () => {
      await bal.refetch();
      await allow.refetch();
    },
  };
}

// ------------------------------------------------------------------ giao dịch

export type TxState = { status: "idle" | "signing" | "pending" | "done" | "error"; hash?: string; error?: string };

/**
 * Gửi giao dịch rồi chờ đủ số block xác nhận, báo từng giai đoạn bằng thông báo góc màn hình.
 * Trả về mã giao dịch nếu thành công, null nếu thất bại.
 */
export function useTx(action: string) {
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient();
  const toast = useToast();
  const [state, setState] = useState<TxState>({ status: "idle" });

  async function send(args: { address: `0x${string}`; abi: Abi; functionName: string; args?: readonly unknown[] }, doneText?: string) {
    const id = toast.show({ kind: "wait", title: `${action}: confirm in your wallet`, body: "Check your wallet window to sign." });
    try {
      setState({ status: "signing" });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const hash = await writeContractAsync({ ...args, chainId: appChain.id } as any); // chốt chặn: ví phải đang ở đúng mạng
      setState({ status: "pending", hash });
      toast.show({ kind: "wait", title: `${action}: sent`, body: `Waiting for ${CONFIRMATIONS} block confirmation${CONFIRMATIONS > 1 ? "s" : ""}.`, hash }, id);
      const receipt = await client!.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
      if (receipt.status !== "success") throw new Error("The transaction reverted on chain.");
      setState({ status: "done", hash });
      toast.show({ kind: "done", title: `${action}: done`, body: doneText, hash }, id);
      return hash;
    } catch (e) {
      const error = shortError(e);
      setState({ status: "error", error });
      toast.show({ kind: "error", title: `${action}: failed`, body: error }, id);
      return null;
    }
  }
  return { state, send, reset: () => setState({ status: "idle" }) };
}

/** Rút gọn lỗi ví và contract thành một câu dễ hiểu */
export function shortError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/User rejected|denied/i.test(msg)) return "You rejected the request in your wallet.";
  if (/StakeOutOfRange/.test(msg)) return "That amount is outside the allowed range.";
  if (/OverCapacity/.test(msg)) return "The pot cannot cover that much right now. Try a smaller amount.";
  if (/MarketOff/.test(msg)) return "This market is not on sale.";
  if (/AlreadyClaimed/.test(msg)) return "This ticket has already been paid.";
  if (/OutsideWindow/.test(msg)) return "That stall was not inside this ticket's window.";
  if (/NotSlow/.test(msg)) return "The gap between those blocks is not above this market's threshold.";
  if (/NotConsecutive/.test(msg)) return "The two headers are not consecutive blocks.";
  if (/BadHeader/.test(msg)) return "The block proof was rejected. It may be too old (about 26 hours is the limit).";
  if (/BadInput/.test(msg)) return "The contract rejected the input.";
  if (/insufficient funds/i.test(msg)) return "Not enough QMS for gas. Get some from the QMS faucet.";
  if (/transfer amount exceeds balance|ERC20InsufficientBalance/i.test(msg)) return "Not enough USDC for this amount.";
  return msg.split("\n")[0].slice(0, 160);
}
