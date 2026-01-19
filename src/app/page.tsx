"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useChainId,
  useConnect,
  useDisconnect,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useSwitchChain,
} from "wagmi";
import { formatUnits, parseUnits } from "viem";
import { bankNoteAbi, uniV3PoolAbi } from "@/config/abi";
import {
  CONTRACT_ADDRESS,
  EXPLORER_BASE,
  monad,
  WMON_ADDRESS,
  V3_POOL_ADDRESS,
  WMON_USD_V3_POOL_ADDRESS,
  INITIAL_SUPPLY_TOKENS,
  CIRCULATING_SUPPLY_TOKENS,
} from "@/config/monad";
import { ExternalLink, RefreshCw } from "lucide-react";

/* ---------------------------------- */
/* Helpers                             */
/* ---------------------------------- */

const ONE_E18 = 10n ** 18n;
const DAYS_IN_YEAR = 365n;
const Q192 = 2n ** 192n;

function cn(...xs: Array<string | false | undefined>) {
  return xs.filter(Boolean).join(" ");
}

function shortAddr(a?: string) {
  if (!a) return "—";
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function fmtCompact(n: number) {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(6);
}

function priceFromSqrtX96(sqrtPriceX96: bigint, dec0: number, dec1: number) {
  // price token1 per token0, scaled 1e18
  const num = sqrtPriceX96 * sqrtPriceX96;
  let priceE18 = (num * ONE_E18) / Q192;

  // adjust for decimals: token0 -> token1
  if (dec0 > dec1) priceE18 *= 10n ** BigInt(dec0 - dec1);
  else if (dec1 > dec0) priceE18 /= 10n ** BigInt(dec1 - dec0);

  return priceE18;
}

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 shadow-[0_10px_40px_rgba(0,0,0,0.35)]">
      <div className="text-sm text-slate-300">{title}</div>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function StatValue({ big, sub }: { big: string; sub?: string }) {
  return (
    <div>
      <div className="text-3xl font-semibold tracking-tight">{big}</div>
      {sub ? <div className="mt-1 text-sm text-slate-300">{sub}</div> : null}
    </div>
  );
}

function toCsv(rows: Record<string, string | number>[]) {
  const cols = Object.keys(rows[0] ?? {});
  const header = cols.join(",");
  const body = rows
    .map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))
    .join("\n");
  return `${header}\n${body}`;
}

/* ---------------------------------- */
/* Types                               */
/* ---------------------------------- */

type Stake = {
  startTimestamp: bigint;
  lockDays: number;
  amount: bigint;
  shares: bigint;
  autoRenew: boolean;
};

/* ---------------------------------- */
/* Page                                */
/* ---------------------------------- */

