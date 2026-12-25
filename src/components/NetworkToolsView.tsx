import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Gauge, Play, RotateCcw, Shield, Wrench } from 'lucide-react';
import { SparklineChart } from './SparklineChart';
import { computeJitterMs, formatBytesCompact } from '../core/liveMetrics';
import type {
  LiveDiagnosticStep,
  LiveDiagnosticsResponse,
  LiveNetworkInterface,
  NetworkBoostTweak,
} from '../core/types';

interface NetworkToolsViewProps {
  boostTweaks: NetworkBoostTweak[];
  liveInterfaces: LiveNetworkInterface[];
  isElevated: boolean;
  onApplyBoost: (id: string, nextValue: string) => void;
  onResetBoost: () => void;
  onNotify: (msg: string) => void;
}

interface RealSpeedResult {
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  jitterMs: number;
  testedAt: string;
}

export function NetworkToolsView({
  boostTweaks,
  liveInterfaces,
  isElevated,
  onApplyBoost,
  onResetBoost,
  onNotify,
}: NetworkToolsViewProps) {
  const [testing, setTesting] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'ping' | 'download' | 'upload' | 'done'>('idle');
  const [dlSeries, setDlSeries] = useState<number[]>([]);
  const [ulSeries, setUlSeries] = useState<number[]>([]);
  const [liveDl, setLiveDl] = useState(0);
  const [liveUl, setLiveUl] = useState(0);
  const [livePing, setLivePing] = useState(0);
  const [lastResult, setLastResult] = useState<RealSpeedResult | null>(null);
  const [speedError, setSpeedError] = useState<string | null>(null);

  const [diagSteps, setDiagSteps] = useState<LiveDiagnosticStep[]>([]);
  const [runningDiag, setRunningDiag] = useState(false);
  const [diagCheckedAt, setDiagCheckedAt] = useState<string | null>(null);
  const [pendingValues, setPendingValues] = useState<Record<string, string>>({});
  const abortRef = useRef<AbortController | null>(null);

  const startRealSpeedTest = async () => {
    if (testing) return;
    setTesting(true);
    setSpeedError(null);
    setDlSeries([]);
    setUlSeries([]);
    setLiveDl(0);
    setLiveUl(0);
    setLivePing(0);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      // 1) Real HTTP RTT Ping & Jitter (5 probes)
      setPhase('ping');
      const pings: number[] = [];
      for (let i = 0; i < 5; i += 1) {
        const t0 = performance.now();
        const r = await fetch(`/api/live/speed/ping?n=${i}&t=${Date.now()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!r.ok) throw new Error(`Ping HTTP ${r.status}`);
        await r.json();
        const rtt = Math.round((performance.now() - t0) * 10) / 10;
        pings.push(rtt);
        setLivePing(Math.round((pings.reduce((a, b) => a + b, 0) / pings.length) * 10) / 10);
      }
      const avgPing = Math.round((pings.reduce((a, b) => a + b, 0) / pings.length) * 10) / 10;
      const jitter = computeJitterMs(pings);

      // 2) Real HTTP Wire Download Test (4 MB stream)
      setPhase('download');
      const dlTargetBytes = 4 * 1024 * 1024;
      const dlRes = await fetch(`/api/live/speed/download?bytes=${dlTargetBytes}&t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!dlRes.ok || !dlRes.body) throw new Error(`Download HTTP ${dlRes.status}`);

      const reader = dlRes.body.getReader();
      let dlBytes = 0;
      const dlStart = performance.now();
      const nextDlSeries: number[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        dlBytes += value.byteLength;
        const elapsedSec = Math.max(0.01, (performance.now() - dlStart) / 1000);
        const mbps = Math.round(((dlBytes * 8) / (elapsedSec * 1_000_000)) * 10) / 10;
        setLiveDl(mbps);
        nextDlSeries.push(mbps);
        setDlSeries(nextDlSeries.slice(-30));
      }
      const dlTotalSec = Math.max(0.01, (performance.now() - dlStart) / 1000);
      const finalDlMbps = Math.round(((dlBytes * 8) / (dlTotalSec * 1_000_000)) * 10) / 10;

      // 3) Real HTTP Wire Upload Test (2 MB payload sent in 4 chunks for live curve)
      setPhase('upload');
      const chunkBytes = 512 * 1024;
      const payload = new Uint8Array(chunkBytes);
      let ulBytes = 0;
      const ulStart = performance.now();
      const nextUlSeries: number[] = [];

      for (let c = 0; c < 4; c += 1) {
        const upRes = await fetch('/api/live/speed/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: payload,
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!upRes.ok) throw new Error(`Upload HTTP ${upRes.status}`);
        const upJson = (await upRes.json()) as { bytesReceived: number };
        ulBytes += upJson.bytesReceived;
        const elapsedSec = Math.max(0.01, (performance.now() - ulStart) / 1000);
        const mbps = Math.round(((ulBytes * 8) / (elapsedSec * 1_000_000)) * 10) / 10;
        setLiveUl(mbps);
        nextUlSeries.push(mbps);
        setUlSeries([...nextUlSeries]);
      }
      const ulTotalSec = Math.max(0.01, (performance.now() - ulStart) / 1000);
      const finalUlMbps = Math.round(((ulBytes * 8) / (ulTotalSec * 1_000_000)) * 10) / 10;

      const summary: RealSpeedResult = {
        downloadMbps: finalDlMbps,
        uploadMbps: finalUlMbps,
        pingMs: avgPing,
        jitterMs: jitter,
        testedAt: new Date().toLocaleTimeString(),
      };
      setLastResult(summary);
      setPhase('done');
      onNotify(`Live speed test complete: ${finalDlMbps} Mbps down / ${finalUlMbps} Mbps up (${avgPing} ms RTT).`);
    } catch (err) {
      setSpeedError(`Speed test error: ${(err as Error).message}`);
      setPhase('idle');
    } finally {
      setTesting(false);
    }
  };

  const runRealDiagnostics = async () => {
    setRunningDiag(true);
    try {
      const res = await fetch('/api/live/network/diagnostics', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LiveDiagnosticsResponse;
      setDiagSteps(data.steps);
      setDiagCheckedAt(new Date(data.checkedAt).toLocaleTimeString());
      const okCount = data.steps.filter((s) => s.status === 'ok').length;
      onNotify(`Live network diagnostics finished (${okCount}/${data.steps.length} checks healthy).`);
    } catch (err) {
      onNotify(`Diagnostics failed: ${(err as Error).message}`);
    } finally {
      setRunningDiag(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Real Wire Speed Test */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-base text-[var(--wp-ink)] flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[var(--wp-accent)]" aria-hidden="true" />
              Live Wire-Speed Test &amp; RTT Analyzer
            </h2>
            <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
              Transfers real HTTP payloads between your browser and this WinPulse server (<code className="font-mono text-[11px]">/api/live/speed/*</code>) to measure actual RTT, jitter, download, and upload throughput.
            </p>
          </div>
          <button
            type="button"
            disabled={testing}
            onClick={() => void startRealSpeedTest()}
            className="h-9 px-4 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {testing ? `Measuring (${phase})...` : 'Run Real Speed Test'}
          </button>
        </div>

        {speedError && (
          <div className="text-xs text-[var(--wp-alert)] border border-[var(--wp-alert)]/40 rounded-md px-3 py-2 bg-[var(--wp-surface-solid)]">
            {speedError}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">Download (Actual)</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {(testing ? liveDl : lastResult?.downloadMbps ?? 0).toFixed(1)}
              <span className="text-xs text-[var(--wp-ink-subtle)] ml-1">Mbps</span>
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">Upload (Actual)</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {(testing ? liveUl : lastResult?.uploadMbps ?? 0).toFixed(1)}
              <span className="text-xs text-[var(--wp-ink-subtle)] ml-1">Mbps</span>
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">HTTP RTT Ping</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {(testing ? livePing : lastResult?.pingMs ?? 0).toFixed(1)}
              <span className="text-xs text-[var(--wp-ink-subtle)] ml-1">ms</span>
            </div>
          </div>
          <div className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3">
            <div className="text-xs text-[var(--wp-ink-subtle)]">Jitter (Measured)</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
              {lastResult ? `${lastResult.jitterMs.toFixed(1)} ms` : '—'}
            </div>
          </div>
        </div>

        <div className="pt-1">
          <SparklineChart
            primary={dlSeries.length ? dlSeries : [0]}
            secondary={ulSeries.length ? ulSeries : [0]}
            height={100}
            primaryColor="var(--wp-accent)"
            secondaryColor="#16a34a"
            ariaLabel="Real measured download and upload throughput curve"
          />
          <div className="flex justify-between text-[11px] text-[var(--wp-ink-subtle)] mt-1">
            <span>Download stream (solid) · Upload chunks (dashed)</span>
            <span>{lastResult ? `Last run: ${lastResult.testedAt}` : 'Click Run Real Speed Test'}</span>
          </div>
        </div>
      </div>

      {/* Live Network Interfaces Table */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--wp-border)] flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">
            Live Host Network Adapters (<code className="font-mono text-xs font-normal text-[var(--wp-ink-muted)]">/proc/net/dev</code>)
          </h3>
          <span className="text-xs text-[var(--wp-ink-subtle)] font-mono">
            {liveInterfaces.length} interfaces
          </span>
        </div>
        <div className="overflow-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[680px]">
            <thead className="solid-surface border-b border-[var(--wp-border)] text-[var(--wp-ink-subtle)] font-medium">
              <tr>
                <th className="py-2 pl-4 pr-2">Interface</th>
                <th className="py-2 px-2">IP Addresses</th>
                <th className="py-2 px-2 text-right">Live RX / TX</th>
                <th className="py-2 px-2 text-right">Total RX / TX</th>
                <th className="py-2 pl-2 pr-4 text-right">Err / Drop</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wp-border)]">
              {liveInterfaces.map((ni) => (
                <tr key={ni.name} className="hover:bg-[var(--wp-surface-hover)]">
                  <td className="py-2.5 pl-4 pr-2 font-mono font-semibold text-[var(--wp-ink)] whitespace-nowrap">
                    {ni.name} {ni.internal && <span className="text-[10px] font-sans text-[var(--wp-ink-subtle)]">(loopback)</span>}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-[var(--wp-ink-muted)] max-w-[260px] truncate">
                    {ni.addresses.join(', ') || '—'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--wp-ink)] whitespace-nowrap">
                    {ni.rxMbps.toFixed(2)} / {ni.txMbps.toFixed(2)} Mbps
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--wp-ink-muted)] whitespace-nowrap">
                    {formatBytesCompact(ni.rxBytes)} / {formatBytesCompact(ni.txBytes)}
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className={ni.rxErrs + ni.txErrs + ni.rxDrop + ni.txDrop > 0 ? 'text-[var(--wp-warning)]' : 'text-[var(--wp-nominal)]'}>
                      {ni.rxErrs + ni.txErrs} / {ni.rxDrop + ni.txDrop}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Diagnostics + Windows Boost Scripts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)] flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-[var(--wp-accent)]" aria-hidden="true" />
                Live Server Network Diagnostics
              </h3>
              <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
                {diagCheckedAt
                  ? `Real probe completed at ${diagCheckedAt}.`
                  : 'Runs real DNS lookup, TCP 443 socket probes, and /proc/net/dev error audit.'}
              </p>
            </div>
            <button
              type="button"
              disabled={runningDiag}
              onClick={() => void runRealDiagnostics()}
              className="h-9 px-3.5 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {runningDiag ? 'Probing...' : 'Run Live Diagnostics'}
            </button>
          </div>

          {diagSteps.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--wp-border-strong)] p-5 text-center text-xs text-[var(--wp-ink-muted)]">
              Click <strong>Run Live Diagnostics</strong> to probe real DNS latency, TCP reachability, and adapter packet counters.
            </div>
          ) : (
            <div className="divide-y divide-[var(--wp-border)]">
              {diagSteps.map((step) => (
                <div key={step.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--wp-ink)] flex items-center gap-1.5">
                      {step.status === 'ok' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--wp-nominal)] shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-[var(--wp-warning)] shrink-0" aria-hidden="true" />
                      )}
                      {step.label}
                    </div>
                    <div className="font-mono text-[10.5px] text-[var(--wp-ink-subtle)] mt-0.5">{step.command}</div>
                    <div className="text-[11px] text-[var(--wp-ink-muted)] mt-0.5">{step.detail}</div>
                  </div>
                  <span className={`text-xs font-medium shrink-0 ${step.status === 'ok' ? 'text-[var(--wp-nominal)]' : 'text-[var(--wp-warning)]'}`}>
                    {step.latencyMs !== undefined ? `${step.latencyMs} ms` : step.status === 'ok' ? 'Healthy' : 'Warning'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Windows 11 Boost Scripts */}
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">
                Windows 11 Data Network Boost Profiles
              </h3>
              <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
                {isElevated ? 'Superuser profile staging unlocked.' : 'Sign in as Superuser Administrator to stage HKLM/netsh commands.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onResetBoost}
              className="h-8 px-2.5 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="divide-y divide-[var(--wp-border)]">
            {boostTweaks.map((t) => {
              const selected = pendingValues[t.id] ?? t.currentValue;
              return (
                <div key={t.id} className="py-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--wp-ink)] flex items-center gap-1.5">
                        {t.title}
                        <Shield className="w-3 h-3 text-[var(--wp-ink-subtle)]" aria-hidden="true" />
                      </div>
                      <p className="text-[11px] text-[var(--wp-ink-muted)] mt-0.5">{t.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={t.title}
                        value={selected}
                        onChange={(e) => setPendingValues((prev) => ({ ...prev, [t.id]: e.target.value }))}
                        className="h-8 px-2 text-xs rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] cursor-pointer"
                      >
                        {t.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onApplyBoost(t.id, selected)}
                        className="h-8 px-3 text-xs font-medium rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:border-[var(--wp-accent)] hover:text-[var(--wp-accent)] cursor-pointer"
                      >
                        Stage
                      </button>
                    </div>
                  </div>
                  <div className="font-mono text-[10.5px] text-[var(--wp-ink-subtle)] bg-[var(--wp-surface-alt)] border border-[var(--wp-border)] rounded px-2.5 py-1.5 overflow-x-auto whitespace-nowrap">
                    {t.powershellCommand(selected)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
