import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Code2,
  HardDrive,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { ProcessMonitorView } from './components/ProcessMonitorView';
import { TelemetryOverviewView } from './components/TelemetryOverviewView';
import { DriversView } from './components/DriversView';
import { AudioMonitorView } from './components/AudioMonitorView';
import { NetworkToolsView } from './components/NetworkToolsView';
import { ConfiguratorView } from './components/ConfiguratorView';
import { SolutionStudioView } from './components/SolutionStudioView';
import { AiArchitectView } from './components/AiArchitectView';
import { SuperuserModal } from './components/SuperuserModal';
import { RingBuffer } from './core/telemetryEngine';
import {
  createInitialTweaks,
  createSnapshotFromTweaks,
  restoreTweaksFromSnapshot,
  revertTweaksToDefault,
} from './core/configuratorEngine';
import {
  createInitialNetworkBoostTweaks,
  isTamperProtectedSecurityProcess,
} from './core/diagnosticsEngine';
import {
  APP_WATERMARK,
  type AuditLogEntry,
  type ChatMessage,
  type ConfigSnapshot,
  type ConfigTweak,
  type LiveCapabilities,
  type LiveHostInfo,
  type LiveNetworkInterface,
  type LiveSnapshotResponse,
  type LiveStorageInfo,
  type NavSection,
  type NetworkBoostTweak,
  type PollingIntervalMs,
  type PriorityClass,
  type ProcessEntry,
  type SuperuserAuthState,
  type SurfaceMaterial,
  type TelemetryFrame,
  type ThemeMode,
} from './core/types';

const DARK_MICA_BG = '/src/assets/images/mica_bloom_dark_1798219304358.jpg';
const LIGHT_MICA_BG = '/src/assets/images/mica_bloom_light_1798219304357.jpg';

const STORAGE_KEYS = {
  theme: 'winpulse.theme',
  material: 'winpulse.material',
  snapshots: 'winpulse.snapshots',
  audit: 'winpulse.audit',
  tweaks: 'winpulse.tweaks',
  chat: 'winpulse.chat',
};

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof ListChecks }> = [
  { id: 'processes', label: 'Process Monitor', icon: ListChecks },
  { id: 'telemetry', label: 'Hardware Telemetry', icon: Activity },
  { id: 'drivers', label: 'Device Drivers', icon: HardDrive },
  { id: 'audio', label: 'Audio Monitor', icon: Volume2 },
  { id: 'network', label: 'Network & Speed', icon: Wifi },
  { id: 'configurator', label: 'System Configurator', icon: SlidersHorizontal },
  { id: 'solution', label: 'Solution & .sln Studio', icon: Code2 },
  { id: 'architect', label: 'AI Architect', icon: Bot },
];