export default function Page() {
  // hydration safety
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const { address, isConnected, connector } = useAccount();
  const safeConnected = mounted && isConnected;
  const safeAddress = mounted ? address : undefined;

  const chainId = useChainId();
  const isMonad = chainId === monad.id;

  const { connect, connectors, isPending: connecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();

  const docsUrl = "/docs.html";

  // UI state
  const [stakeAmount, setStakeAmount] = useState("");
  const [stakeDays, setStakeDays] = useState("1");
  const [endIdx, setEndIdx] = useState("");

  const [statusMsg, setStatusMsg] = useState("");
  const [lastError, setLastError] = useState("");

  /* ---------------------------------- */
  /* Token reads                         */
  /* ---------------------------------- */

  const { data: decimals } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "decimals",
  });
  const dec = Number(decimals ?? 18);

  const { data: symbol } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "symbol",
  });

  const { data: balRaw, refetch: refetchBal } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "balanceOf",
    args: safeAddress ? [safeAddress] : undefined,
    query: { enabled: Boolean(safeAddress) },
  });

  const walletBalHuman = balRaw ? Number(formatUnits(balRaw, dec)) : 0;

  const { data: totalSupplyRaw, refetch: refetchSupply } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "totalSupply",
  });

  const totalSupplyHuman = totalSupplyRaw
    ? Number(formatUnits(BigInt(totalSupplyRaw), dec))
    : 0;

  const { data: shareRateRaw, refetch: refetchShareRate } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "shareRate",
  });

  const shareRateE18 = shareRateRaw ? BigInt(shareRateRaw) : ONE_E18;
  const shareRateHuman = shareRateRaw
    ? Number(formatUnits(shareRateE18, 18))
    : 1.0;

  const { data: totalSharesRaw, refetch: refetchTotalShares } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "totalShares",
  });

  const totalSharesHuman = totalSharesRaw
    ? Number(formatUnits(BigInt(totalSharesRaw), 18))
    : 0;

  const { data: metrics } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "metrics",
  });

  const aprBasisNum = metrics ? Number((metrics as any)[0]) : 369;

  const { data: stakesRaw, refetch: refetchStakes } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "stakesOf",
    args: safeAddress ? [safeAddress] : undefined,
    query: { enabled: Boolean(safeAddress) },
  });

  const stakes = (stakesRaw ?? []) as unknown as Stake[];

  const walletStakeShares = useMemo(() => {
    return stakes.reduce((acc, s) => acc + (s.shares ?? 0n), 0n);
  }, [stakes]);

  const walletStakeSharesHuman = Number(formatUnits(walletStakeShares, 18));

  /* ---------------------------------- */
  /* Contract constants (for estimator)  */
  /* ---------------------------------- */

  const { data: BASIS_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "BASIS",
  });
  const { data: APR_BASIS_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "APR_BASIS",
  });
  const { data: EARLY_PENALTY_BASIS_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "EARLY_PENALTY_BASIS",
  });
  const { data: LATE_PENALTY_BASIS_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "LATE_PENALTY_BASIS",
  });
  const { data: LPB_PER_YEAR_BPS_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "LPB_PER_YEAR_BPS",
  });
  const { data: LPB_MAX_YEARS_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "LPB_MAX_YEARS",
  });
  const { data: BPB_MAX_BPS_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "BPB_MAX_BPS",
  });
  const { data: BPB_CAP_RAW } = useReadContract({
    chainId: monad.id,
    abi: bankNoteAbi,
    address: CONTRACT_ADDRESS,
    functionName: "BPB_CAP",
  });

  const BASIS = BigInt(BASIS_RAW ?? 10000);
  const APR_BASIS = BigInt(APR_BASIS_RAW ?? 369);
  const EARLY_PENALTY_BASIS = BigInt(EARLY_PENALTY_BASIS_RAW ?? 2500);
  const LATE_PENALTY_BASIS = BigInt(LATE_PENALTY_BASIS_RAW ?? 2500);
  const LPB_PER_YEAR_BPS = BigInt(LPB_PER_YEAR_BPS_RAW ?? 2000);
  const LPB_MAX_YEARS = BigInt(LPB_MAX_YEARS_RAW ?? 10);
  const BPB_MAX_BPS = BigInt(BPB_MAX_BPS_RAW ?? 1000);
  const BPB_CAP = BigInt(BPB_CAP_RAW ?? 0);

  /* ---------------------------------- */
  /* Uniswap V3 pricing (bNote/WMON)     */
  /* ---------------------------------- */

  const { data: poolSlot0, refetch: refetchPoolSlot0 } = useReadContract({
    chainId: monad.id,
    abi: uniV3PoolAbi,
    address: V3_POOL_ADDRESS,
    functionName: "slot0",
  });

  const bnoteWmonPriceE18 = useMemo(() => {
    if (!poolSlot0) return null;
    const sqrt = BigInt((poolSlot0 as any)[0]);
    return priceFromSqrtX96(sqrt, dec, 18);
  }, [poolSlot0, dec]);

  const bnoteWmonPrice =
    bnoteWmonPriceE18 ? Number(formatUnits(bnoteWmonPriceE18, 18)) : null;

  /* ---------------------------------- */
  /* Uniswap V3 pricing (WMON/USD)       */
  /* ---------------------------------- */

  const { data: usdSlot0, refetch: refetchUsdSlot0 } = useReadContract({
    chainId: monad.id,
    abi: uniV3PoolAbi,
    address: WMON_USD_V3_POOL_ADDRESS,
    functionName: "slot0",
  });

  const wmonUsdPrice = useMemo(() => {
    if (!usdSlot0) return null;
    const sqrt = BigInt((usdSlot0 as any)[0]);
    // assume USD token decimals = 6 in this pool
    const priceE18 = priceFromSqrtX96(sqrt, 18, 6);
    return Number(formatUnits(priceE18, 18));
  }, [usdSlot0]);

  const bnoteUsdPrice =
    bnoteWmonPrice && wmonUsdPrice ? bnoteWmonPrice * wmonUsdPrice : null;

  /* ---------------------------------- */
  /* Derived metrics                     */
  /* ---------------------------------- */

  const walletValueWmon = useMemo(() => {
    if (!bnoteWmonPrice || !balRaw) return 0;
    const bal = Number(formatUnits(BigInt(balRaw), dec));
    return bal * bnoteWmonPrice;
  }, [bnoteWmonPrice, balRaw, dec]);

  const marketCapWmon = useMemo(() => {
    if (!bnoteWmonPrice) return 0;
    return CIRCULATING_SUPPLY_TOKENS * bnoteWmonPrice;
  }, [bnoteWmonPrice]);

  /* ---------------------------------- */
  /* Write hooks                         */
  /* ---------------------------------- */

  const { writeContractAsync, data: txHash, isPending: writing } =
    useWriteContract();

  const {
    isLoading: waitingTx,
    isSuccess: txSuccess,
    isError: txFailed,
    error: txError,
  } = useWaitForTransactionReceipt({
    chainId: monad.id,
    hash: txHash,
    query: { enabled: Boolean(txHash) },
  });

  /* ---------------------------------- */
  /* Switching logic                     */
  /* ---------------------------------- */

  const switchToMonad = async () => {
    if (chainId === monad.id) return;

    try {
      await switchChainAsync({ chainId: monad.id });
      return;
    } catch {
      // fall back
    }

    const isInjected = connector?.id === "injected";
    const eth = (window as any).ethereum;

    if (isInjected && eth?.request) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: "0x8f", // 143
            chainName: "Monad Mainnet",
            rpcUrls: ["https://rpc.monad.xyz"],
            nativeCurrency: { name: "Monad", symbol: "MON", decimals: 18 },
            blockExplorerUrls: ["https://monadscan.com"],
          },
        ],
      });

      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x8f" }],
      });

      await switchChainAsync({ chainId: monad.id });
      return;
    }

    throw new Error(
      "Please switch your wallet network to Monad Mainnet (chainId 143) and try again."
    );
  };

  const isActionDisabled = !safeConnected || !mounted || writing || waitingTx;

  /* ---------------------------------- */
  /* Refresh                            */
  /* ---------------------------------- */

  const refreshAll = async () => {
    try {
      await Promise.all([
        refetchSupply?.(),
        refetchBal?.(),
        refetchStakes?.(),
        refetchShareRate?.(),
        refetchTotalShares?.(),
        refetchPoolSlot0?.(),
        refetchUsdSlot0?.(),
      ]);
    } catch (e) {
      console.warn("refreshAll failed:", e);
    }
  };

  useEffect(() => {
    if (!txHash) return;

    if (waitingTx) {
      setLastError("");
      setStatusMsg("Waiting for confirmation…");
      return;
    }

    if (txSuccess) {
      setLastError("");
      setStatusMsg("Confirmed ✅ Refreshing…");
      refreshAll().finally(() => setStatusMsg(""));
      return;
    }

    if (txFailed) {
      setStatusMsg("");
      setLastError(
        (txError as any)?.shortMessage ||
          (txError as any)?.message ||
          "Transaction failed."
      );
    }
  }, [txHash, waitingTx, txSuccess, txFailed, txError]);

  useEffect(() => {
    if (!safeAddress) return;
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeAddress]);

  /* ---------------------------------- */
  /* CSV export                          */
  /* ---------------------------------- */

  const stakesCsvRows = useMemo(() => {
    return stakes.map((s, i) => ({
      index: i,
      amount: Number(formatUnits(s.amount, dec)),
      shares: Number(formatUnits(s.shares, 18)),
      lockDays: s.lockDays,
      startDate: new Date(Number(s.startTimestamp) * 1000)
        .toISOString()
        .slice(0, 10),
    }));
  }, [stakes, dec]);

  const exportCsv = () => {
    if (!stakesCsvRows.length) return;
    const csv = toCsv(stakesCsvRows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bnote-stakes.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyCsv = async () => {
    if (!stakesCsvRows.length) return;
    const csv = toCsv(stakesCsvRows);
    await navigator.clipboard.writeText(csv);
    alert("CSV copied to clipboard");
  };

  /* ---------------------------------- */
  /* Estimator (LPB + BPB)              */
  /* ---------------------------------- */

  const parsedStake = useMemo(() => {
    const raw = (stakeAmount ?? "").trim().replaceAll(",", "");
    const daysNum = Number(stakeDays || "1");

    if (!raw)
      return { ok: false as const, reason: "Enter amount", amt: 0n, days: daysNum };

    if (!/^\d*\.?\d+$/.test(raw))
      return { ok: false as const, reason: "Amount must be a number", amt: 0n, days: daysNum };

    if (!Number.isFinite(daysNum) || daysNum < 1 || daysNum > 5555)
      return { ok: false as const, reason: "Days 1..5555", amt: 0n, days: daysNum };

    try {
      const amt = parseUnits(raw, dec);
      if (amt <= 0n)
        return { ok: false as const, reason: "Amount > 0", amt: 0n, days: daysNum };
      return { ok: true as const, reason: "", amt, days: daysNum };
    } catch {
      return { ok: false as const, reason: "Invalid amount", amt: 0n, days: daysNum };
    }
  }, [stakeAmount, stakeDays, dec]);

  const estimate = useMemo(() => {
    if (!parsedStake.ok) return null;

    const amt = parsedStake.amt;
    const daysLocked = BigInt(parsedStake.days);

    // LPB: full years only, capped
    const years = daysLocked / 365n;
    const cappedYears = years > LPB_MAX_YEARS ? LPB_MAX_YEARS : years;
    const lpbBps = cappedYears * LPB_PER_YEAR_BPS;

    // BPB: linear up to cap
    let bpbBps = 0n;
    if (BPB_CAP > 0n) {
      const cappedAmt = amt < BPB_CAP ? amt : BPB_CAP;
      bpbBps = (cappedAmt * BPB_MAX_BPS) / BPB_CAP;
    }

    const bonusBps = lpbBps + bpbBps;

    // shares = amount * 1e18 * (BASIS + bonus)/shareRate/BASIS
    const shares = (amt * ONE_E18 * (BASIS + bonusBps)) / shareRateE18 / BASIS;

    // base = shares * shareRate / 1e18
    const base = (shares * shareRateE18) / ONE_E18;

    // interest at unlock = base * APR_BASIS * days / (BASIS * 365)
    const interestAtUnlock = (base * APR_BASIS * daysLocked) / (BASIS * DAYS_IN_YEAR);

    const grossAtUnlock = base + interestAtUnlock;

    // End today early penalty (max at day 0)
    const grossNow = base;
    const earlyPenaltyNow =
      (grossNow * EARLY_PENALTY_BASIS * (daysLocked - 0n)) / (daysLocked * BASIS);
    const netNow = grossNow - earlyPenaltyNow;

    // +7 days late preview
    const lateDays = 7n;
    const daysStakedLate = daysLocked + lateDays;
    const interestLate = (base * APR_BASIS * daysStakedLate) / (BASIS * DAYS_IN_YEAR);
    const grossLate = base + interestLate;
    const lateDaysCapped = lateDays > daysLocked ? daysLocked : lateDays;
    const latePenalty =
      (grossLate * LATE_PENALTY_BASIS * lateDaysCapped) / (daysLocked * BASIS);
    const netLate = grossLate - latePenalty;

    return {
      shares,
      lpbBps,
      bpbBps,
      bonusBps,
      grossAtUnlock,
      netNow,
      earlyPenaltyNow,
      netLate,
      latePenalty,
    };
  }, [
    parsedStake,
    BASIS,
    APR_BASIS,
    EARLY_PENALTY_BASIS,
    LATE_PENALTY_BASIS,
    LPB_PER_YEAR_BPS,
    LPB_MAX_YEARS,
    BPB_MAX_BPS,
    BPB_CAP,
    shareRateE18,
  ]);

  const unlockDateStr = useMemo(() => {
    if (!mounted) return "—";
    const d = Number(stakeDays || "1");
    if (!Number.isFinite(d) || d < 1) return "—";
    const ms = Date.now() + d * 86400 * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }, [mounted, stakeDays]);

  const setMax = () => {
    if (!balRaw) return;
    const s = formatUnits(BigInt(balRaw), dec);
    const num = Number(s);
    if (!Number.isFinite(num)) return;
    const pretty =
      Math.abs(num - Math.round(num)) < 1e-12
        ? String(Math.round(num))
        : num.toFixed(6).replace(/\.?0+$/, "");
    setStakeAmount(pretty);
  };

  /* ---------------------------------- */
  /* UI                                 */
  /* ---------------------------------- */

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-3 w-3 rounded-full bg-sky-200 shadow-[0_0_30px_rgba(125,211,252,0.65)]" />
            <div className="text-2xl font-semibold">BankNote dApp</div>
          </div>
          <div className="mt-1 text-sm text-slate-300">Monad • {symbol ?? "bNote"}</div>

          <div className="mt-1 text-xs text-slate-400">
            V3 Pool:{" "}
            <a
              className="underline"
              href={`${EXPLORER_BASE}/address/${V3_POOL_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddr(V3_POOL_ADDRESS)}
            </a>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
            href={docsUrl}
            title="Open Docs"
          >
            Docs <ExternalLink size={16} />
          </a>

          {!safeConnected ? (
            <div className="flex flex-col items-end gap-2">
              {!mounted ? (
                <div className="text-xs text-slate-400">Loading wallets…</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {connectors.map((c) => (
                      <button
                        key={c.uid}
                        onClick={() => connect({ connector: c })}
                        disabled={connecting}
                        className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-60"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                  <div className="text-xs text-slate-400">Choose MetaMask or WalletConnect</div>
                </>
              )}
            </div>
          ) : (
            <button
              onClick={() => disconnect()}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
            >
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Status/Error Banner */}
      {(statusMsg || lastError) && (
        <div
          className={cn(
            "mt-6 rounded-2xl border p-4 text-sm",
            lastError
              ? "border-rose-400/30 bg-rose-400/10 text-rose-100"
              : "border-sky-400/20 bg-sky-400/10 text-sky-100"
          )}
        >
          {lastError ? lastError : statusMsg}
        </div>
      )}

      {/* Wrong network banner */}
      {safeConnected && !isMonad && (
        <div className="mt-4 rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm">
          You’re connected to the wrong network. Please switch to <b>Monad Mainnet</b> (chainId 143).
          <button
            onClick={async () => {
              setLastError("");
              setStatusMsg("Switching to Monad…");
              try {
                await switchToMonad();
                setStatusMsg("Switched to Monad.");
                await refreshAll();
                setStatusMsg("");
              } catch (e: any) {
                setStatusMsg("");
                setLastError(e?.shortMessage || e?.message || "Failed to switch network.");
              }
            }}
            className="ml-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs hover:bg-amber-400/20"
          >
            Switch to Monad
          </button>
        </div>
      )}

      {/* Stats grid (3 columns) */}
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card title="Price (USD)">
          <StatValue
            big={bnoteUsdPrice ? `$${fmtCompact(bnoteUsdPrice)}` : "—"}
            sub="Derived from WMON/USD V3"
          />
        </Card>

        <Card title="Price (WMON)">
          <StatValue
            big={bnoteWmonPrice ? fmtCompact(bnoteWmonPrice) : "—"}
            sub={
              bnoteWmonPrice
                ? `1 ${symbol ?? "bNote"} ≈ ${bnoteWmonPrice.toFixed(6)} WMON`
                : "Waiting for V3 slot0…"
            }
          />
        </Card>

        <Card title="Wallet Value (WMON)">
          <StatValue
            big={bnoteWmonPrice ? fmtCompact(walletValueWmon) : "—"}
            sub="Balance × V3 price"
          />
        </Card>

        <Card title="Market Cap (WMON)">
          <StatValue
            big={bnoteWmonPrice ? fmtCompact(marketCapWmon) : "—"}
            sub={`Circ: ${CIRCULATING_SUPPLY_TOKENS.toLocaleString()} • Init: ${INITIAL_SUPPLY_TOKENS.toLocaleString()}`}
          />
        </Card>

        <Card title="Supply Breakdown">
          <div className="text-sm text-slate-200">
            <div className="text-2xl font-semibold">
              {CIRCULATING_SUPPLY_TOKENS.toLocaleString()} {symbol ?? "bNote"}
            </div>
            <div className="mt-1 text-xs text-slate-300">Circulating (manual config)</div>

            <div className="mt-4 text-xs text-slate-300">
              <div>Initial supply: {INITIAL_SUPPLY_TOKENS.toLocaleString()}</div>
              <div>Total supply cap: none</div>
              <div className="mt-2 text-slate-400">
                On-chain totalSupply (informational):{" "}
                {totalSupplyRaw ? totalSupplyHuman.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}
              </div>
              <div className="mt-2 text-slate-400">
                Note: Non-circulating is <b>not</b> assumed burned.
              </div>
            </div>
          </div>
        </Card>

        <Card title="APR">
          <StatValue big={`${(aprBasisNum / 100).toFixed(2)}%`} sub={`Share Rate: ${shareRateHuman.toFixed(4)}`} />
        </Card>
      </div>

      {/* Wallet panel */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="text-xl font-semibold">Wallet</div>
        <div className="mt-4 grid grid-cols-1 gap-3 text-sm">
          <div className="flex items-center justify-between border-b border-white/5 pb-3">
            <div className="text-slate-300">Account</div>
            <div className="font-mono">{safeAddress ? safeAddress : "—"}</div>
          </div>
          <div className="flex items-center justify-between border-b border-white/5 pb-3">
            <div className="text-slate-300">Balance</div>
            <div>
              {walletBalHuman.toFixed(6).replace(/\.?0+$/, "")} {symbol ?? "bNote"}
            </div>
          </div>
          <div className="flex items-center justify-between border-b border-white/5 pb-3">
            <div className="text-slate-300">Total Shares (Wallet)</div>
            <div>{walletStakeSharesHuman.toLocaleString(undefined, { maximumFractionDigits: 4 })}</div>
          </div>
          <div className="flex items-center justify-between">
            <div className="text-slate-300">Total Shares (Contract)</div>
            <div>{totalSharesHuman.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="text-xl font-semibold">Actions</div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Start Stake */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="text-lg font-semibold">Start a Stake</div>

            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <div className="text-xs text-slate-300">Amount ({symbol ?? "bNote"})</div>
                  <button
                    type="button"
                    onClick={setMax}
                    disabled={!safeConnected || !balRaw}
                    className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] hover:bg-white/10 disabled:opacity-50"
                    title="Set amount to wallet balance"
                  >
                    Max
                  </button>
                </div>
                <input
                  value={stakeAmount}
                  onChange={(e) => setStakeAmount(e.target.value)}
                  placeholder="e.g. 1000"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2 outline-none focus:ring-2 focus:ring-sky-400/30"
                />
              </div>

              <div>
                <div className="text-xs text-slate-300">Days locked (min 1, max 5555)</div>
                <input
                  value={stakeDays}
                  onChange={(e) => setStakeDays(e.target.value)}
                  placeholder="1"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2 outline-none focus:ring-2 focus:ring-sky-400/30"
                />
              </div>
            </div>

            {/* Estimates */}
            <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm">
              <div className="flex items-center justify-between">
                <div className="font-semibold">Estimates</div>
                <div className="text-xs text-slate-300">
                  Unlock date: <span className="font-mono">{unlockDateStr}</span>
                </div>
              </div>

              {!parsedStake.ok ? (
                <div className="mt-2 text-xs text-slate-300">{parsedStake.reason}</div>
              ) : !estimate ? (
                <div className="mt-2 text-xs text-slate-300">—</div>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <div className="text-xs text-slate-300">Est. Shares</div>
                    <div className="mt-1 font-mono text-sm">
                      {Number(formatUnits(estimate.shares, 18)).toLocaleString(undefined, {
                        maximumFractionDigits: 6,
                      })}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-300">
                      LPB: +{(Number(estimate.lpbBps) / 100).toFixed(2)}% • BPB: +
                      {(Number(estimate.bpbBps) / 100).toFixed(2)}%
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <div className="text-xs text-slate-300">Net at Unlock (no penalty)</div>
                    <div className="mt-1 font-mono text-sm">
                      {Number(formatUnits(estimate.grossAtUnlock, dec)).toLocaleString(undefined, {
                        maximumFractionDigits: 6,
                      })}{" "}
                      {symbol ?? "bNote"}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-300">Includes APR over lock period.</div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <div className="text-xs text-slate-300">Penalty Preview</div>
                    <div className="mt-1 text-[12px] text-slate-200">
                      End today:{" "}
                      <span className="font-mono">
                        {Number(formatUnits(estimate.netNow, dec)).toLocaleString(undefined, {
                          maximumFractionDigits: 6,
                        })}
                      </span>{" "}
                      <span className="text-slate-300">
                        (penalty{" "}
                        {Number(formatUnits(estimate.earlyPenaltyNow, dec)).toLocaleString(undefined, {
                          maximumFractionDigits: 6,
                        })}
                        )
                      </span>
                    </div>
                    <div className="mt-1 text-[12px] text-slate-200">
                      +7 days late:{" "}
                      <span className="font-mono">
                        {Number(formatUnits(estimate.netLate, dec)).toLocaleString(undefined, {
                          maximumFractionDigits: 6,
                        })}
                      </span>{" "}
                      <span className="text-slate-300">
                        (penalty{" "}
                        {Number(formatUnits(estimate.latePenalty, dec)).toLocaleString(undefined, {
                          maximumFractionDigits: 6,
                        })}
                        )
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-300">
                      Estimates only. On-chain uses exact block timestamps.
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={isActionDisabled || !(stakeAmount ?? "").trim()}
              onClick={async () => {
                setLastError("");
                setStatusMsg("");

                try {
                  if (!safeConnected || !safeAddress) throw new Error("Connect your wallet first.");

                  const amtStr = (stakeAmount ?? "").trim().replaceAll(",", "");
                  if (!amtStr) throw new Error("Enter an amount first.");
                  if (!/^\d*\.?\d+$/.test(amtStr)) throw new Error("Amount must be a number.");

                  const days = Number(stakeDays || "1");
                  if (!Number.isFinite(days) || days < 1 || days > 5555) throw new Error("Days must be 1..5555.");

                  const amt = parseUnits(amtStr, dec);
                  if (amt <= 0n) throw new Error("Amount must be > 0.");

                  setStatusMsg("Switching to Monad…");
                  await switchToMonad();

                  setStatusMsg("Opening wallet…");
                  const hash = await writeContractAsync({
                    chainId: monad.id,
                    account: safeAddress,
                    abi: bankNoteAbi,
                    address: CONTRACT_ADDRESS,
                    functionName: "stakeStart",
                    args: [amt, days, false],
                  });

                  setStatusMsg(`Transaction sent: ${hash.slice(0, 10)}…`);
                } catch (e: any) {
                  setStatusMsg("");
                  setLastError(e?.shortMessage || e?.message || "Stake failed.");
                }
              }}
              className={cn(
                "mt-4 rounded-xl px-5 py-2 text-sm font-semibold",
                "border border-sky-400/20 bg-sky-400/10 hover:bg-sky-400/15",
                "disabled:cursor-not-allowed disabled:opacity-50"
              )}
            >
              {writing || waitingTx ? "Working…" : "Stake"}
            </button>
          </div>

          {/* End Stake */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="text-lg font-semibold">End a Stake</div>

            <div className="mt-3">
              <div className="text-xs text-slate-300">End by index…</div>
              <input
                value={endIdx}
                onChange={(e) => setEndIdx(e.target.value)}
                placeholder="e.g. 0"
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2 outline-none focus:ring-2 focus:ring-rose-400/20"
              />
              <div className="mt-2 text-xs text-slate-300">Tip: You can also end directly from the table below.</div>
            </div>

            <button
              type="button"
              disabled={isActionDisabled}
              onClick={async () => {
                setLastError("");
                setStatusMsg("");

                try {
                  if (!safeConnected || !safeAddress) throw new Error("Connect your wallet first.");

                  const idx = Number(endIdx);
                  if (!Number.isFinite(idx) || idx < 0) throw new Error("Enter a valid stake index.");

                  setStatusMsg("Switching to Monad…");
                  await switchToMonad();

                  setStatusMsg("Opening wallet…");
                  const hash = await writeContractAsync({
                    chainId: monad.id,
                    account: safeAddress,
                    abi: bankNoteAbi,
                    address: CONTRACT_ADDRESS,
                    functionName: "stakeEnd",
                    args: [BigInt(idx)],
                  });

                  setStatusMsg(`Transaction sent: ${hash.slice(0, 10)}…`);
                } catch (e: any) {
                  setStatusMsg("");
                  setLastError(e?.shortMessage || e?.message || "End stake failed.");
                }
              }}
              className={cn(
                "mt-4 rounded-xl px-5 py-2 text-sm font-semibold",
                "border border-rose-400/20 bg-rose-400/10 hover:bg-rose-400/15",
                "disabled:cursor-not-allowed disabled:opacity-50"
              )}
            >
              {writing || waitingTx ? "Working…" : "End Stake"}
            </button>

            <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-slate-300">
              Early & late penalties can apply (up to 25%).
              <div className="mt-1 text-slate-400">
                Your wallet stakes show below. If you end from the table, it uses the row index.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stakes */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xl font-semibold">Your Stakes</div>
            <div className="mt-1 text-sm text-slate-300">
              On-chain results depend on timestamps. Estimates are previews.
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={exportCsv}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
            >
              Export CSV
            </button>
            <button
              onClick={copyCsv}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
            >
              Copy CSV
            </button>
            <button
              onClick={refreshAll}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
            >
              <RefreshCw size={16} /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          {stakes.length === 0 ? (
            <div className="text-slate-300">No stakes yet.</div>
          ) : (
            <table className="min-w-full text-sm">
  <thead className="text-slate-300">
    <tr className="border-b border-white/10">
      <th className="py-2 text-left">Index</th>
      <th className="py-2 text-left">Amount</th>
      <th className="py-2 text-left">Shares</th>
      <th className="py-2 text-left">Lock Days</th>
      <th className="py-2 text-left">Start</th>
      <th className="py-2 text-left">End</th>
      <th className="py-2 text-left">Action</th>
    </tr>
  </thead>

  <tbody>
    {stakes.map((s, i) => (
      <tr key={i} className="border-b border-white/5">
        <td className="py-2">{i}</td>

        <td className="py-2">
          {Number(formatUnits(s.amount, dec)).toLocaleString(undefined, {
            maximumFractionDigits: 6,
          })}
        </td>

        <td className="py-2">
          {Number(formatUnits(s.shares, 18)).toLocaleString(undefined, {
            maximumFractionDigits: 6,
          })}
        </td>

        <td className="py-2">{s.lockDays}</td>

        <td className="py-2">
          {new Date(Number(s.startTimestamp) * 1000).toISOString().slice(0, 10)}
        </td>

        <td className="py-2">
          {new Date(
            (Number(s.startTimestamp) + Number(s.lockDays) * 86400) * 1000
          )
            .toISOString()
            .slice(0, 10)}
        </td>

        <td className="py-2">
          <button
            disabled={writing || waitingTx}
            onClick={async () => {
              setLastError("");
              setStatusMsg("");

              try {
                if (!safeConnected || !safeAddress)
                  throw new Error("Connect your wallet first.");

                setStatusMsg("Switching to Monad…");
                await switchToMonad();

                setStatusMsg("Opening wallet…");
                const hash = await writeContractAsync({
                  chainId: monad.id,
                  account: safeAddress,
                  abi: bankNoteAbi,
                  address: CONTRACT_ADDRESS,
                  functionName: "stakeEnd",
                  args: [BigInt(i)],
                });

                setStatusMsg(`Transaction sent: ${hash.slice(0, 10)}…`);
              } catch (e: any) {
                console.error("END_ROW_ERROR:", e);
                setStatusMsg("");
                setLastError(
                  e?.shortMessage || e?.message || "End stake failed."
                );
              }
            }}
            className="rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-1 text-xs hover:bg-rose-400/15 disabled:opacity-50"
          >
            End
          </button>
        </td>
      </tr>
    ))}
  </tbody>
</table>

          )}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-10 text-xs text-slate-400">
        Prices derived from Uniswap V3 slot0. bNote contract:{" "}
        <a
          className="underline"
          href={`${EXPLORER_BASE}/token/${CONTRACT_ADDRESS}`}
          target="_blank"
          rel="noreferrer"
        >
          {shortAddr(CONTRACT_ADDRESS)}
        </a>
      </div>
    </main>
  );
}
