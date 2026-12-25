import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, RefreshCw, Search } from 'lucide-react';
import { DRIVER_SCAN_POWERSHELL } from '../core/diagnosticsEngine';
import { APP_WATERMARK, type LiveDeviceComponent, type LiveDevicesResponse } from '../core/types';

interface DriversViewProps {
  onNotify: (msg: string) => void;
}

const STATUS_FILTERS: Array<'All' | LiveDeviceComponent['status']> = [
  'All',
  'Active',
  'Warning',
  'Not Exposed',
];

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DriversView({ onNotify }: DriversViewProps) {
  const [components, setComponents] = useState<LiveDeviceComponent[]>([]);
  const [hostMeta, setHostMeta] = useState<{ hostname: string; hostKernel: string; scannedAt: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | LiveDeviceComponent['status']>('All');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedPs, setCopiedPs] = useState(false);

  const runLiveScan = useCallback(async (announce = false) => {
    setScanning(true);
    setError(null);
    try {
      const res = await fetch('/api/live/devices', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LiveDevicesResponse;
      setComponents(data.components);
      setHostMeta({
        hostname: data.hostname,
        hostKernel: data.hostKernel,
        scannedAt: data.scannedAt,
      });
      if (announce) {
        onNotify(`Live scan complete: ${data.components.length} real host components detected on ${data.hostname}.`);
      }
    } catch (err) {
      setError(`Failed to query /api/live/devices: ${(err as Error).message}`);
    } finally {
      setScanning(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void runLiveScan(false);
  }, [runLiveScan]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return components.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.deviceName.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.provider.toLowerCase().includes(q) ||
        c.source.toLowerCase().includes(q) ||
        c.detail.toLowerCase().includes(q)
      );
    });
  }, [components, search, statusFilter]);

  const counts = useMemo(() => ({
    total: components.length,
    active: components.filter((d) => d.status === 'Active').length,
    warnings: components.filter((d) => d.status === 'Warning').length,
    notExposed: components.filter((d) => d.status === 'Not Exposed').length,
  }), [components]);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(DRIVER_SCAN_POWERSHELL);
      setCopiedPs(true);
      onNotify('Copied native Windows 11 PowerShell driver scan script.');
      setTimeout(() => setCopiedPs(false), 1600);
    } catch {
      onNotify('Clipboard unavailable in this context.');
    }
  };

  const handleExportCsv = () => {
    const header = 'DeviceName,Category,Provider,Version,Status,Source,Detail,Watermark';
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = visible.map((c) =>
      [c.deviceName, c.category, c.provider, c.version, c.status, c.source, c.detail, APP_WATERMARK].map(esc).join(',')
    );
    downloadFile(
      [header, ...rows].join('\n'),
      `winpulse-live-devices-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    onNotify(`Exported ${visible.length} live device records to CSV.`);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Detected Components</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink)]">
            {counts.total}
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5 truncate">
            {hostMeta ? `Scanned ${new Date(hostMeta.scannedAt).toLocaleTimeString()}` : 'Scanning host...'}
          </div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Active Live Hardware</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--wp-nominal)]">
            {counts.active}
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5 truncate">
            {hostMeta ? hostMeta.hostKernel : 'OS probed'}
          </div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Warnings</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--wp-warning)]">
            {counts.warnings}
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5">Storage / alert threshold</div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Not Exposed by Host</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--wp-ink-subtle)]">
            {counts.notExposed}
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5">Headless server sensors</div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--wp-alert)]/40 bg-[var(--wp-surface-solid)] px-4 py-2.5 text-xs text-[var(--wp-alert)]">
          {error}
        </div>
      )}

      {/* Controls */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-sm min-w-[180px]">
            <Search className="w-4 h-4 text-[var(--wp-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search live device components"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search device, kernel, source, or IP..."
              className="w-full h-9 pl-9 pr-3 text-sm rounded-md bg-[var(--wp-surface-solid)] border border-[var(--wp-border-strong)] text-[var(--wp-ink)] placeholder:text-[var(--wp-ink-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--wp-accent)]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-md bg-[var(--wp-surface-hover)] max-w-full overflow-x-auto" role="group" aria-label="Filter devices by status">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                    : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={() => void runLiveScan(true)}
            className="h-9 px-4 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            {scanning ? 'Scanning Live...' : 'Auto Scan Live Host'}
          </button>
        </div>
      </div>

      {/* Live Host Components Table */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] overflow-hidden">
        <div className="overflow-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[700px]">
            <thead className="solid-surface border-b border-[var(--wp-border)] text-[var(--wp-ink-subtle)] font-medium">
              <tr>
                <th className="py-2.5 pl-4 pr-2">Live Host Component</th>
                <th className="py-2.5 px-2">Provider</th>
                <th className="py-2.5 px-2">Reading / Version</th>
                <th className="py-2.5 px-2">Telemetry Source</th>
                <th className="py-2.5 pl-2 pr-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wp-border)]">
              {visible.map((d) => {
                const statusColor =
                  d.status === 'Active'
                    ? 'text-[var(--wp-nominal)]'
                    : d.status === 'Warning'
                    ? 'text-[var(--wp-warning)]'
                    : 'text-[var(--wp-ink-subtle)]';

                return (
                  <tr key={d.id} className="hover:bg-[var(--wp-surface-hover)] transition-colors">
                    <td className="py-2.5 pl-4 pr-2 max-w-[300px]">
                      <div className="font-medium text-[var(--wp-ink)] truncate">{d.deviceName}</div>
                      <div className="text-[10.5px] text-[var(--wp-ink-subtle)] truncate mt-0.5">
                        {d.category} · {d.detail}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-[var(--wp-ink-muted)] whitespace-nowrap">{d.provider}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px] tabular-nums text-[var(--wp-ink)] whitespace-nowrap">
                      {d.version}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-[var(--wp-ink-muted)] whitespace-nowrap">
                      {d.source}
                    </td>
                    <td className={`py-2.5 pl-2 pr-4 text-right whitespace-nowrap font-medium ${statusColor}`}>
                      {d.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Real Windows 11 PowerShell Scan Script for local PC */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div>
            <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">
              Scan Your Local Windows 11 Drivers (PowerShell)
            </h3>
            <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
              Table above shows live devices from the running server host ({hostMeta?.hostname || 'localhost'}). Run this script locally on your Windows 11 PC to inventory all signed PnP drivers.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyScript}
            className="h-8 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedPs ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            {copiedPs ? 'Copied' : 'Copy Script'}
          </button>
        </div>
        <pre className="p-3 rounded-md bg-[var(--wp-surface-alt)] border border-[var(--wp-border)] font-mono text-[11px] overflow-x-auto text-[var(--wp-ink)] whitespace-pre">
          <code>{DRIVER_SCAN_POWERSHELL}</code>
        </pre>
      </div>
    </div>
  );
}
