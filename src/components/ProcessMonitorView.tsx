import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  FolderOpen,
  GitBranch,
  Leaf,
  List,
  Lock,
  MoreHorizontal,
  Pause,
  Play,
  Power,
  Search,
  Shield,
  ShieldAlert,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import type {
  PollingIntervalMs,
  PriorityClass,
  ProcessCategory,
  ProcessEntry,
  ProcessSortKey,
  SortDirection,
  TelemetryFrame,
} from '../core/types';
import {
  buildProcessTreeRows,
  filterAndSortProcesses,
  formatProcessesToCsv,
  formatProcessesToJson,
} from '../core/telemetryEngine';
import { isTamperProtectedSecurityProcess } from '../core/diagnosticsEngine';

interface ProcessMonitorViewProps {
  processes: ProcessEntry[];
  latestFrame: TelemetryFrame | null;
  intervalMs: PollingIntervalMs;
  onChangeInterval: (ms: PollingIntervalMs) => void;
  onEndProcess: (pid: number, includeTree: boolean) => void;
  onToggleSuspend: (pid: number) => void;
  onToggleEcoQoS: (pid: number) => void;
  onSetPriority: (pid: number, priority: PriorityClass) => void;
  onNotify: (message: string) => void;
  isElevated: boolean;
  isSuperuser: boolean;
  forceKillEnabled: boolean;
  onToggleForceKill: () => void;
  onRequestSuperuser: () => void;
  onAttemptSecurityToggle: (proc: ProcessEntry) => void;
  liveSourceLabel?: string;
  cpuCoreCount?: number;
  thermalAvailable?: boolean;
}

const PRIORITY_OPTIONS: PriorityClass[] = [
  'Realtime',
  'High',
  'Above Normal',
  'Normal',
  'Below Normal',
  'Low',
];

const INTERVAL_OPTIONS: Array<{ label: string; value: PollingIntervalMs }> = [
  { label: '500ms', value: 500 },
  { label: '1s', value: 1000 },
  { label: '2s', value: 2000 },
  { label: '5s', value: 5000 },
  { label: 'Pause', value: 0 },
];

const CATEGORY_OPTIONS: Array<'All' | ProcessCategory> = [
  'All',
  'Apps',
  'Background',
  'Windows',
];

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function getProcessInitial(name: string): string {
  const clean = name.replace(/\.exe$/i, '');
  return clean.slice(0, 2).toUpperCase();
}

