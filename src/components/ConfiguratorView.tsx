import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  History,
  RotateCcw,
  Shield,
  ShieldAlert,
  Check,
} from 'lucide-react';
import { computeDryRunChanges } from '../core/configuratorEngine';
import type {
  AuditLogEntry,
  ConfigSnapshot,
  ConfigTweak,
  TweakCategory,
} from '../core/types';

interface ConfiguratorViewProps {
  tweaks: ConfigTweak[];
  snapshots: ConfigSnapshot[];
  auditLog: AuditLogEntry[];
  isElevated: boolean;
  onToggleElevated: () => void;
  onStageChange: (id: string, nextValue: string | number | boolean) => void;
  onDiscardPending: () => void;
  onApplyPending: (createRestorePoint: boolean) => void;
  onRevertSelected: (ids: Set<string>) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: TweakCategory[] = [
  'Power & Performance',
  'Startup & Background',
  'Visual & UX',
  'Privacy & Telemetry',
];

function downloadReg(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ConfiguratorView({
  tweaks,
  snapshots,
  auditLog,
  isElevated,
  onToggleElevated,
  onStageChange,
  onDiscardPending,
  onApplyPending,
  onRevertSelected,
  onRestoreSnapshot,
  onNotify,
}: ConfiguratorViewProps) {
  const [activeCategory, setActiveCategory] = useState<TweakCategory>('Power & Performance');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showDryRun, setShowDryRun] = useState(false);
  const [createRestorePoint, setCreateRestorePoint] = useState(true);

  const visibleTweaks = useMemo(
    () => tweaks.filter((t) => t.category === activeCategory),
    [tweaks, activeCategory]
  );

  const dryRunDiff = useMemo(() => computeDryRunChanges(tweaks), [tweaks]);
  const hasAdminPending = dryRunDiff.some((c) => c.requiresAdmin);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const baselineSnapshot = snapshots[0];

  return (
    <div className="flex flex-col gap-5">
      {/* Safety Bar */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-1 p-1 rounded-md bg-[var(--wp-surface-hover)] overflow-x-auto"
            role="tablist"
            aria-label="Configurator categories"
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                    : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleElevated}
            className={`h-9 px-3 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              isElevated
                ? 'border-[var(--wp-accent)] text-[var(--wp-accent)] bg-[var(--wp-surface-active)]'
                : 'border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
            }`}
          >
            {isElevated ? <Shield className="w-3.5 h-3.5" aria-hidden="true" /> : <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}
            {isElevated ? 'Elevated Helper Active' : 'Standard User Mode'}
          </button>

          <button
            type="button"
            disabled={dryRunDiff.length === 0}
            onClick={() => setShowDryRun(true)}
            className="h-9 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            Preview Dry-Run ({dryRunDiff.length})
          </button>

          <button
            type="button"
            disabled={dryRunDiff.length === 0}
            onClick={() => onApplyPending(createRestorePoint)}
            className="h-9 px-3.5 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Apply with Backup
          </button>
        </div>
      </div>

      {/* Category Policy Notice */}
      {activeCategory === 'Privacy & Telemetry' && (
        <div className="mica-surface rounded-lg border border-[var(--wp-border-strong)] px-4 py-3 flex items-start gap-3 text-xs text-[var(--wp-warning)]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong className="font-semibold">Enterprise &amp; Domain Policy Notice:</strong>{' '}
            <span className="text-[var(--wp-ink-muted)]">
              On domain-joined or MDM-managed Windows 11 devices, Group Policy (GPO) or Intune may override local HKLM telemetry settings on the next policy refresh. Always keep a baseline snapshot before modifying diagnostic keys.
            </span>
          </div>
        </div>
      )}

      {/* Tweak List */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] divide-y divide-[var(--wp-border)] overflow-hidden">
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 solid-surface text-xs">
          <span className="text-[var(--wp-ink-subtle)]">
            {selectedIds.size} selected · {dryRunDiff.length} pending changes
          </span>
          <div className="flex items-center gap-2">
            {dryRunDiff.length > 0 && (
              <button
                type="button"
                onClick={onDiscardPending}
                className="px-2.5 py-1 rounded text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
              >
                Discard Pending
              </button>
            )}
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => {
                onRevertSelected(selectedIds);
                setSelectedIds(new Set());
              }}
              className="px-2.5 py-1 rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Revert Selected
            </button>
            {baselineSnapshot && (
              <button
                type="button"
                onClick={() => onRestoreSnapshot(baselineSnapshot.id)}
                className="px-2.5 py-1 rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1 cursor-pointer"
              >
                <History className="w-3 h-3" aria-hidden="true" />
                Restore Baseline
              </button>
            )}
          </div>
        </div>

        {visibleTweaks.map((tweak) => {
          const effectiveValue = tweak.pendingValue !== undefined ? tweak.pendingValue : tweak.currentValue;
          const isDirty = tweak.pendingValue !== undefined && tweak.pendingValue !== tweak.currentValue;
          const isSelected = selectedIds.has(tweak.id);

          return (
            <div key={tweak.id} className="px-4 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[var(--wp-surface-hover)] transition-colors">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <input
                  type="checkbox"
                  aria-label={`Select ${tweak.title}`}
                  checked={isSelected}
                  onChange={() => toggleSelect(tweak.id)}
                  className="mt-1 h-4 w-4 accent-[var(--wp-accent)] cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h4 className="font-display font-semibold text-sm text-[var(--wp-ink)]">
                      {tweak.title}
                    </h4>
                    <span className="text-[11px] text-[var(--wp-ink-subtle)]">
                      {tweak.risk} · {tweak.requiresAdmin ? 'Admin required' : 'User scope'}
                      {isDirty ? ' · Unsaved change' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--wp-ink-muted)] mt-1 max-w-2xl">
                    {tweak.description}
                  </p>
                  <div className="font-mono text-[11px] text-[var(--wp-ink-subtle)] mt-1.5 break-all">
                    {tweak.registryHive ? `${tweak.registryHive}\\` : ''}{tweak.registryPath}\{tweak.valueName}
                  </div>
                  {tweak.policyWarning && (
                    <div className="text-[11px] text-[var(--wp-warning)] mt-1">
                      Policy warning: {tweak.policyWarning}
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-3 pl-7 md:pl-0">
                {tweak.options ? (
                  <select
                    aria-label={tweak.title}
                    value={String(effectiveValue)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const match = tweak.options?.find((o) => String(o.value) === raw);
                      onStageChange(tweak.id, match ? match.value : raw);
                    }}
                    className="h-9 px-3 text-xs font-medium rounded-md bg-[var(--wp-surface-solid)] border border-[var(--wp-border-strong)] text-[var(--wp-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--wp-accent)] cursor-pointer"
                  >
                    {tweak.options.map((opt) => (
                      <option key={String(opt.value)} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(effectiveValue)}
                    aria-label={`Toggle ${tweak.title}`}
                    onClick={() => onStageChange(tweak.id, typeof tweak.currentValue === 'number' ? (effectiveValue ? 0 : 1) : !effectiveValue)}
                    className={`h-8 w-14 rounded-full p-1 transition-colors cursor-pointer flex items-center ${
                      effectiveValue
                        ? 'bg-[var(--wp-accent)] justify-end'
                        : 'bg-[var(--wp-border-strong)] justify-start'
                    }`}
                  >
                    <span className="h-6 w-6 rounded-full bg-white shadow-sm block" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Snapshots & Audit Log */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 xl:col-span-2 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">
              Rollback Snapshots &amp; .reg Backups
            </h3>
            <span className="text-xs font-mono text-[var(--wp-ink-subtle)]">{snapshots.length}</span>
          </div>
          <div className="divide-y divide-[var(--wp-border)] max-h-64 overflow-auto">
            {snapshots.map((snap) => (
              <div key={snap.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--wp-ink)] truncate">{snap.label}</div>
                  <div className="font-mono text-[11px] text-[var(--wp-ink-subtle)] truncate mt-0.5">
                    {new Date(snap.createdAt).toLocaleString()} · {snap.restorePointName}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Download ${snap.label} registry backup`}
                    onClick={() => {
                      downloadReg(snap.regFileContent, `${snap.restorePointName}.reg`);
                      onNotify(`Downloaded ${snap.restorePointName}.reg`);
                    }}
                    className="p-1.5 rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreSnapshot(snap.id)}
                    className="px-2.5 py-1 rounded border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
                  >
                    Restore
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mica-surface rounded-lg border border-[var(--wp-border)] p-4 xl:col-span-3 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-[var(--wp-ink)]">
              Audit Log
            </h3>
            <span className="text-xs font-mono text-[var(--wp-ink-subtle)]">{auditLog.length} entries</span>
          </div>
          <div className="overflow-auto max-h-64">
            <table className="w-full text-left border-collapse text-xs min-w-[540px]">
              <thead className="border-b border-[var(--wp-border)] text-[var(--wp-ink-subtle)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Timestamp</th>
                  <th className="py-2 px-2 font-medium">Action</th>
                  <th className="py-2 px-2 font-medium">Before → After</th>
                  <th className="py-2 px-2 font-medium">Elevation</th>
                  <th className="py-2 pl-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wp-border)]">
                {auditLog.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[var(--wp-ink-muted)]">
                      No configuration or process actions recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLog.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2 pr-3 font-mono text-[11px] tabular-nums text-[var(--wp-ink-subtle)] whitespace-nowrap">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-2 px-2 text-[var(--wp-ink)] max-w-[180px] truncate" title={entry.target}>
                        {entry.action}: {entry.target}
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] text-[var(--wp-ink-muted)] whitespace-nowrap">
                        {entry.before} → {entry.after}
                      </td>
                      <td className={`py-2 px-2 whitespace-nowrap ${entry.elevation === 'AccessDenied' ? 'text-[var(--wp-alert)] font-medium' : 'text-[var(--wp-ink-muted)]'}`}>
                        {entry.elevation}
                      </td>
                      <td className="py-2 pl-2 text-right whitespace-nowrap font-medium text-[var(--wp-ink)]">
                        {entry.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Dry-Run Preview Dialog */}
      {showDryRun && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dry-run-title"
        >
          <div className="solid-surface rounded-xl border border-[var(--wp-border-strong)] shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col">
            <div className="p-5 border-b border-[var(--wp-border)]">
              <h3 id="dry-run-title" className="font-display font-semibold text-base text-[var(--wp-ink)]">
                Dry-Run Registry &amp; PowerShell Preview
              </h3>
              <p className="text-xs text-[var(--wp-ink-muted)] mt-1">
                Review every exact command and registry target before WinPulse creates a backup snapshot and applies changes.
              </p>
            </div>
            <div className="p-5 overflow-auto space-y-3 flex-1">
              {hasAdminPending && !isElevated && (
                <div className="p-3 rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-hover)] text-xs text-[var(--wp-warning)]">
                  One or more changes require Administrator elevation. In Standard User Mode, those HKLM writes will safely fail with AccessDenied and log to the Audit Trail.
                </div>
              )}
              {dryRunDiff.map((diff) => (
                <div key={diff.tweakId} className="rounded-md border border-[var(--wp-border)] p-3 bg-[var(--wp-surface-alt)]">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--wp-ink)]">{diff.title}</span>
                    <span className="font-mono text-[var(--wp-ink-muted)]">
                      {String(diff.before)} → {String(diff.after)} · {diff.requiresAdmin ? 'Admin' : 'Standard'}
                    </span>
                  </div>
                  <pre className="mt-2 p-2.5 rounded bg-[var(--wp-surface-solid)] border border-[var(--wp-border)] font-mono text-[11px] overflow-x-auto text-[var(--wp-ink)]">
                    {diff.command}
                  </pre>
                </div>
              ))}
              <label className="flex items-center gap-2 text-xs text-[var(--wp-ink)] pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createRestorePoint}
                  onChange={(e) => setCreateRestorePoint(e.target.checked)}
                  className="accent-[var(--wp-accent)]"
                />
                Create Windows System Restore Point &amp; .reg backup snapshot before applying
              </label>
            </div>
            <div className="p-4 border-t border-[var(--wp-border)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDryRun(false)}
                className="px-4 py-2 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
              >
                Close Preview
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyPending(createRestorePoint);
                  setShowDryRun(false);
                }}
                className="px-4 py-2 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] cursor-pointer"
              >
                Commit Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
