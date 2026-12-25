import { SparklineChart } from './SparklineChart';
import { formatUptime } from '../core/telemetryEngine';
import type {
  LiveCapabilities,
  LiveHostInfo,
  LiveStorageInfo,
  TelemetryFrame,
} from '../core/types';

interface TelemetryOverviewViewProps {
  history: TelemetryFrame[];
  latest: TelemetryFrame | null;
  hostInfo: LiveHostInfo | null;
  storage: LiveStorageInfo | null;
  capabilities: LiveCapabilities | null;
}

export function TelemetryOverviewView({
  history,
  latest,
  hostInfo,
  storage,
  capabilities,
}: TelemetryOverviewViewProps) {
  if (!latest) {
    return (
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-8 text-center text-sm text-[var(--wp-ink-muted)]">
        Connecting to live host telemetry stream (`/api/live/snapshot`)...
      </div>
    );
  }

  const cpuSeries = history.map((f) => f.cpuTotal);
  const memSeries = history.map((f) => (f.memTotalGb > 0 ? (f.memUsedGb / f.memTotalGb) * 100 : 0));
  const diskReadSeries = history.map((f) => f.diskReadMbs);
  const diskWriteSeries = history.map((f) => f.diskWriteMbs);
  const netRecvSeries = history.map((f) => f.netRecvMbps);
  const netSendSeries = history.map((f) => f.netSendMbps);

  return (
    <div className="flex flex-col gap-5">
      {/* Real Host System Summary Strip */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-5 py-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div>
          <div className="text-xs text-[var(--wp-ink-subtle)]">Host Uptime</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
            {formatUptime(latest.uptimeSeconds)}
          </div>
        </div>
        <div>
          <div className="text-xs text-[var(--wp-ink-subtle)]">Live Threads</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
            {latest.totalThreads.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-[var(--wp-ink-subtle)]">Open FDs / Handles</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
            {latest.totalHandles.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-[var(--wp-ink-subtle)]">CPU Thermal</div>
          <div className="font-mono text-lg font-semibold tabular-nums text-[var(--wp-ink)] mt-0.5">
            {capabilities?.thermalAvailable ? `${latest.cpuTempC}°C` : 'N/A'}
          </div>
        </div>
        <div>
          <div className="text-xs text-[var(--wp-ink-subtle)]">Load Avg (1 / 5 / 15m)</div>
          <div className="font-mono text-sm font-semibold tabular-nums text-[var(--wp-ink)] mt-1.5">
            {hostInfo ? hostInfo.loadAvg.map((v) => v.toFixed(2)).join(' · ') : '—'}
          </div>
        </div>
        <div>
          <div className="text-xs text-[var(--wp-ink-subtle)]">Host Runtime</div>
          <div className="text-sm font-semibold text-[var(--wp-ink)] mt-1 truncate" title={hostInfo?.kernelVersion}>
            {hostInfo ? `${hostInfo.platform} ${hostInfo.arch}` : '—'}
          </div>
        </div>
      </div>

      {/* Live Ring-Buffer Chart Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">CPU Utilization (Live)</h3>
              <p className="text-xs text-[var(--wp-ink-subtle)] truncate">
                {hostInfo ? `${hostInfo.cpuCount} Cores · ${hostInfo.cpuVendor} · ${hostInfo.cpuMhz} MHz` : 'os.cpus() delta'}
              </p>
            </div>
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] shrink-0">
              {latest.cpuTotal.toFixed(1)}%
            </span>
          </div>
          <SparklineChart primary={cpuSeries} max={100} ariaLabel="Live CPU utilization over time" />
          <div className="text-xs text-[var(--wp-ink-muted)] flex justify-between font-mono tabular-nums">
            <span>Samples: {history.length}</span>
            <span>{hostInfo?.cacheKb ? `Cache ${hostInfo.cacheKb} KB` : 'Real tick delta'}</span>
          </div>
        </div>

        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">Memory Composition (Live)</h3>
              <p className="text-xs text-[var(--wp-ink-subtle)]">
                /proc/meminfo · {latest.memTotalGb.toFixed(2)} GB total
              </p>
            </div>
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] shrink-0">
              {latest.memUsedGb.toFixed(2)} <span className="text-xs text-[var(--wp-ink-subtle)]">GB</span>
            </span>
          </div>
          <SparklineChart primary={memSeries} max={100} primaryColor="#0284c7" ariaLabel="Live memory utilization over time" />
          <div className="text-xs text-[var(--wp-ink-muted)] grid grid-cols-3 gap-2 font-mono tabular-nums">
            <span>Act {latest.memCommittedGb.toFixed(2)}G</span>
            <span>Cache {latest.memCachedGb.toFixed(2)}G</span>
            <span className="text-right">Free {latest.memAvailableGb.toFixed(2)}G</span>
          </div>
        </div>

        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">Storage &amp; Disk I/O (Live)</h3>
              <p className="text-xs text-[var(--wp-ink-subtle)]">
                {storage ? `Root (/) · ${storage.usedGb.toFixed(1)} / ${storage.totalGb.toFixed(1)} GB` : 'fs.statfsSync("/")'}
              </p>
            </div>
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] shrink-0">
              {storage ? `${storage.usedPercent.toFixed(1)}%` : '—'}
            </span>
          </div>
          <SparklineChart
            primary={diskReadSeries}
            secondary={diskWriteSeries}
            primaryColor="#15803d"
            secondaryColor="#d97706"
            ariaLabel="Live disk read and write throughput over time"
          />
          <div className="text-xs text-[var(--wp-ink-muted)] flex justify-between font-mono tabular-nums">
            <span>Read {latest.diskReadMbs.toFixed(2)} MB/s</span>
            <span>Write {latest.diskWriteMbs.toFixed(2)} MB/s</span>
          </div>
        </div>

        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">Network Throughput (Live)</h3>
              <p className="text-xs text-[var(--wp-ink-subtle)]">/proc/net/dev · Non-loopback NICs</p>
            </div>
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)] shrink-0">
              {(latest.netRecvMbps + latest.netSendMbps).toFixed(2)} <span className="text-xs text-[var(--wp-ink-subtle)]">Mbps</span>
            </span>
          </div>
          <SparklineChart
            primary={netRecvSeries}
            secondary={netSendSeries}
            primaryColor="#0369a1"
            secondaryColor="#6d28d9"
            ariaLabel="Live network send and receive throughput over time"
          />
          <div className="text-xs text-[var(--wp-ink-muted)] flex justify-between font-mono tabular-nums">
            <span>Recv {latest.netRecvMbps.toFixed(2)} Mbps</span>
            <span>Send {latest.netSendMbps.toFixed(2)} Mbps</span>
          </div>
        </div>

        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">GPU &amp; Dedicated VRAM</h3>
              <p className="text-xs text-[var(--wp-ink-subtle)]">DirectX / NVML Hardware Probe</p>
            </div>
            <span className="font-mono text-lg font-semibold text-[var(--wp-ink-subtle)]">
              Not Exposed
            </span>
          </div>
          <div className="flex-1 min-h-[76px] rounded-md border border-dashed border-[var(--wp-border-strong)] flex items-center justify-center p-3 text-center text-xs text-[var(--wp-ink-muted)]">
            No discrete GPU counter exposed by this Linux server host. Export the WinUI 3 / WPF .sln agent for real local DXGI GPU/VRAM telemetry on Windows 11.
          </div>
        </div>

        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">NPU Compute Engine</h3>
              <p className="text-xs text-[var(--wp-ink-subtle)]">DirectML / Windows 11 24H2+ Probe</p>
            </div>
            <span className="font-mono text-lg font-semibold text-[var(--wp-ink-subtle)]">
              Not Exposed
            </span>
          </div>
          <div className="flex-1 min-h-[76px] rounded-md border border-dashed border-[var(--wp-border-strong)] flex items-center justify-center p-3 text-center text-xs text-[var(--wp-ink-muted)]">
            No NPU accelerator exposed by this host container. Real NPU counters activate automatically on supported Windows 11 hardware via the native app.
          </div>
        </div>
      </div>

      {/* Real Per-Core CPU Topology */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[var(--wp-ink)]">
              Live Per-Core CPU Utilization ({latest.cpuCores.length} Logical Cores)
            </h3>
            <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
              Measured directly from host OS CPU tick deltas ({hostInfo?.hostname || 'localhost'} · {hostInfo?.kernelVersion || ''}).
            </p>
          </div>
          {hostInfo && (
            <span className="font-mono text-xs text-[var(--wp-ink-subtle)]">
              Node {hostInfo.nodeVersion}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {latest.cpuCores.map((core) => (
            <div
              key={core.id}
              className="bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded-md p-3"
            >
              <div className="flex justify-between items-baseline text-xs">
                <span className="font-medium text-[var(--wp-ink)]">{core.label}</span>
                <span className="font-mono tabular-nums text-[var(--wp-ink)] font-semibold">
                  {core.utilization.toFixed(1)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--wp-surface-hover)] mt-2 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--wp-accent)] transition-all duration-200"
                  style={{ width: `${Math.min(100, core.utilization)}%` }}
                />
              </div>
              <div className="font-mono text-[11px] tabular-nums text-[var(--wp-ink-subtle)] mt-1.5">
                {core.freqGhz > 0 ? `${core.freqGhz.toFixed(2)} GHz` : '—'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