const SECTION_TITLES: Record<NavSection, string> = {
  processes: 'Real-Time Process Monitor',
  telemetry: 'Live Telemetry & Hardware Overview',
  drivers: 'Auto Scan Device & Component Drivers',
  audio: 'Audio Process & Signal Monitor',
  network: 'Network Speed Test, Boost & Repair',
  configurator: 'System Configurator & Rollback',
  solution: 'Visual Studio Solution & PowerShell Studio',
  architect: 'Windows 11 AI Architect',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [section, setSection] = useState<NavSection>('processes');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = readStorage<ThemeMode>(STORAGE_KEYS.theme, 'dark');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [material, setMaterial] = useState<SurfaceMaterial>(() => {
    const saved = readStorage<SurfaceMaterial>(STORAGE_KEYS.material, 'mica');
    return saved === 'acrylic' ? 'acrylic' : 'mica';
  });

  const [intervalMs, setIntervalMs] = useState<PollingIntervalMs>(1000);
  const [isElevated, setIsElevated] = useState(false);
  const [forceKillEnabled, setForceKillEnabled] = useState(false);
  const [showSuperuserModal, setShowSuperuserModal] = useState(false);
  const [superuserAuth, setSuperuserAuth] = useState<SuperuserAuthState>({
    loaded: false,
    envConfigured: false,
    claimed: false,
    authenticated: false,
    username: null,
    token: null,
  });

  const [networkBoostTweaks, setNetworkBoostTweaks] = useState<NetworkBoostTweak[]>(() =>
    createInitialNetworkBoostTweaks()
  );

  const [processes, setProcesses] = useState<ProcessEntry[]>([]);
  const [liveHost, setLiveHost] = useState<LiveHostInfo | null>(null);
  const [liveStorage, setLiveStorage] = useState<LiveStorageInfo | null>(null);
  const [liveCapabilities, setLiveCapabilities] = useState<LiveCapabilities | null>(null);
  const [liveInterfaces, setLiveInterfaces] = useState<LiveNetworkInterface[]>([]);
  const [liveConnected, setLiveConnected] = useState(false);

  const ringRef = useRef<RingBuffer<TelemetryFrame>>(new RingBuffer<TelemetryFrame>(48));
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryFrame[]>([]);

  const [tweaks, setTweaks] = useState<ConfigTweak[]>(() => {
    const defaults = createInitialTweaks();
    const savedValues = readStorage<Record<string, string | number | boolean> | null>(
      STORAGE_KEYS.tweaks,
      null
    );
    if (!savedValues) return defaults;
    return defaults.map((t) =>
      savedValues[t.id] !== undefined ? { ...t, currentValue: savedValues[t.id] } : t
    );
  });

  const [snapshots, setSnapshots] = useState<ConfigSnapshot[]>(() => {
    const saved = readStorage<ConfigSnapshot[] | null>(STORAGE_KEYS.snapshots, null);
    if (saved && saved.length > 0) return saved;
    return [createSnapshotFromTweaks(createInitialTweaks(), 'Initial Factory Baseline')];
  });

  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(() =>
    readStorage<AuditLogEntry[]>(STORAGE_KEYS.audit, [])
  );

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readStorage<ChatMessage[]>(STORAGE_KEYS.chat, [])
  );

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.material, JSON.stringify(material));
  }, [material]);

  useEffect(() => {
    const values: Record<string, string | number | boolean> = {};
    for (const t of tweaks) values[t.id] = t.currentValue;
    localStorage.setItem(STORAGE_KEYS.tweaks, JSON.stringify(values));
  }, [tweaks]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.snapshots, JSON.stringify(snapshots.slice(0, 20)));
  }, [snapshots]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.audit, JSON.stringify(auditLog.slice(0, 100)));
  }, [auditLog]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.chat, JSON.stringify(chatMessages.slice(-40)));
  }, [chatMessages]);

  const fetchLiveSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/live/snapshot', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LiveSnapshotResponse;
      setProcesses(data.processes);
      setLiveHost(data.host);
      setLiveStorage(data.storage);
      setLiveCapabilities(data.capabilities);
      setLiveInterfaces(data.networkInterfaces);
      setLiveConnected(true);
      ringRef.current.push(data.frame);
      setTelemetryHistory(ringRef.current.toArray());
    } catch {
      setLiveConnected(false);
    }
  }, []);

  // Check server-side superuser configuration status on mount
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/status')
      .then((res) => res.json())
      .then((data: { envConfigured?: boolean; claimed?: boolean }) => {
        if (cancelled) return;
        setSuperuserAuth((prev) => ({
          ...prev,
          loaded: true,
          envConfigured: Boolean(data.envConfigured),
          claimed: Boolean(data.claimed),
        }));
      })
      .catch(() => {
        if (!cancelled) {
          setSuperuserAuth((prev) => ({ ...prev, loaded: true }));
        }
      });
    void fetchLiveSnapshot();
    return () => {
      cancelled = true;
    };
  }, [fetchLiveSnapshot]);

  // Real-time background polling engine against /api/live/snapshot
  useEffect(() => {
    if (intervalMs === 0) return;
    const timer = window.setInterval(() => {
      void fetchLiveSnapshot();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [intervalMs, fetchLiveSnapshot]);

  const latestFrame = telemetryHistory[telemetryHistory.length - 1] ?? null;

  const appendAudit = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'watermark'>) => {
      setAuditLog((prev) => [
        {
          ...entry,
          id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          timestamp: new Date().toISOString(),
          watermark: APP_WATERMARK,
        },
        ...prev,
      ]);
    },
    []
  );

  const handleAttemptSecurityToggle = useCallback(
    (proc: ProcessEntry) => {
      appendAudit({
        action: 'WindowsSecurityGuard',
        target: `${proc.name} (${proc.pid})`,
        before: 'Protected (PPL)',
        after: 'Blocked (Tamper Protection)',
        elevation: isElevated ? 'Administrator' : 'AccessDenied',
        status: 'SecurityGuard',
      });
      notify(
        `${proc.name} is protected by Windows Tamper Protection (PPL). Manage Microsoft Windows Security directly in Windows Security Settings.`
      );
    },
    [appendAudit, isElevated, notify]
  );

  const handleAuthenticated = (username: string, token: string) => {
    setSuperuserAuth((prev) => ({
      ...prev,
      claimed: true,
      authenticated: true,
      username,
      token,
    }));
    setIsElevated(true);
    setShowSuperuserModal(false);
    appendAudit({
      action: 'SuperuserSignIn',
      target: username,
      before: 'Standard',
      after: 'Administrator (Bearer Memory Session)',
      elevation: 'Administrator',
      status: 'Applied',
    });
    notify(`Signed in as Superuser Administrator (${username}).`);
  };

  const handleSignOut = async () => {
    const token = superuserAuth.token;
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Clear local memory session regardless
      }
    }
    setSuperuserAuth((prev) => ({
      ...prev,
      authenticated: false,
      username: null,
      token: null,
    }));
    setForceKillEnabled(false);
    setIsElevated(false);
    notify('Signed out of Superuser Administrator session.');
  };

  const handleApplyNetworkBoost = (id: string, nextValue: string) => {
    const target = networkBoostTweaks.find((t) => t.id === id);
    if (!target) return;
    if (target.requiresAdmin && !isElevated) {
      appendAudit({
        action: 'NetworkBoost',
        target: target.title,
        before: target.currentValue,
        after: nextValue,
        elevation: 'AccessDenied',
        status: 'Blocked',
      });
      notify(`AccessDenied staging ${target.title}. Sign in as Superuser Administrator first.`);
      return;
    }
    setNetworkBoostTweaks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, currentValue: nextValue } : t))
    );
    appendAudit({
      action: 'NetworkBoost',
      target: target.title,
      before: target.currentValue,
      after: nextValue,
      elevation: isElevated ? 'Administrator' : 'Standard',
      status: 'Applied',
    });
    notify(`Staged Windows 11 network profile: ${target.title} → ${nextValue}.`);
  };

  const handleResetNetworkBoost = () => {
    setNetworkBoostTweaks(createInitialNetworkBoostTweaks());
    appendAudit({
      action: 'ResetNetworkBoost',
      target: 'All Network Boost Settings',
      before: 'Custom',
      after: 'Windows Defaults',
      elevation: isElevated ? 'Administrator' : 'Standard',
      status: 'Reverted',
    });
    notify('Reset network boost profiles to Windows defaults.');
  };

  const sendRealSignal = async (pid: number, signal: 'SIGTERM' | 'SIGSTOP' | 'SIGCONT', targetName: string) => {
    if (!superuserAuth.token) {
      appendAudit({
        action: signal,
        target: `${targetName} (${pid})`,
        before: 'Running',
        after: 'Blocked',
        elevation: 'AccessDenied',
        status: 'Blocked',
      });
      notify(`Sign in as Superuser Administrator to send ${signal} to PID ${pid}.`);
      setShowSuperuserModal(true);
      return;
    }
    try {
      const res = await fetch('/api/live/process/signal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superuserAuth.token}`,
        },
        body: JSON.stringify({ pid, signal }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        appendAudit({
          action: signal,
          target: `${targetName} (${pid})`,
          before: 'Live',
          after: data.error || `HTTP ${res.status}`,
          elevation: 'AccessDenied',
          status: 'Blocked',
        });
        notify(data.error || `Failed to send ${signal} to PID ${pid}.`);
      } else {
        appendAudit({
          action: signal,
          target: `${targetName} (${pid})`,
          before: 'Live',
          after: `Signal ${signal} delivered`,
          elevation: 'Administrator',
          status: 'Process Action',
        });
        notify(`Sent ${signal} to real process ${targetName} (PID ${pid}).`);
        void fetchLiveSnapshot();
      }
    } catch (err) {
      notify(`Network error signaling PID ${pid}: ${(err as Error).message}`);
    }
  };

  const handleEndProcess = (pid: number, includeTree: boolean) => {
    const target = processes.find((p) => p.pid === pid);
    if (!target) return;

    if (isTamperProtectedSecurityProcess(target.name)) {
      handleAttemptSecurityToggle(target);
      return;
    }

    if (target.protected && (!isElevated || !forceKillEnabled)) {
      appendAudit({
        action: includeTree ? 'EndProcessTree' : 'EndProcess',
        target: `${target.name} (${pid})`,
        before: target.status,
        after: target.status,
        elevation: isElevated ? 'Standard' : 'AccessDenied',
        status: 'Blocked',
      });
      notify(
        !isElevated
          ? `AccessDenied terminating protected process ${target.name} (${pid}). Sign in as Superuser Administrator first.`
          : `Enable Task Kill Mode in the toolbar to manage PID ${pid}.`
      );
      return;
    }

    void sendRealSignal(pid, 'SIGTERM', target.name);
  };

  const handleToggleSuspend = (pid: number) => {
    const target = processes.find((p) => p.pid === pid);
    if (!target) return;
    const sig = target.status === 'Suspended' ? 'SIGCONT' : 'SIGSTOP';
    void sendRealSignal(pid, sig, target.name);
  };

  const handleToggleEcoQoS = (pid: number) => {
    const target = processes.find((p) => p.pid === pid);
    if (!target) return;
    const nextEco = !target.ecoQoS;
    setProcesses((prev) =>
      prev.map((p) => (p.pid === pid ? { ...p, ecoQoS: nextEco } : p))
    );
    appendAudit({
      action: 'SetProcessEcoQoS',
      target: `${target.name} (${pid})`,
      before: target.ecoQoS ? 'EcoQoS On' : 'EcoQoS Off',
      after: nextEco ? 'EcoQoS On' : 'EcoQoS Off',
      elevation: isElevated ? 'Administrator' : 'Standard',
      status: 'Process Action',
    });
    notify(`${nextEco ? 'Enabled' : 'Disabled'} EcoQoS for ${target.name}.`);
  };

  const handleSetPriority = (pid: number, priority: PriorityClass) => {
    const target = processes.find((p) => p.pid === pid);
    if (!target) return;
    if ((priority === 'Realtime' || priority === 'High' || target.protected) && !isElevated) {
      appendAudit({
        action: 'SetPriorityClass',
        target: `${target.name} (${pid})`,
        before: target.priority,
        after: priority,
        elevation: 'AccessDenied',
        status: 'Blocked',
      });
      notify(`AccessDenied setting ${priority} priority on ${target.name}. Elevation required.`);
      return;
    }
    setProcesses((prev) =>
      prev.map((p) => (p.pid === pid ? { ...p, priority } : p))
    );
    appendAudit({
      action: 'SetPriorityClass',
      target: `${target.name} (${pid})`,
      before: target.priority,
      after: priority,
      elevation: isElevated ? 'Administrator' : 'Standard',
      status: 'Process Action',
    });
    notify(`Priority set to ${priority} for ${target.name}.`);
  };

  const handleStageTweak = (id: string, nextValue: string | number | boolean) => {
    setTweaks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, pendingValue: nextValue === t.currentValue ? undefined : nextValue }
          : t
      )
    );
  };

  const handleApplyPendingTweaks = (createRestorePoint: boolean) => {
    const pending = tweaks.filter((t) => t.pendingValue !== undefined && t.pendingValue !== t.currentValue);
    if (pending.length === 0) return;

    const snapLabel = `Pre-Apply Snapshot (${pending.length} change${pending.length > 1 ? 's' : ''})`;
    const backup = createSnapshotFromTweaks(tweaks, snapLabel);
    setSnapshots((prev) => [backup, ...prev]);

    if (createRestorePoint) {
      appendAudit({
        action: 'CreateRestorePoint',
        target: backup.restorePointName,
        before: '—',
        after: 'Backup Saved (.reg + JSON)',
        elevation: isElevated ? 'Administrator' : 'Standard',
        status: 'Snapshot',
      });
    }

    let appliedCount = 0;
    let blockedCount = 0;

    setTweaks((prev) =>
      prev.map((t) => {
        if (t.pendingValue === undefined || t.pendingValue === t.currentValue) return t;
        if (t.requiresAdmin && !isElevated) {
          blockedCount += 1;
          appendAudit({
            action: 'ApplyTweak',
            target: t.title,
            before: String(t.currentValue),
            after: String(t.pendingValue),
            elevation: 'AccessDenied',
            status: 'Blocked',
          });
          return t;
        }
        appliedCount += 1;
        appendAudit({
          action: 'ApplyTweak',
          target: t.title,
          before: String(t.currentValue),
          after: String(t.pendingValue),
          elevation: t.requiresAdmin ? 'Administrator' : 'Standard',
          status: 'Applied',
        });
        return { ...t, currentValue: t.pendingValue, pendingValue: undefined };
      })
    );

    if (blockedCount > 0) {
      notify(`Applied ${appliedCount} tweaks. ${blockedCount} HKLM tweaks blocked (AccessDenied — enable Elevated Helper).`);
    } else {
      notify(`Created backup snapshot and applied ${appliedCount} configuration change${appliedCount > 1 ? 's' : ''}.`);
    }
  };

  const handleRevertSelected = (ids: Set<string>) => {
    setTweaks((prev) => revertTweaksToDefault(prev, ids));
    appendAudit({
      action: 'RevertSelected',
      target: `${ids.size} selected settings`,
      before: 'Custom',
      after: 'Default',
      elevation: isElevated ? 'Administrator' : 'Standard',
      status: 'Reverted',
    });
    notify(`Reverted ${ids.size} setting${ids.size > 1 ? 's' : ''} to Windows defaults.`);
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    const targetSnap = snapshots.find((s) => s.id === snapshotId);
    if (!targetSnap) return;
    setTweaks((prev) => restoreTweaksFromSnapshot(prev, targetSnap));
    appendAudit({
      action: 'RestoreSnapshot',
      target: targetSnap.label,
      before: 'Current State',
      after: targetSnap.restorePointName,
      elevation: isElevated ? 'Administrator' : 'Standard',
      status: 'Reverted',
    });
    notify(`Restored settings from "${targetSnap.label}".`);
  };

  const bgImage = theme === 'dark' ? DARK_MICA_BG : LIGHT_MICA_BG;
  const materialClass = material === 'acrylic' ? 'acrylic-surface' : 'mica-surface';

  return (
    <div className="relative h-screen w-screen overflow-hidden flex text-[var(--wp-ink)] bg-[var(--wp-canvas)]">
      {/* Mica / Acrylic Bloom Wallpaper Layer */}
      <img
        src={bgImage}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`pointer-events-none select-none fixed inset-0 w-full h-full object-cover transition-opacity duration-500 ${
          material === 'acrylic'
            ? theme === 'dark' ? 'opacity-55' : 'opacity-65'
            : theme === 'dark' ? 'opacity-35' : 'opacity-45'
        }`}
      />

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Fluent Sidebar Navigation */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 shrink-0 ${materialClass} border-r border-[var(--wp-border)] flex flex-col justify-between transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="font-display font-bold text-base tracking-tight text-[var(--wp-ink)] whitespace-nowrap">
              WinPulse
            </span>
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 rounded hover:bg-[var(--wp-surface-hover)] text-[var(--wp-ink-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[var(--wp-surface-active)] text-[var(--wp-accent)]'
                      : 'text-[var(--wp-ink-muted)] hover:bg-[var(--wp-surface-hover)] hover:text-[var(--wp-ink)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Appearance Controls + Subtle Required Watermark */}
        <div className="p-4 border-t border-[var(--wp-border)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--wp-ink-subtle)]">Material</span>
            <div className="flex items-center gap-1 p-0.5 rounded bg-[var(--wp-surface-hover)]">
              <button
                type="button"
                onClick={() => setMaterial('mica')}
                className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                  material === 'mica'
                    ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                    : 'text-[var(--wp-ink-muted)]'
                }`}
              >
                Mica
              </button>
              <button
                type="button"
                onClick={() => setMaterial('acrylic')}
                className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                  material === 'acrylic'
                    ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                    : 'text-[var(--wp-ink-muted)]'
                }`}
              >
                Acrylic
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            className="w-full h-9 px-3 rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-xs font-medium text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] flex items-center justify-center gap-2 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                Switch to Light Theme
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                Switch to Dark Theme
              </>
            )}
          </button>

          <div
            className="text-[11px] font-mono text-[var(--wp-ink-subtle)] text-center pt-1 select-all"
            data-watermark={APP_WATERMARK}
          >
            Watermark=&quot;{APP_WATERMARK}&quot;
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className={`h-14 shrink-0 px-4 lg:px-6 border-b border-[var(--wp-border)] ${materialClass} flex items-center justify-between gap-4`}>
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded hover:bg-[var(--wp-surface-hover)] text-[var(--wp-ink)] cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <h1 className="font-display font-semibold text-base text-[var(--wp-ink)] truncate">
              {SECTION_TITLES[section]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--wp-ink-muted)] px-2"
              title={liveHost ? `Connected to ${liveHost.hostname} (${liveHost.kernelVersion})` : 'Connecting...'}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  intervalMs === 0
                    ? 'bg-[var(--wp-warning)]'
                    : liveConnected
                    ? 'bg-[var(--wp-nominal)]'
                    : 'bg-[var(--wp-alert)]'
                }`}
                aria-hidden="true"
              />
              {intervalMs === 0 ? 'Paused' : liveConnected ? `LIVE · ${liveHost?.platform ?? 'host'}` : 'Reconnecting'}
            </span>

            {superuserAuth.authenticated ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="h-8 px-2.5 sm:px-3 rounded-md text-xs font-medium border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                title={`Signed in as ${superuserAuth.username} — click to sign out`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--wp-nominal)] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline font-mono">{superuserAuth.username}</span>
                <LogOut className="w-3.5 h-3.5 text-[var(--wp-ink-subtle)] shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowSuperuserModal(true)}
                className="h-8 px-2.5 sm:px-3 rounded-md text-xs font-medium border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[var(--wp-accent)] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Superuser Admin</span>
                <span className="sm:hidden">Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSection('solution')}
              className="hidden sm:inline-flex items-center h-8 px-3 rounded-md text-xs font-medium bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Export .sln Project
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-4 lg:p-6 min-h-0">
          {section === 'processes' && (
            <ProcessMonitorView
              processes={processes}
              latestFrame={latestFrame}
              intervalMs={intervalMs}
              onChangeInterval={setIntervalMs}
              onEndProcess={handleEndProcess}
              onToggleSuspend={handleToggleSuspend}
              onToggleEcoQoS={handleToggleEcoQoS}
              onSetPriority={handleSetPriority}
              onNotify={notify}
              isElevated={isElevated}
              isSuperuser={superuserAuth.authenticated}
              forceKillEnabled={forceKillEnabled}
              onToggleForceKill={() => {
                setForceKillEnabled((prev) => {
                  const next = !prev;
                  notify(
                    next
                      ? 'Task Kill Mode Enabled (Windows Security & PID 1 remain protected).'
                      : 'Task Kill Mode Disabled.'
                  );
                  return next;
                });
              }}
              onRequestSuperuser={() => setShowSuperuserModal(true)}
              onAttemptSecurityToggle={handleAttemptSecurityToggle}
              liveSourceLabel={
                liveCapabilities
                  ? `${liveCapabilities.sourceLabel} · ${liveHost?.hostname ?? ''}`
                  : 'Connecting to live host...'
              }
              cpuCoreCount={liveHost?.cpuCount}
              thermalAvailable={liveCapabilities?.thermalAvailable}
            />
          )}

          {section === 'telemetry' && (
            <TelemetryOverviewView
              history={telemetryHistory}
              latest={latestFrame}
              hostInfo={liveHost}
              storage={liveStorage}
              capabilities={liveCapabilities}
            />
          )}

          {section === 'drivers' && <DriversView onNotify={notify} />}

          {section === 'audio' && <AudioMonitorView onNotify={notify} />}

          {section === 'network' && (
            <NetworkToolsView
              boostTweaks={networkBoostTweaks}
              liveInterfaces={liveInterfaces}
              isElevated={isElevated}
              onApplyBoost={handleApplyNetworkBoost}
              onResetBoost={handleResetNetworkBoost}
              onNotify={notify}
            />
          )}

          {section === 'configurator' && (
            <ConfiguratorView
              tweaks={tweaks}
              snapshots={snapshots}
              auditLog={auditLog}
              isElevated={isElevated}
              onToggleElevated={() => {
                setIsElevated((prev) => {
                  const next = !prev;
                  notify(next ? 'Elevated Helper enabled (HKLM tweaks allowed).' : 'Switched to Standard User Mode (HKLM writes blocked safely).');
                  return next;
                });
              }}
              onStageChange={handleStageTweak}
              onDiscardPending={() => {
                setTweaks((prev) => prev.map((t) => ({ ...t, pendingValue: undefined })));
                notify('Discarded pending changes.');
              }}
              onApplyPending={handleApplyPendingTweaks}
              onRevertSelected={handleRevertSelected}
              onRestoreSnapshot={handleRestoreSnapshot}
              onNotify={notify}
            />
          )}

          {section === 'solution' && <SolutionStudioView onNotify={notify} />}

          {section === 'architect' && (
            <AiArchitectView
              messages={chatMessages}
              onAddMessage={(msg) => setChatMessages((prev) => [...prev, msg])}
              onClearMessages={() => setChatMessages([])}
              processes={processes}
              latestFrame={latestFrame}
            />
          )}
        </main>

        {/* Superuser Setup / Sign-In Modal */}
        {showSuperuserModal && (
          <SuperuserModal
            authState={superuserAuth}
            onClose={() => setShowSuperuserModal(false)}
            onAuthenticated={handleAuthenticated}
          />
        )}

        {/* Quiet status toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 solid-surface border border-[var(--wp-border-strong)] shadow-xl rounded-lg px-4 py-2.5 text-xs font-medium text-[var(--wp-ink)] max-w-sm"
          >
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