export function ProcessMonitorView({
  processes,
  latestFrame,
  intervalMs,
  onChangeInterval,
  onEndProcess,
  onToggleSuspend,
  onToggleEcoQoS,
  onSetPriority,
  onNotify,
  isElevated,
  isSuperuser,
  forceKillEnabled,
  onToggleForceKill,
  onRequestSuperuser,
  onAttemptSecurityToggle,
  liveSourceLabel,
  cpuCoreCount,
  thermalAvailable,
}: ProcessMonitorViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | ProcessCategory>('All');
  const [viewMode, setViewMode] = useState<'flat' | 'tree'>('flat');
  const [sortKey, setSortKey] = useState<ProcessSortKey>('cpuPercent');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [collapsedPids, setCollapsedPids] = useState<Set<number>>(new Set());
  const [selectedPid, setSelectedPid] = useState<number | null>(null);
  const [menuPid, setMenuPid] = useState<number | null>(null);
  const [confirmEnd, setConfirmEnd] = useState<{ proc: ProcessEntry; tree: boolean } | null>(null);

  const visibleRows = useMemo(() => {
    const filtered = filterAndSortProcesses(processes, search, category, sortKey, sortDir);
    if (viewMode === 'tree') {
      return buildProcessTreeRows(filtered, collapsedPids);
    }
    return filtered.map((p) => ({
      ...p,
      depth: 0,
      hasChildren: false,
      isExpanded: true,
    }));
  }, [processes, search, category, sortKey, sortDir, viewMode, collapsedPids]);

  const selectedProcess = useMemo(
    () => processes.find((p) => p.pid === selectedPid) ?? null,
    [processes, selectedPid]
  );

  const handleSort = (key: ProcessSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'status' ? 'asc' : 'desc');
    }
  };

  const toggleExpand = (pid: number) => {
    setCollapsedPids((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const handleCopyCommand = async (proc: ProcessEntry) => {
    try {
      await navigator.clipboard.writeText(proc.commandLine);
      onNotify(`Copied command line for PID ${proc.pid}`);
    } catch {
      onNotify(`Command line: ${proc.commandLine}`);
    }
    setMenuPid(null);
  };

  const handleOpenLocation = (proc: ProcessEntry) => {
    const folder = proc.exePath.includes('\\')
      ? proc.exePath.slice(0, proc.exePath.lastIndexOf('\\'))
      : proc.exePath;
    onNotify(`Native action target: explorer.exe /select,"${folder}"`);
    setMenuPid(null);
  };

  const handleExportCsv = () => {
    const csv = formatProcessesToCsv(visibleRows);
    triggerDownload(csv, `winpulse-processes-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
    onNotify(`Exported ${visibleRows.length} processes to CSV`);
  };

  const handleExportJson = () => {
    const json = formatProcessesToJson(visibleRows);
    triggerDownload(json, `winpulse-processes-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    onNotify(`Exported ${visibleRows.length} processes to JSON`);
  };

  const renderSortIcon = (key: ProcessSortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-1 opacity-80" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1 opacity-80" aria-hidden="true" />
    );
  };

  const totalCpu = latestFrame?.cpuTotal ?? 0;
  const memPct =
    latestFrame && latestFrame.memTotalGb > 0
      ? Math.round((latestFrame.memUsedGb / latestFrame.memTotalGb) * 100)
      : 0;
  const diskTotal = latestFrame ? (latestFrame.diskReadMbs + latestFrame.diskWriteMbs).toFixed(2) : '0.00';
  const netTotal = latestFrame ? (latestFrame.netSendMbps + latestFrame.netRecvMbps).toFixed(2) : '0.00';

  return (
    <div className="flex flex-col gap-5 h-full min-h-0">
      {/* Top Live KPI summary strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Live Processes</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--wp-ink)]">
            {processes.length}
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5 truncate">
            {latestFrame ? `${latestFrame.totalThreads} threads` : 'Connecting...'}
          </div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">CPU</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--wp-ink)]">
            {totalCpu.toFixed(1)}%
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5 font-mono tabular-nums">
            {thermalAvailable && latestFrame?.cpuTempC
              ? `${latestFrame.cpuTempC}°C · `
              : ''}
            {cpuCoreCount ?? latestFrame?.cpuCores.length ?? 0} cores
          </div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Memory</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--wp-ink)]">
            {memPct}%
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5 font-mono tabular-nums">
            {latestFrame?.memUsedGb.toFixed(2) ?? '0.00'} / {latestFrame?.memTotalGb.toFixed(1) ?? '0.0'} GB
          </div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Disk I/O</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--wp-ink)]">
            {diskTotal}
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5">MB/s combined</div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Network I/O</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--wp-ink)]">
            {netTotal}
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5">Mbps combined</div>
        </div>
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3">
          <div className="text-xs text-[var(--wp-ink-subtle)]">Storage (/)</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--wp-ink)]">
            {(latestFrame?.diskActivePercent ?? 0).toFixed(1)}%
          </div>
          <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5 font-mono tabular-nums">
            {latestFrame ? `${latestFrame.totalHandles} open FDs` : '—'}
          </div>
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 max-w-full overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0 w-full sm:w-auto">
          <div className="relative flex-1 max-w-sm min-w-[180px] w-full">
            <Search
              className="w-4 h-4 text-[var(--wp-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search processes by name, PID, or path"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, PID, or path..."
              className="w-full h-9 pl-9 pr-3 text-sm rounded-md bg-[var(--wp-surface-solid)] border border-[var(--wp-border-strong)] text-[var(--wp-ink)] placeholder:text-[var(--wp-ink-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--wp-accent)]"
            />
          </div>

          <div
            className="flex items-center gap-1 p-1 rounded-md bg-[var(--wp-surface-hover)] max-w-full overflow-x-auto"
            role="group"
            aria-label="Filter processes by category"
          >
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === cat
                    ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                    : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
                }`}
              >
                {cat === 'Background' ? 'Background Processes' : cat === 'Windows' ? 'Windows Processes' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {/* View mode switch */}
          <div className="flex items-center gap-1 p-1 rounded-md bg-[var(--wp-surface-hover)] shrink-0" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              aria-label="Flat process list"
              className={`px-2.5 py-1 text-xs font-medium rounded inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'flat'
                  ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                  : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              aria-label="Parent-child tree view"
              className={`px-2.5 py-1 text-xs font-medium rounded inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                  : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              Tree
            </button>
          </div>

          {/* Interval selector */}
          <label className="sr-only" htmlFor="poll-interval">Refresh interval</label>
          <select
            id="poll-interval"
            aria-label="Refresh interval"
            value={intervalMs}
            onChange={(e) => onChangeInterval(Number(e.target.value) as PollingIntervalMs)}
            className="h-9 px-2.5 text-xs font-medium rounded-md bg-[var(--wp-surface-solid)] border border-[var(--wp-border-strong)] text-[var(--wp-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--wp-accent)] cursor-pointer shrink-0"
          >
            {INTERVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Refresh: {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="h-9 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            JSON
          </button>

          <button
            type="button"
            aria-pressed={isSuperuser && forceKillEnabled}
            onClick={() => {
              if (!isSuperuser) {
                onRequestSuperuser();
              } else {
                onToggleForceKill();
              }
            }}
            className={`h-9 px-3 text-xs font-medium rounded-md border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              isSuperuser && forceKillEnabled
                ? 'border-[var(--wp-alert)] bg-[var(--wp-alert)] text-white hover:opacity-90'
                : 'border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)]'
            }`}
            title={
              isSuperuser
                ? 'Toggle Force Terminate for non-security protected processes'
                : 'Sign in as Superuser Administrator to enable Force Kill Mode'
            }
          >
            {isSuperuser ? (
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isSuperuser
              ? forceKillEnabled
                ? 'Task Kill: Enabled'
                : 'Task Kill: Disabled'
              : 'Unlock Task Kill'}
          </button>
        </div>
      </div>

      {/* Main Table + Inspector Split */}
      <div className="flex flex-col xl:flex-row gap-4 flex-1 min-h-0">
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] flex-1 min-w-0 overflow-hidden flex flex-col">
          <div className="overflow-auto flex-1">
            <table className="w-full text-left border-collapse text-xs min-w-[900px]">
              <thead className="sticky top-0 z-10 solid-surface border-b border-[var(--wp-border)] text-[var(--wp-ink-subtle)] font-medium">
                <tr>
                  <th className="py-2.5 pl-4 pr-2">
                    <button type="button" onClick={() => handleSort('name')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      Process Name{renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => handleSort('pid')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      PID{renderSortIcon('pid')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2">
                    <button type="button" onClick={() => handleSort('status')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      Status{renderSortIcon('status')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => handleSort('cpuPercent')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      CPU %{renderSortIcon('cpuPercent')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => handleSort('workingSetMb')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      Memory (WS / Priv){renderSortIcon('workingSetMb')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => handleSort('diskTotal')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      Disk (R/W){renderSortIcon('diskTotal')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => handleSort('netTotal')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      Net (S/R){renderSortIcon('netTotal')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => handleSort('gpuPercent')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      GPU / VRAM{renderSortIcon('gpuPercent')}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <button type="button" onClick={() => handleSort('powerMw')} className="hover:text-[var(--wp-ink)] whitespace-nowrap cursor-pointer">
                      Power{renderSortIcon('powerMw')}
                    </button>
                  </th>
                  <th className="py-2.5 pl-2 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wp-border)]">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-[var(--wp-ink-muted)]">
                      No processes match your current search or category filter.
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setCategory('All');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((proc, rowIndex) => {
                    const isSelected = selectedPid === proc.pid;
                    const menuOpen = menuPid === proc.pid;
                    const openUpward = rowIndex >= Math.max(3, visibleRows.length - 4);
                    const statusColor =
                      proc.status === 'Running'
                        ? 'text-[var(--wp-nominal)]'
                        : proc.status === 'Suspended'
                        ? 'text-[var(--wp-warning)]'
                        : 'text-[var(--wp-alert)]';

                    return (
                      <tr
                        key={proc.pid}
                        onClick={() => setSelectedPid(proc.pid)}
                        className={`transition-colors cursor-pointer relative ${
                          isSelected
                            ? 'bg-[var(--wp-surface-active)]'
                            : 'hover:bg-[var(--wp-surface-hover)]'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 max-w-[250px]" title={`${proc.exePath}\n${proc.commandLine}`}>
                          <div
                            className="flex items-center gap-2"
                            style={{ paddingLeft: viewMode === 'tree' ? proc.depth * 16 : 0 }}
                          >
                            {viewMode === 'tree' && proc.hasChildren ? (
                              <button
                                type="button"
                                aria-label={proc.isExpanded ? `Collapse ${proc.name}` : `Expand ${proc.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpand(proc.pid);
                                }}
                                className="p-0.5 text-[var(--wp-ink-subtle)] hover:text-[var(--wp-ink)] cursor-pointer"
                              >
                                {proc.isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            ) : viewMode === 'tree' ? (
                              <span className="w-4 inline-block shrink-0" />
                            ) : null}
                            <div
                              className="w-7 h-7 rounded-md shrink-0 flex items-center justify-center font-mono text-[10px] font-semibold bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] text-[var(--wp-accent)]"
                              aria-hidden="true"
                            >
                              {getProcessInitial(proc.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium text-[var(--wp-ink)] truncate flex items-center gap-1.5">
                                <span className="truncate">{proc.name}</span>
                                {isTamperProtectedSecurityProcess(proc.name) && (
                                  <span
                                    title="OS Tamper-Protected Windows Security (PPL)"
                                    className="text-[var(--wp-accent)] shrink-0 inline-flex items-center"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--wp-ink-subtle)] truncate">
                                {proc.description}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--wp-ink-muted)]">
                          {proc.pid}
                        </td>
                        <td className={`py-2.5 px-2 whitespace-nowrap font-medium ${statusColor}`}>
                          {proc.status}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--wp-ink)] font-medium">
                          {proc.cpuPercent.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="text-[var(--wp-ink)]">{proc.workingSetMb.toFixed(0)}</span>
                          <span className="text-[var(--wp-ink-subtle)]"> / {proc.privateBytesMb.toFixed(0)} MB</span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--wp-ink-muted)] whitespace-nowrap">
                          {proc.diskReadMbs.toFixed(1)} / {proc.diskWriteMbs.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--wp-ink-muted)] whitespace-nowrap">
                          {proc.netSendMbps.toFixed(1)} / {proc.netRecvMbps.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap text-[var(--wp-ink-muted)]">
                          {proc.gpuPercent > 0 || proc.vramMb > 0 ? (
                            <>
                              <span className="text-[var(--wp-ink)]">{proc.gpuPercent.toFixed(1)}%</span>
                              <span> · {proc.vramMb} MB</span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="text-[var(--wp-ink-muted)]">
                            {proc.powerMw > 0 ? `${proc.powerMw} mW` : '—'}
                          </span>
                          {proc.ecoQoS && (
                            <span className="ml-1.5 text-[var(--wp-warning)] font-sans font-medium" title="Efficiency Mode (EcoQoS) enabled">
                              · Eco
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pl-2 pr-5 text-right relative">
                          <button
                            type="button"
                            aria-label={`Actions for ${proc.name} (${proc.pid})`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuPid(menuOpen ? null : proc.pid);
                            }}
                            className="p-1.5 rounded hover:bg-[var(--wp-surface-solid)] text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)] cursor-pointer"
                          >
                            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {menuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute right-5 ${openUpward ? 'bottom-10' : 'top-10'} z-30 w-56 solid-surface rounded-lg border border-[var(--wp-border-strong)] shadow-xl py-1 text-left text-xs`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onToggleSuspend(proc.pid);
                                  setMenuPid(null);
                                }}
                                className="w-full px-3 py-2 hover:bg-[var(--wp-surface-hover)] flex items-center gap-2 text-[var(--wp-ink)] cursor-pointer"
                              >
                                {proc.status === 'Suspended' ? (
                                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                {proc.status === 'Suspended' ? 'Resume Process' : 'Suspend Process'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onToggleEcoQoS(proc.pid);
                                  setMenuPid(null);
                                }}
                                className="w-full px-3 py-2 hover:bg-[var(--wp-surface-hover)] flex items-center gap-2 text-[var(--wp-ink)] cursor-pointer"
                              >
                                <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
                                {proc.ecoQoS ? 'Disable EcoQoS' : 'Enable EcoQoS'}
                              </button>
                              <div className="px-3 py-1.5 border-t border-[var(--wp-border)] mt-1">
                                <label className="block text-[11px] text-[var(--wp-ink-subtle)] mb-1">
                                  Priority Class
                                </label>
                                <select
                                  aria-label={`Set priority for ${proc.name}`}
                                  value={proc.priority}
                                  onChange={(e) => {
                                    onSetPriority(proc.pid, e.target.value as PriorityClass);
                                    setMenuPid(null);
                                  }}
                                  className="w-full h-7 px-2 rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] text-xs cursor-pointer"
                                >
                                  {PRIORITY_OPTIONS.map((p) => (
                                    <option key={p} value={p}>{p}</option>
                                  ))}
                                </select>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleOpenLocation(proc)}
                                className="w-full px-3 py-2 hover:bg-[var(--wp-surface-hover)] flex items-center gap-2 text-[var(--wp-ink)] border-t border-[var(--wp-border)] mt-1 cursor-pointer"
                              >
                                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                                Open File Location
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyCommand(proc)}
                                className="w-full px-3 py-2 hover:bg-[var(--wp-surface-hover)] flex items-center gap-2 text-[var(--wp-ink)] cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                Copy Command Line
                              </button>
                              {isTamperProtectedSecurityProcess(proc.name) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAttemptSecurityToggle(proc);
                                    setMenuPid(null);
                                  }}
                                  className="w-full px-3 py-2 hover:bg-[var(--wp-surface-hover)] flex items-center gap-2 text-[var(--wp-warning)] border-t border-[var(--wp-border)] mt-1 cursor-pointer"
                                >
                                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  Windows Security (Protected)
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmEnd({ proc, tree: false });
                                  setMenuPid(null);
                                }}
                                className="w-full px-3 py-2 hover:bg-[var(--wp-surface-hover)] flex items-center gap-2 text-[var(--wp-alert)] border-t border-[var(--wp-border)] mt-1 cursor-pointer"
                              >
                                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                                End Process
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmEnd({ proc, tree: true });
                                  setMenuPid(null);
                                }}
                                className="w-full px-3 py-2 hover:bg-[var(--wp-surface-hover)] flex items-center gap-2 text-[var(--wp-alert)] cursor-pointer"
                              >
                                <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                                End Process Tree
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 border-t border-[var(--wp-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--wp-ink-subtle)]">
            <span>
              Showing <strong className="font-mono text-[var(--wp-ink)]">{visibleRows.length}</strong> of {processes.length} processes
              {' · '}
              {intervalMs === 0 ? 'Paused' : `Real-time poll every ${intervalMs}ms`}
            </span>
            <span>{liveSourceLabel || 'Live host OS stream (/proc)'}</span>
          </div>
        </div>

        {/* Process Details Inspector Panel */}
        {selectedProcess && (
          <aside className="mica-surface rounded-lg border border-[var(--wp-border)] w-full xl:w-80 shrink-0 p-3.5 flex flex-col gap-3 overflow-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)] truncate">
                  {selectedProcess.name}
                </h3>
                <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
                  PID {selectedProcess.pid} · PPID {selectedProcess.ppid}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close process inspector"
                onClick={() => setSelectedPid(null)}
                className="p-1 rounded hover:bg-[var(--wp-surface-hover)] text-[var(--wp-ink-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2 text-xs border-t border-[var(--wp-border)] pt-2.5">
              <div>
                <div className="text-[var(--wp-ink-subtle)] mb-0.5">Executable Path</div>
                <div className="font-mono text-[10.5px] break-all text-[var(--wp-ink)] bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded px-2 py-1.5">
                  {selectedProcess.exePath}
                </div>
              </div>
              <div>
                <div className="text-[var(--wp-ink-subtle)] mb-0.5 flex items-center gap-1">
                  <Terminal className="w-3 h-3" aria-hidden="true" />
                  Command Line
                </div>
                <div className="font-mono text-[10.5px] break-all text-[var(--wp-ink)] bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] rounded px-2 py-1.5">
                  {selectedProcess.commandLine}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-0.5">
                <div>
                  <div className="text-[var(--wp-ink-subtle)]">User</div>
                  <div className="font-mono text-[var(--wp-ink)] truncate">{selectedProcess.user}</div>
                </div>
                <div>
                  <div className="text-[var(--wp-ink-subtle)]">Priority</div>
                  <div className="text-[var(--wp-ink)]">{selectedProcess.priority}</div>
                </div>
                <div>
                  <div className="text-[var(--wp-ink-subtle)]">Threads / Handles</div>
                  <div className="font-mono tabular-nums text-[var(--wp-ink)]">
                    {selectedProcess.threads} / {selectedProcess.handles}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--wp-ink-subtle)]">Elevation</div>
                  <div className="text-[var(--wp-ink)] flex items-center gap-1">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    {selectedProcess.elevated ? 'Admin' : 'Standard'}
                  </div>
                </div>
              </div>
            </div>

            {isTamperProtectedSecurityProcess(selectedProcess.name) ? (
              <div className="text-xs text-[var(--wp-warning)] border border-[var(--wp-border-strong)] rounded-md p-2.5 bg-[var(--wp-surface-solid)] space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  OS Tamper-Protected (PPL)
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--wp-ink-muted)]">
                  Microsoft Windows Security cannot be killed or disabled programmatically due to Windows Tamper Protection. Manage it directly in Windows Security Settings.
                </p>
                <button
                  type="button"
                  onClick={() => onAttemptSecurityToggle(selectedProcess)}
                  className="w-full h-8 px-2.5 text-[11px] font-medium rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-alt)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
                >
                  Check / Log Safeguard
                </button>
              </div>
            ) : selectedProcess.protected && !isElevated ? (
              <div className="text-xs text-[var(--wp-warning)] border border-[var(--wp-border-strong)] rounded-md p-2.5 bg-[var(--wp-surface-solid)]">
                Protected OS process. Terminating or changing EcoQoS requires Administrator / Superuser elevation and handles AccessDenied gracefully.
              </div>
            ) : selectedProcess.protected && isElevated && !forceKillEnabled ? (
              <div className="text-xs text-[var(--wp-ink-muted)] border border-[var(--wp-border-strong)] rounded-md p-2.5 bg-[var(--wp-surface-solid)]">
                Superuser active. Enable <strong className="text-[var(--wp-ink)]">Task Kill: Enabled</strong> in the toolbar to allow terminating non-security protected processes.
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 mt-auto pt-3 border-t border-[var(--wp-border)]">
              <button
                type="button"
                onClick={() => onToggleEcoQoS(selectedProcess.pid)}
                className="flex-1 h-9 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                {selectedProcess.ecoQoS ? 'EcoQoS Off' : 'EcoQoS On'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmEnd({ proc: selectedProcess, tree: false })}
                className="flex-1 h-9 px-3 text-xs font-medium rounded-md bg-[var(--wp-alert)] text-white hover:opacity-90 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                End Task
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Confirmation dialog for risky End Process / End Tree actions */}
      {confirmEnd && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-end-title"
        >
          <div className="solid-surface rounded-xl border border-[var(--wp-border-strong)] shadow-2xl max-w-md w-full p-5">
            <h3 id="confirm-end-title" className="font-display font-semibold text-base text-[var(--wp-ink)]">
              {confirmEnd.tree ? 'End Process Tree?' : 'End Process?'}
            </h3>
            <p className="text-sm text-[var(--wp-ink-muted)] mt-2">
              {isTamperProtectedSecurityProcess(confirmEnd.proc.name) ? (
                <>
                  <strong className="text-[var(--wp-ink)]">{confirmEnd.proc.name}</strong> (PID{' '}
                  <span className="font-mono">{confirmEnd.proc.pid}</span>) is an{' '}
                  <span className="text-[var(--wp-warning)] font-medium">
                    OS Tamper-Protected Windows Security (PPL)
                  </span>{' '}
                  process. WinPulse blocks programmatic termination or bypass; manage protection status directly in Windows Security Settings.
                </>
              ) : (
                <>
                  You are about to terminate{' '}
                  <strong className="text-[var(--wp-ink)]">{confirmEnd.proc.name}</strong> (PID{' '}
                  <span className="font-mono">{confirmEnd.proc.pid}</span>)
                  {confirmEnd.tree ? ' and all of its child processes.' : '.'}{' '}
                  {confirmEnd.proc.protected && (
                    <span className="text-[var(--wp-alert)] font-medium">
                      This is a protected Windows system process.
                    </span>
                  )}
                </>
              )}
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setConfirmEnd(null)}
                className="px-4 py-2 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isTamperProtectedSecurityProcess(confirmEnd.proc.name)) {
                    onAttemptSecurityToggle(confirmEnd.proc);
                  } else {
                    onEndProcess(confirmEnd.proc.pid, confirmEnd.tree);
                    if (selectedPid === confirmEnd.proc.pid) setSelectedPid(null);
                  }
                  setConfirmEnd(null);
                }}
                className={`px-4 py-2 text-xs font-medium rounded-md text-white hover:opacity-90 cursor-pointer ${
                  isTamperProtectedSecurityProcess(confirmEnd.proc.name)
                    ? 'bg-[var(--wp-warning)]'
                    : 'bg-[var(--wp-alert)]'
                }`}
              >
                {isTamperProtectedSecurityProcess(confirmEnd.proc.name)
                  ? 'Log Guarded Block'
                  : confirmEnd.tree
                  ? 'Confirm End Tree'
                  : 'Confirm End Process'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
