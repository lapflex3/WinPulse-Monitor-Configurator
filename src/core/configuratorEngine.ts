import { APP_WATERMARK, type ConfigSnapshot, type ConfigTweak } from './types';

export function createInitialTweaks(): ConfigTweak[] {
  return [
    {
      id: 'power-plan',
      category: 'Power & Performance',
      title: 'Windows Power Plan',
      description: 'Switches the active power scheme GUID to balance thermal headroom against sustained boost clocks.',
      risk: 'Safe',
      requiresAdmin: true,
      registryPath: 'SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes',
      valueName: 'ActivePowerScheme',
      valueType: 'POWERCFG',
      defaultValue: 'Balanced',
      recommendedValue: 'Best Performance',
      currentValue: 'Balanced',
      options: [
        { label: 'Power Saver', value: 'Power Saver' },
        { label: 'Balanced', value: 'Balanced' },
        { label: 'Best Performance', value: 'Best Performance' },
      ],
      powershellPreview: (val) => {
        const guidMap: Record<string, string> = {
          'Power Saver': 'a1841308-3541-4fab-bc81-f71556f20b4a',
          Balanced: '381b4222-f694-41f0-9685-ff5bb260df2e',
          'Best Performance': '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
        };
        const guid = guidMap[String(val)] ?? guidMap.Balanced;
        return `powercfg /setactive ${guid}`;
      },
    },
    {
      id: 'hags-enabled',
      category: 'Power & Performance',
      title: 'Hardware-Accelerated GPU Scheduling (HAGS)',
      description: 'Lets the GPU scheduler manage VRAM paging directly to reduce DWM presentation latency. Requires reboot.',
      risk: 'Moderate',
      requiresAdmin: true,
      registryHive: 'HKLM',
      registryPath: 'SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers',
      valueName: 'HwSchMode',
      valueType: 'REG_DWORD',
      defaultValue: 2,
      recommendedValue: 2,
      currentValue: 2,
      options: [
        { label: 'Enabled (2)', value: 2 },
        { label: 'Disabled (1)', value: 1 },
      ],
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -Type DWord -Value ${val}`,
    },
    {
      id: 'game-mode',
      category: 'Power & Performance',
      title: 'Windows Game Mode',
      description: 'Suppresses background Windows Update driver installs and optimizes foreground scheduler priority.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Software\\Microsoft\\GameBar',
      valueName: 'AutoGameModeEnabled',
      valueType: 'REG_DWORD',
      defaultValue: 1,
      recommendedValue: 1,
      currentValue: 1,
      options: [
        { label: 'Enabled (1)', value: 1 },
        { label: 'Disabled (0)', value: 0 },
      ],
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'AutoGameModeEnabled' -Type DWord -Value ${val}`,
    },
    {
      id: 'startup-onedrive',
      category: 'Startup & Background',
      title: 'Microsoft OneDrive Auto-Start',
      description: 'Controls whether OneDrive.exe launches automatically during interactive user sign-in.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run',
      valueName: 'OneDrive',
      valueType: 'STARTUP',
      defaultValue: true,
      recommendedValue: false,
      currentValue: true,
      powershellPreview: (val) =>
        val
          ? `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'OneDrive' -Value '"C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe" /background'`
          : `Remove-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'OneDrive' -ErrorAction SilentlyContinue`,
    },
    {
      id: 'startup-teams',
      category: 'Startup & Background',
      title: 'Microsoft Teams Startup Entry',
      description: 'Prevents Teams from spinning up WebView2 workers immediately at boot.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run',
      valueName: 'Teams',
      valueType: 'STARTUP',
      defaultValue: true,
      recommendedValue: false,
      currentValue: true,
      powershellPreview: (val) =>
        `# Toggle StartupApproved\\Run\\Teams -> ${val ? '0x02 (Enabled)' : '0x03 (Disabled)'}`,
    },
    {
      id: 'startup-legacy-reporter',
      category: 'Startup & Background',
      title: 'LegacyReportTool Background Agent',
      description: 'Disabled startup prevents the hanging LegacyReportTool.exe process from launching on login.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Software\\Microsoft\\Windows\\CurrentVersion\\Run',
      valueName: 'LegacyReportTool',
      valueType: 'STARTUP',
      defaultValue: true,
      recommendedValue: false,
      currentValue: true,
      powershellPreview: (val) =>
        val
          ? `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'LegacyReportTool' -Value '"C:\\Tools\\Legacy\\LegacyReportTool.exe" --sync-hourly'`
          : `Remove-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'LegacyReportTool' -ErrorAction SilentlyContinue`,
    },
    {
      id: 'ux-transparency',
      category: 'Visual & UX',
      title: 'Windows 11 Mica & Acrylic Transparency',
      description: 'Enables translucent backdrop rendering in Start Menu, Taskbar, and Fluent desktop apps.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
      valueName: 'EnableTransparency',
      valueType: 'REG_DWORD',
      defaultValue: 1,
      recommendedValue: 1,
      currentValue: 1,
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' -Name 'EnableTransparency' -Type DWord -Value ${val ? 1 : 0}`,
    },
    {
      id: 'ux-animations',
      category: 'Visual & UX',
      title: 'Window Minimize & Maximize Animations',
      description: 'Toggles DWM window transition animations. Turning off reduces perceived UI latency on low-power devices.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Control Panel\\Desktop\\WindowMetrics',
      valueName: 'MinAnimate',
      valueType: 'REG_SZ',
      defaultValue: '1',
      recommendedValue: '0',
      currentValue: '1',
      options: [
        { label: 'On (1)', value: '1' },
        { label: 'Off (0)', value: '0' },
      ],
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' -Name 'MinAnimate' -Type String -Value '${val}'`,
    },
    {
      id: 'ux-menu-delay',
      category: 'Visual & UX',
      title: 'Context Menu Show Delay (ms)',
      description: 'Adjusts hover-to-open delay for cascading Win32 menus (default 400ms; responsive 120ms).',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Control Panel\\Desktop',
      valueName: 'MenuShowDelay',
      valueType: 'REG_SZ',
      defaultValue: '400',
      recommendedValue: '120',
      currentValue: '400',
      options: [
        { label: 'Default (400ms)', value: '400' },
        { label: 'Snappy (120ms)', value: '120' },
        { label: 'Instant (40ms)', value: '40' },
      ],
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'MenuShowDelay' -Type String -Value '${val}'`,
    },
    {
      id: 'privacy-diag-data',
      category: 'Privacy & Telemetry',
      title: 'Diagnostic Data Level',
      description: 'Controls optional diagnostic data submitted to Microsoft. Required (1) is the minimum supported level on Pro.',
      risk: 'Caution',
      requiresAdmin: true,
      policyManaged: true,
      policyWarning: 'Managed Enterprise/Domain GPO may override AllowTelemetry on joined workstations.',
      registryHive: 'HKLM',
      registryPath: 'SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection',
      valueName: 'AllowTelemetry',
      valueType: 'REG_DWORD',
      defaultValue: 3,
      recommendedValue: 1,
      currentValue: 3,
      options: [
        { label: 'Full / Optional (3)', value: 3 },
        { label: 'Required Only (1)', value: 1 },
      ],
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection' -Name 'AllowTelemetry' -Type DWord -Value ${val}`,
    },
    {
      id: 'privacy-advertising-id',
      category: 'Privacy & Telemetry',
      title: 'Advertising ID for Personalized Apps',
      description: 'Disables per-user advertising identifier shared with Windows Store apps.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo',
      valueName: 'Enabled',
      valueType: 'REG_DWORD',
      defaultValue: 1,
      recommendedValue: 0,
      currentValue: 1,
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name 'Enabled' -Type DWord -Value ${val ? 1 : 0}`,
    },
    {
      id: 'privacy-bing-search',
      category: 'Privacy & Telemetry',
      title: 'Start Menu Web Search Suggestions',
      description: 'Keeps Windows Search strictly local to files, settings, and installed applications.',
      risk: 'Safe',
      requiresAdmin: false,
      registryHive: 'HKCU',
      registryPath: 'Software\\Policies\\Microsoft\\Windows\\Explorer',
      valueName: 'DisableSearchBoxSuggestions',
      valueType: 'REG_DWORD',
      defaultValue: 0,
      recommendedValue: 1,
      currentValue: 0,
      powershellPreview: (val) =>
        `Set-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Name 'DisableSearchBoxSuggestions' -Type DWord -Value ${val}`,
    },
  ];
}

export interface DryRunChange {
  tweakId: string;
  title: string;
  category: string;
  requiresAdmin: boolean;
  policyWarning?: string;
  before: string | number | boolean;
  after: string | number | boolean;
  registryTarget: string;
  command: string;
}

export function computeDryRunChanges(tweaks: ConfigTweak[]): DryRunChange[] {
  return tweaks
    .filter((t) => t.pendingValue !== undefined && t.pendingValue !== t.currentValue)
    .map((t) => {
      const next = t.pendingValue!;
      return {
        tweakId: t.id,
        title: t.title,
        category: t.category,
        requiresAdmin: t.requiresAdmin,
        policyWarning: t.policyWarning,
        before: t.currentValue,
        after: next,
        registryTarget: `${t.registryHive ?? 'SYSTEM'}\\${t.registryPath}\\${t.valueName}`,
        command: t.powershellPreview(next),
      };
    });
}

export function buildRegistryBackupFile(tweaks: ConfigTweak[], label: string): string {
  const lines: string[] = [
    'Windows Registry Editor Version 5.00',
    `; WinPulse Monitor & Configurator Backup Snapshot`,
    `; Label: ${label}`,
    `; Created: ${new Date().toISOString()}`,
    `; Watermark="${APP_WATERMARK}"`,
    '',
  ];

  for (const t of tweaks) {
    if (!t.registryHive) continue;
    const hiveFull = t.registryHive === 'HKLM' ? 'HKEY_LOCAL_MACHINE' : 'HKEY_CURRENT_USER';
    lines.push(`[${hiveFull}\\${t.registryPath}]`);
    if (t.valueType === 'REG_DWORD') {
      const num = typeof t.currentValue === 'boolean' ? (t.currentValue ? 1 : 0) : Number(t.currentValue);
      const hex = Math.max(0, num).toString(16).padStart(8, '0');
      lines.push(`"${t.valueName}"=dword:${hex}`);
    } else if (t.valueType === 'REG_SZ') {
      lines.push(`"${t.valueName}"="${String(t.currentValue)}"`);
    } else {
      lines.push(`; Startup state: ${String(t.currentValue)}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function createSnapshotFromTweaks(tweaks: ConfigTweak[], label: string): ConfigSnapshot {
  const values: Record<string, string | number | boolean> = {};
  for (const t of tweaks) {
    values[t.id] = t.currentValue;
  }
  const timestamp = new Date().toISOString();
  const shortId = `snap-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  return {
    id: shortId,
    label,
    createdAt: timestamp,
    watermark: APP_WATERMARK,
    restorePointName: `WinPulse_PreApply_${timestamp.slice(0, 19).replaceAll(':', '-')}`,
    values,
    regFileContent: buildRegistryBackupFile(tweaks, label),
  };
}

export function restoreTweaksFromSnapshot(
  tweaks: ConfigTweak[],
  snapshot: ConfigSnapshot
): ConfigTweak[] {
  return tweaks.map((t) => {
    const saved = snapshot.values[t.id];
    if (saved === undefined) return { ...t, pendingValue: undefined };
    return {
      ...t,
      currentValue: saved,
      pendingValue: undefined,
    };
  });
}

export function revertTweaksToDefault(tweaks: ConfigTweak[], selectedIds?: Set<string>): ConfigTweak[] {
  return tweaks.map((t) => {
    if (selectedIds && !selectedIds.has(t.id)) return t;
    return {
      ...t,
      currentValue: t.defaultValue,
      pendingValue: undefined,
    };
  });
}
