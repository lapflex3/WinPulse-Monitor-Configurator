import {
  APP_WATERMARK,
  type HardwareCoreMetric,
  type ProcessCategory,
  type ProcessEntry,
  type ProcessSortKey,
  type ProcessTreeRow,
  type SortDirection,
  type TelemetryFrame,
} from './types';

/**
 * Fixed-capacity ring buffer matching the C# TelemetryRingBuffer<T> pattern
 * so live telemetry streams avoid unbounded allocations.
 */
export class RingBuffer<T> {
  private readonly buffer: Array<T | undefined>;
  private head = 0;
  private count = 0;

  constructor(public readonly capacity: number) {
    if (capacity < 1) {
      throw new Error('RingBuffer capacity must be >= 1');
    }
    this.buffer = new Array<T | undefined>(capacity);
  }

  push(item: T): void {
    this.buffer[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count += 1;
    }
  }

  toArray(): T[] {
    const out: T[] = [];
    const start = this.count < this.capacity ? 0 : this.head;
    for (let i = 0; i < this.count; i += 1) {
      const val = this.buffer[(start + i) % this.capacity];
      if (val !== undefined) {
        out.push(val);
      }
    }
    return out;
  }

  get length(): number {
    return this.count;
  }

  latest(): T | undefined {
    if (this.count === 0) return undefined;
    const idx = (this.head - 1 + this.capacity) % this.capacity;
    return this.buffer[idx];
  }
}

/**
 * Exact Windows-style per-process delta CPU calculation.
 * Mirrors GetProcessTimes delta divided by (elapsed wall time * logical processor count).
 */
export function calculateProcessCpuDelta(
  prevTotalTimeMs: number,
  currTotalTimeMs: number,
  elapsedWallMs: number,
  logicalCoreCount: number
): number {
  if (elapsedWallMs <= 0 || logicalCoreCount <= 0) return 0;
  const delta = currTotalTimeMs - prevTotalTimeMs;
  if (delta <= 0) return 0;
  const pct = (delta / (elapsedWallMs * logicalCoreCount)) * 100;
  return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10;
}

/**
 * Deterministic pseudo-random helper for repeatable unit tests and smooth jitter.
 */
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createInitialProcesses(): ProcessEntry[] {
  const base: ProcessEntry[] = [
    {
      pid: 4, ppid: 0, name: 'System', description: 'NT Kernel & System', category: 'Windows',
      status: 'Running', cpuPercent: 1.2, workingSetMb: 42.4, privateBytesMb: 18.2,
      diskReadMbs: 1.4, diskWriteMbs: 2.1, netSendMbps: 0.0, netRecvMbps: 0.0,
      gpuPercent: 0, vramMb: 0, powerMw: 420, ecoQoS: false, priority: 'High',
      threads: 214, handles: 5120, user: 'SYSTEM', elevated: true, protected: true,
      exePath: 'C:\\Windows\\System32\\ntoskrnl.exe',
      commandLine: 'System', startTime: '08:12:04',
    },
    {
      pid: 1088, ppid: 4, name: 'wininit.exe', description: 'Windows Start-Up Application', category: 'Windows',
      status: 'Running', cpuPercent: 0.0, workingSetMb: 9.8, privateBytesMb: 4.1,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 12, ecoQoS: false, priority: 'High',
      threads: 4, handles: 192, user: 'SYSTEM', elevated: true, protected: true,
      exePath: 'C:\\Windows\\System32\\wininit.exe',
      commandLine: 'wininit.exe', startTime: '08:12:07',
    },
    {
      pid: 1184, ppid: 1088, name: 'services.exe', description: 'Services and Controller app', category: 'Windows',
      status: 'Running', cpuPercent: 0.3, workingSetMb: 18.6, privateBytesMb: 9.4,
      diskReadMbs: 0.1, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 84, ecoQoS: false, priority: 'High',
      threads: 11, handles: 882, user: 'SYSTEM', elevated: true, protected: true,
      exePath: 'C:\\Windows\\System32\\services.exe',
      commandLine: 'C:\\Windows\\system32\\services.exe', startTime: '08:12:07',
    },
    {
      pid: 1244, ppid: 1088, name: 'lsass.exe', description: 'Local Security Authority Process', category: 'Windows',
      status: 'Running', cpuPercent: 0.2, workingSetMb: 31.2, privateBytesMb: 17.5,
      diskReadMbs: 0.2, diskWriteMbs: 0.1, netSendMbps: 0.04, netRecvMbps: 0.03,
      gpuPercent: 0, vramMb: 0, powerMw: 95, ecoQoS: false, priority: 'Normal',
      threads: 18, handles: 1640, user: 'SYSTEM', elevated: true, protected: true,
      exePath: 'C:\\Windows\\System32\\lsass.exe',
      commandLine: 'C:\\Windows\\system32\\lsass.exe', startTime: '08:12:07',
    },
    {
      pid: 1420, ppid: 1184, name: 'svchost.exe', description: 'Host Process (DcomLaunch, PlugPlay)', category: 'Windows',
      status: 'Running', cpuPercent: 0.4, workingSetMb: 48.0, privateBytesMb: 22.8,
      diskReadMbs: 0.3, diskWriteMbs: 0.1, netSendMbps: 0.1, netRecvMbps: 0.2,
      gpuPercent: 0, vramMb: 0, powerMw: 130, ecoQoS: false, priority: 'Normal',
      threads: 34, handles: 2110, user: 'SYSTEM', elevated: true, protected: true,
      exePath: 'C:\\Windows\\System32\\svchost.exe',
      commandLine: 'C:\\Windows\\system32\\svchost.exe -k DcomLaunch -p', startTime: '08:12:08',
    },
    {
      pid: 1680, ppid: 1184, name: 'svchost.exe', description: 'Host Process (NetworkService)', category: 'Background',
      status: 'Running', cpuPercent: 0.6, workingSetMb: 39.4, privateBytesMb: 19.6,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 1.4, netRecvMbps: 2.8,
      gpuPercent: 0, vramMb: 0, powerMw: 160, ecoQoS: true, priority: 'Normal',
      threads: 21, handles: 980, user: 'NETWORK SERVICE', elevated: true, protected: false,
      exePath: 'C:\\Windows\\System32\\svchost.exe',
      commandLine: 'C:\\Windows\\system32\\svchost.exe -k NetworkService -p', startTime: '08:12:09',
    },
    {
      pid: 1844, ppid: 1184, name: 'MsMpEng.exe', description: 'Microsoft Defender Antivirus Service', category: 'Background',
      status: 'Running', cpuPercent: 2.1, workingSetMb: 312.5, privateBytesMb: 284.0,
      diskReadMbs: 8.4, diskWriteMbs: 1.2, netSendMbps: 0.05, netRecvMbps: 0.09,
      gpuPercent: 0, vramMb: 0, powerMw: 780, ecoQoS: false, priority: 'Normal',
      threads: 58, handles: 1520, user: 'SYSTEM', elevated: true, protected: true,
      exePath: 'C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MsMpEng.exe',
      commandLine: '"C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MsMpEng.exe"', startTime: '08:12:11',
    },
    {
      pid: 2048, ppid: 1420, name: 'dwm.exe', description: 'Desktop Window Manager', category: 'Windows',
      status: 'Running', cpuPercent: 3.4, workingSetMb: 196.4, privateBytesMb: 142.8,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 11.6, vramMb: 620, powerMw: 1620, ecoQoS: false, priority: 'High',
      threads: 31, handles: 1890, user: 'DWM-1', elevated: true, protected: true,
      exePath: 'C:\\Windows\\System32\\dwm.exe',
      commandLine: '"dwm.exe"', startTime: '08:12:14',
    },
    {
      pid: 2496, ppid: 1420, name: 'WmiPrvSE.exe', description: 'WMI Provider Host', category: 'Background',
      status: 'Running', cpuPercent: 0.5, workingSetMb: 28.1, privateBytesMb: 14.3,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 140, ecoQoS: true, priority: 'Normal',
      threads: 14, handles: 440, user: 'NETWORK SERVICE', elevated: true, protected: false,
      exePath: 'C:\\Windows\\System32\\wbem\\WmiPrvSE.exe',
      commandLine: 'C:\\Windows\\system32\\wbem\\wmiprvse.exe -secured', startTime: '08:12:18',
    },
    {
      pid: 3120, ppid: 1184, name: 'audiodg.exe', description: 'Windows Audio Device Graph Isolation', category: 'Windows',
      status: 'Running', cpuPercent: 0.2, workingSetMb: 24.5, privateBytesMb: 12.1,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 90, ecoQoS: false, priority: 'Above Normal',
      threads: 9, handles: 274, user: 'LOCAL SERVICE', elevated: true, protected: false,
      exePath: 'C:\\Windows\\System32\\audiodg.exe',
      commandLine: 'C:\\WINDOWS\\system32\\AUDIODG.EXE 0x2a8', startTime: '08:12:22',
    },
    {
      pid: 4100, ppid: 1088, name: 'explorer.exe', description: 'Windows Explorer', category: 'Windows',
      status: 'Running', cpuPercent: 1.8, workingSetMb: 248.6, privateBytesMb: 189.2,
      diskReadMbs: 1.1, diskWriteMbs: 0.4, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 2.3, vramMb: 148, powerMw: 840, ecoQoS: false, priority: 'Normal',
      threads: 78, handles: 3820, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Windows\\explorer.exe',
      commandLine: 'C:\\WINDOWS\\Explorer.EXE', startTime: '08:12:30',
    },
    {
      pid: 4512, ppid: 4100, name: 'StartMenuExperienceHost.exe', description: 'Windows Start Menu Host', category: 'Background',
      status: 'Suspended', cpuPercent: 0.0, workingSetMb: 94.2, privateBytesMb: 61.5,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 42, powerMw: 0, ecoQoS: true, priority: 'Normal',
      threads: 16, handles: 690, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Windows\\SystemApps\\Microsoft.Windows.StartMenuExperienceHost_cw5n1h2txyewy\\StartMenuExperienceHost.exe',
      commandLine: '"StartMenuExperienceHost.exe" -ServerName:App.AppXywbrabmsek0gm3tkwpr5kwzbs55tkqay.mca', startTime: '08:12:35',
    },
    {
      pid: 4820, ppid: 4100, name: 'SearchHost.exe', description: 'Windows Search Indexer UI', category: 'Background',
      status: 'Running', cpuPercent: 0.2, workingSetMb: 112.8, privateBytesMb: 74.0,
      diskReadMbs: 0.5, diskWriteMbs: 0.1, netSendMbps: 0.02, netRecvMbps: 0.06,
      gpuPercent: 0.1, vramMb: 38, powerMw: 115, ecoQoS: true, priority: 'Below Normal',
      threads: 22, handles: 810, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Windows\\SystemApps\\MicrosoftWindows.Client.CBS\\SearchHost.exe',
      commandLine: '"SearchHost.exe" -ServerName:CortanaUI.AppX8z9r6jm96hw4bsbneegw0kyxx296wr9t.mca', startTime: '08:12:38',
    },
    {
      pid: 5190, ppid: 4100, name: 'devenv.exe', description: 'Microsoft Visual Studio 2022', category: 'Apps',
      status: 'Running', cpuPercent: 8.7, workingSetMb: 1486.2, privateBytesMb: 1320.5,
      diskReadMbs: 14.2, diskWriteMbs: 6.8, netSendMbps: 0.3, netRecvMbps: 0.8,
      gpuPercent: 3.1, vramMb: 312, powerMw: 3250, ecoQoS: false, priority: 'Normal',
      threads: 142, handles: 4410, user: 'WORKSTATION\\Razif', elevated: true, protected: false,
      exePath: 'C:\\Program Files\\Microsoft Visual Studio\\2022\\Professional\\Common7\\IDE\\devenv.exe',
      commandLine: '"devenv.exe" "D:\\Src\\WinPulse\\WinPulse.sln"', startTime: '08:14:10',
    },
    {
      pid: 5312, ppid: 5190, name: 'ServiceHub.RoslynCodeAnalysisService.exe', description: 'C# Roslyn Code Analysis Host', category: 'Background',
      status: 'Running', cpuPercent: 4.5, workingSetMb: 684.0, privateBytesMb: 642.1,
      diskReadMbs: 2.6, diskWriteMbs: 0.4, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 1480, ecoQoS: false, priority: 'Normal',
      threads: 48, handles: 1120, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\Microsoft Visual Studio\\2022\\Professional\\Common7\\ServiceHub\\Hosts\\ServiceHub.RoslynCodeAnalysisService.exe',
      commandLine: 'ServiceHub.RoslynCodeAnalysisService.exe --pipe RoslynAnalysis', startTime: '08:14:18',
    },
    {
      pid: 5488, ppid: 5190, name: 'MSBuild.exe', description: 'Microsoft Build Engine Worker', category: 'Background',
      status: 'Running', cpuPercent: 6.2, workingSetMb: 292.8, privateBytesMb: 265.4,
      diskReadMbs: 11.5, diskWriteMbs: 9.2, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 2140, ecoQoS: false, priority: 'Below Normal',
      threads: 26, handles: 740, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\Microsoft Visual Studio\\2022\\Professional\\MSBuild\\Current\\Bin\\amd64\\MSBuild.exe',
      commandLine: 'MSBuild.exe /nologo /nodemode:1 /nodeReuse:true', startTime: '08:19:02',
    },
    {
      pid: 6204, ppid: 4100, name: 'chrome.exe', description: 'Google Chrome (Browser Main)', category: 'Apps',
      status: 'Running', cpuPercent: 3.9, workingSetMb: 542.4, privateBytesMb: 468.0,
      diskReadMbs: 3.2, diskWriteMbs: 1.9, netSendMbps: 2.1, netRecvMbps: 18.4,
      gpuPercent: 4.8, vramMb: 412, powerMw: 1820, ecoQoS: false, priority: 'Normal',
      threads: 52, handles: 2214, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      commandLine: '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --profile-directory=Default', startTime: '08:15:44',
    },
    {
      pid: 6288, ppid: 6204, name: 'chrome.exe', description: 'Chrome Renderer (Docs & GitHub)', category: 'Apps',
      status: 'Running', cpuPercent: 2.4, workingSetMb: 384.6, privateBytesMb: 356.2,
      diskReadMbs: 0.4, diskWriteMbs: 0.2, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 1.2, vramMb: 120, powerMw: 720, ecoQoS: true, priority: 'Normal',
      threads: 21, handles: 432, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      commandLine: '"chrome.exe" --type=renderer --enable-webgl --lang=en-US', startTime: '08:15:52',
    },
    {
      pid: 6340, ppid: 6204, name: 'chrome.exe', description: 'Chrome GPU Process', category: 'Apps',
      status: 'Running', cpuPercent: 1.7, workingSetMb: 268.2, privateBytesMb: 212.5,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 7.4, vramMb: 540, powerMw: 1120, ecoQoS: false, priority: 'Above Normal',
      threads: 28, handles: 940, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      commandLine: '"chrome.exe" --type=gpu-process --use-angle=d3d11', startTime: '08:15:45',
    },
    {
      pid: 7020, ppid: 4100, name: 'WinPulse.App.exe', description: 'WinPulse Monitor & Configurator (Self)', category: 'Apps',
      status: 'Running', cpuPercent: 0.4, workingSetMb: 64.2, privateBytesMb: 48.8,
      diskReadMbs: 0.0, diskWriteMbs: 0.1, netSendMbps: 0.0, netRecvMbps: 0.0,
      gpuPercent: 0.8, vramMb: 74, powerMw: 185, ecoQoS: false, priority: 'Above Normal',
      threads: 14, handles: 512, user: 'WORKSTATION\\Razif', elevated: true, protected: false,
      exePath: 'C:\\Program Files\\RazifApps\\WinPulse\\WinPulse.App.exe',
      commandLine: '"C:\\Program Files\\RazifApps\\WinPulse\\WinPulse.App.exe" --watermark=RazifApps@Nasadef', startTime: '09:01:12',
    },
    {
      pid: 7316, ppid: 4100, name: 'WindowsTerminal.exe', description: 'Windows Terminal (PowerShell 7)', category: 'Apps',
      status: 'Running', cpuPercent: 0.8, workingSetMb: 118.4, privateBytesMb: 86.2,
      diskReadMbs: 0.2, diskWriteMbs: 0.1, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 1.5, vramMb: 92, powerMw: 340, ecoQoS: false, priority: 'Normal',
      threads: 22, handles: 740, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\WindowsApps\\Microsoft.WindowsTerminal\\WindowsTerminal.exe',
      commandLine: '"WindowsTerminal.exe" -p "PowerShell"', startTime: '08:25:10',
    },
    {
      pid: 7408, ppid: 7316, name: 'pwsh.exe', description: 'PowerShell 7.4 Automation Shell', category: 'Apps',
      status: 'Running', cpuPercent: 0.3, workingSetMb: 96.5, privateBytesMb: 78.4,
      diskReadMbs: 0.6, diskWriteMbs: 0.2, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 110, ecoQoS: false, priority: 'Normal',
      threads: 15, handles: 518, user: 'WORKSTATION\\Razif', elevated: true, protected: false,
      exePath: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
      commandLine: '"pwsh.exe" -NoProfile -ExecutionPolicy Bypass -File .\\build.ps1', startTime: '08:25:12',
    },
    {
      pid: 8140, ppid: 4100, name: 'OneDrive.exe', description: 'Microsoft OneDrive Sync Client', category: 'Background',
      status: 'Running', cpuPercent: 0.6, workingSetMb: 142.8, privateBytesMb: 108.4,
      diskReadMbs: 1.8, diskWriteMbs: 0.6, netSendMbps: 4.2, netRecvMbps: 1.1,
      gpuPercent: 0, vramMb: 0, powerMw: 290, ecoQoS: true, priority: 'Below Normal',
      threads: 29, handles: 1105, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe',
      commandLine: '"OneDrive.exe" /background', startTime: '08:13:02',
    },
    {
      pid: 8492, ppid: 4100, name: 'LegacyReportTool.exe', description: 'Win32 Legacy Telemetry Reporter', category: 'Apps',
      status: 'Not Responding', cpuPercent: 1.9, workingSetMb: 184.0, privateBytesMb: 162.5,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 540, ecoQoS: false, priority: 'Normal',
      threads: 6, handles: 288, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Tools\\Legacy\\LegacyReportTool.exe',
      commandLine: '"C:\\Tools\\Legacy\\LegacyReportTool.exe" --sync-hourly', startTime: '08:40:15',
    },
    {
      pid: 8820, ppid: 4100, name: 'ms-teams.exe', description: 'Microsoft Teams (Work or School)', category: 'Apps',
      status: 'Running', cpuPercent: 1.4, workingSetMb: 318.2, privateBytesMb: 264.0,
      diskReadMbs: 0.3, diskWriteMbs: 0.2, netSendMbps: 0.8, netRecvMbps: 1.6,
      gpuPercent: 0.9, vramMb: 110, powerMw: 610, ecoQoS: true, priority: 'Normal',
      threads: 44, handles: 1490, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\WindowsApps\\MSTeams\\ms-teams.exe',
      commandLine: '"ms-teams.exe" --system-initiated', startTime: '08:13:20',
    },
    {
      pid: 9104, ppid: 1184, name: 'wslservice.exe', description: 'Windows Subsystem for Linux Service', category: 'Background',
      status: 'Running', cpuPercent: 0.1, workingSetMb: 34.8, privateBytesMb: 18.2,
      diskReadMbs: 0.1, diskWriteMbs: 0.1, netSendMbps: 0.05, netRecvMbps: 0.02,
      gpuPercent: 0, vramMb: 0, powerMw: 45, ecoQoS: true, priority: 'Normal',
      threads: 12, handles: 380, user: 'SYSTEM', elevated: true, protected: false,
      exePath: 'C:\\Program Files\\WSL\\wslservice.exe',
      commandLine: '"C:\\Program Files\\WSL\\wslservice.exe"', startTime: '08:12:40',
    },
    {
      pid: 9420, ppid: 1184, name: 'NVDisplay.Container.exe', description: 'NVIDIA Display Container LS', category: 'Background',
      status: 'Running', cpuPercent: 0.2, workingSetMb: 56.4, privateBytesMb: 38.0,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0.4, vramMb: 28, powerMw: 105, ecoQoS: false, priority: 'Normal',
      threads: 18, handles: 620, user: 'SYSTEM', elevated: true, protected: false,
      exePath: 'C:\\Windows\\System32\\DriverStore\\FileRepository\\nv_dispi\\NVDisplay.Container.exe',
      commandLine: 'NVDisplay.Container.exe -s NVDisplay.ContainerLocalSystem', startTime: '08:12:12',
    },
    {
      pid: 9650, ppid: 4100, name: 'WindowsPackageManagerServer.exe', description: 'Winget Package Manager Host', category: 'Background',
      status: 'Suspended', cpuPercent: 0.0, workingSetMb: 42.1, privateBytesMb: 28.9,
      diskReadMbs: 0, diskWriteMbs: 0, netSendMbps: 0, netRecvMbps: 0,
      gpuPercent: 0, vramMb: 0, powerMw: 0, ecoQoS: true, priority: 'Below Normal',
      threads: 8, handles: 264, user: 'WORKSTATION\\Razif', elevated: false, protected: false,
      exePath: 'C:\\Program Files\\WindowsApps\\Microsoft.DesktopAppInstaller\\WindowsPackageManagerServer.exe',
      commandLine: '"WindowsPackageManagerServer.exe" -Embedding', startTime: '08:30:01',
    },
  ];

  return base;
}

export function tickProcesses(prev: ProcessEntry[], tick: number): ProcessEntry[] {
  return prev.map((proc, idx) => {
    if (proc.status === 'Suspended') {
      return {
        ...proc,
        cpuPercent: 0,
        diskReadMbs: 0,
        diskWriteMbs: 0,
        netSendMbps: 0,
        netRecvMbps: 0,
        gpuPercent: 0,
        powerMw: 0,
      };
    }

    const r1 = seededNoise(tick * 13 + idx * 7 + proc.pid);
    const r2 = seededNoise(tick * 29 + idx * 11 + 3);
    const ecoFactor = proc.ecoQoS ? 0.65 : 1.0;

    const cpuDrift = (r1 - 0.48) * (proc.cpuPercent > 2 ? 1.8 : 0.45);
    const nextCpu = Math.round(Math.max(0.0, Math.min(48.0, (proc.cpuPercent + cpuDrift) * (proc.ecoQoS ? 0.96 : 1.0))) * 10) / 10;

    const memDrift = (r2 - 0.5) * (proc.workingSetMb > 250 ? 6.5 : 0.8);
    const nextWs = Math.round(Math.max(6.0, proc.workingSetMb + memDrift) * 10) / 10;
    const nextPriv = Math.round(Math.max(3.0, proc.privateBytesMb + memDrift * 0.6) * 10) / 10;

    const nextDiskRead = proc.diskReadMbs > 0 || r1 > 0.85
      ? Math.round(Math.max(0, proc.diskReadMbs + (r2 - 0.48) * 2.4) * 10) / 10
      : 0;
    const nextDiskWrite = proc.diskWriteMbs > 0 || r2 > 0.88
      ? Math.round(Math.max(0, proc.diskWriteMbs + (r1 - 0.48) * 1.4) * 10) / 10
      : 0;

    const nextNetSend = proc.netSendMbps > 0 || proc.pid === 6204
      ? Math.round(Math.max(0, proc.netSendMbps + (r1 - 0.48) * 1.1) * 100) / 100
      : 0;
    const nextNetRecv = proc.netRecvMbps > 0 || proc.pid === 6204
      ? Math.round(Math.max(0, proc.netRecvMbps + (r2 - 0.46) * 3.2) * 100) / 100
      : 0;

    const nextGpu = proc.gpuPercent > 0
      ? Math.round(Math.max(0, Math.min(95, proc.gpuPercent + (r1 - 0.5) * 2.8)) * 10) / 10
      : 0;

    const nextPower = Math.round(
      Math.max(10, (nextCpu * 320 + nextGpu * 110 + nextDiskRead * 14) * ecoFactor)
    );

    return {
      ...proc,
      cpuPercent: proc.pid === 7020 ? Math.min(1.1, Math.max(0.2, nextCpu)) : nextCpu,
      workingSetMb: nextWs,
      privateBytesMb: nextPriv,
      diskReadMbs: nextDiskRead,
      diskWriteMbs: nextDiskWrite,
      netSendMbps: nextNetSend,
      netRecvMbps: nextNetRecv,
      gpuPercent: nextGpu,
      powerMw: nextPower,
    };
  });
}

export function buildTelemetryFrame(
  processes: ProcessEntry[],
  tick: number,
  prevUptimeSeconds: number,
  powerMode: string
): TelemetryFrame {
  const sumCpu = processes.reduce((acc, p) => acc + p.cpuPercent, 0);
  const cpuTotal = Math.round(Math.min(100, Math.max(1.5, sumCpu * 0.55 + seededNoise(tick * 5) * 2.8)) * 10) / 10;

  // Hybrid CPU layout: 6 P-Cores + 8 E-Cores (14 cores modeled cleanly)
  const cpuCores: HardwareCoreMetric[] = Array.from({ length: 14 }, (_, i) => {
    const isPCore = i < 6;
    const weight = isPCore ? 1.25 : 0.72;
    const noise = (seededNoise(tick * 17 + i * 31) - 0.35) * (isPCore ? 26 : 16);
    const utilization = Math.round(Math.min(100, Math.max(1, cpuTotal * weight + noise)) * 10) / 10;
    const baseGhz = isPCore ? 3.8 : 2.6;
    const boostGhz = isPCore ? 1.6 : 1.0;
    const freqGhz = Math.round((baseGhz + (utilization / 100) * boostGhz) * 100) / 100;
    return {
      id: i,
      label: isPCore ? `P${i}` : `E${i - 6}`,
      kind: isPCore ? 'P-Core' : 'E-Core',
      utilization,
      freqGhz,
    };
  });

  const memTotalGb = 32.0;
  const rawProcessGb = processes.reduce((acc, p) => acc + p.workingSetMb, 0) / 1024;
  const memUsedGb = Math.round(Math.min(memTotalGb - 1.5, Math.max(8.2, rawProcessGb * 1.48 + 4.8)) * 100) / 100;
  const memCachedGb = Math.round((4.1 + seededNoise(tick * 19) * 0.4) * 100) / 100;
  const memCommittedGb = Math.round((memUsedGb + 3.45) * 100) / 100;
  const memAvailableGb = Math.round(Math.max(0.5, memTotalGb - memUsedGb) * 100) / 100;

  const diskReadMbs = Math.round(processes.reduce((acc, p) => acc + p.diskReadMbs, 0) * 10) / 10;
  const diskWriteMbs = Math.round(processes.reduce((acc, p) => acc + p.diskWriteMbs, 0) * 10) / 10;
  const diskActivePercent = Math.round(Math.min(100, Math.max(1, (diskReadMbs + diskWriteMbs) * 0.85)) * 10) / 10;

  const netSendMbps = Math.round(processes.reduce((acc, p) => acc + p.netSendMbps, 0) * 100) / 100;
  const netRecvMbps = Math.round(processes.reduce((acc, p) => acc + p.netRecvMbps, 0) * 100) / 100;

  const gpuPercent = Math.round(
    Math.min(100, Math.max(2, processes.reduce((acc, p) => acc + p.gpuPercent, 0) * 0.72 + seededNoise(tick * 37) * 4)) * 10
  ) / 10;
  const vramUsedGb = Math.round(
    Math.min(16, Math.max(1.2, processes.reduce((acc, p) => acc + p.vramMb, 0) / 1024 + 0.6)) * 100
  ) / 100;

  const npuPercent = Math.round(Math.min(100, Math.max(0.5, 4.2 + seededNoise(tick * 41) * 7.5)) * 10) / 10;
  const cpuTempC = Math.round(46 + cpuTotal * 0.42 + seededNoise(tick * 23) * 2.5);
  const gpuTempC = Math.round(41 + gpuPercent * 0.36 + seededNoise(tick * 43) * 2);
  const packagePowerW = Math.round((14.2 + cpuTotal * 0.68 + gpuPercent * 0.55) * 10) / 10;

  const totalThreads = processes.reduce((acc, p) => acc + p.threads, 0) + 1840;
  const totalHandles = processes.reduce((acc, p) => acc + p.handles, 0) + 41200;

  return {
    timestamp: Date.now(),
    cpuTotal,
    cpuCores,
    memUsedGb,
    memTotalGb,
    memCachedGb,
    memCommittedGb,
    memAvailableGb,
    diskReadMbs,
    diskWriteMbs,
    diskActivePercent,
    netSendMbps,
    netRecvMbps,
    gpuPercent,
    gpuTempC,
    vramUsedGb,
    vramTotalGb: 16.0,
    npuPercent,
    cpuTempC,
    packagePowerW,
    uptimeSeconds: prevUptimeSeconds,
    totalThreads,
    totalHandles,
    powerState: powerMode,
  };
}

export function filterAndSortProcesses(
  processes: ProcessEntry[],
  search: string,
  category: 'All' | ProcessCategory,
  sortKey: ProcessSortKey,
  sortDir: SortDirection
): ProcessEntry[] {
  const q = search.trim().toLowerCase();
  const filtered = processes.filter((p) => {
    if (category !== 'All' && p.category !== category) return false;
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      String(p.pid).includes(q) ||
      p.exePath.toLowerCase().includes(q) ||
      p.commandLine.toLowerCase().includes(q)
    );
  });

  const multiplier = sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    switch (sortKey) {
      case 'name':
        return a.name.localeCompare(b.name) * multiplier;
      case 'status':
        return a.status.localeCompare(b.status) * multiplier;
      case 'pid':
        return (a.pid - b.pid) * multiplier;
      case 'cpuPercent':
        return (a.cpuPercent - b.cpuPercent) * multiplier;
      case 'workingSetMb':
        return (a.workingSetMb - b.workingSetMb) * multiplier;
      case 'diskTotal':
        return (a.diskReadMbs + a.diskWriteMbs - (b.diskReadMbs + b.diskWriteMbs)) * multiplier;
      case 'netTotal':
        return (a.netSendMbps + a.netRecvMbps - (b.netSendMbps + b.netRecvMbps)) * multiplier;
      case 'gpuPercent':
        return (a.gpuPercent - b.gpuPercent) * multiplier;
      case 'powerMw':
        return (a.powerMw - b.powerMw) * multiplier;
      default:
        return 0;
    }
  });
}

export function buildProcessTreeRows(
  processes: ProcessEntry[],
  collapsedPids: Set<number>
): ProcessTreeRow[] {
  const byPid = new Map<number, ProcessEntry>();
  const childrenMap = new Map<number, ProcessEntry[]>();

  for (const p of processes) {
    byPid.set(p.pid, p);
  }
  for (const p of processes) {
    const parentExists = p.ppid !== p.pid && byPid.has(p.ppid);
    const key = parentExists ? p.ppid : -1;
    const list = childrenMap.get(key) ?? [];
    list.push(p);
    childrenMap.set(key, list);
  }

  const rows: ProcessTreeRow[] = [];
  const visit = (node: ProcessEntry, depth: number) => {
    const kids = childrenMap.get(node.pid) ?? [];
    const isExpanded = !collapsedPids.has(node.pid);
    rows.push({
      ...node,
      depth,
      hasChildren: kids.length > 0,
      isExpanded,
    });
    if (isExpanded && kids.length > 0) {
      for (const child of kids) {
        visit(child, depth + 1);
      }
    }
  };

  const roots = childrenMap.get(-1) ?? [];
  for (const root of roots) {
    visit(root, 0);
  }
  return rows;
}

export function collectProcessTreePids(processes: ProcessEntry[], rootPid: number): number[] {
  const childrenMap = new Map<number, number[]>();
  for (const p of processes) {
    if (p.ppid !== p.pid) {
      const list = childrenMap.get(p.ppid) ?? [];
      list.push(p.pid);
      childrenMap.set(p.ppid, list);
    }
  }
  const result: number[] = [];
  const stack = [rootPid];
  const seen = new Set<number>();
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (seen.has(curr)) continue;
    seen.add(curr);
    result.push(curr);
    for (const child of childrenMap.get(curr) ?? []) {
      stack.push(child);
    }
  }
  return result;
}

export function formatProcessesToCsv(processes: ProcessEntry[]): string {
  const escape = (val: string | number | boolean) => `"${String(val).replaceAll('"', '""')}"`;
  const header = [
    'Watermark',
    'PID',
    'PPID',
    'Name',
    'Category',
    'Status',
    'CPU%',
    'WorkingSetMB',
    'PrivateBytesMB',
    'DiskReadMBs',
    'DiskWriteMBs',
    'NetSendMbps',
    'NetRecvMbps',
    'GPUPercent',
    'VRAM_MB',
    'Power_mW',
    'EcoQoS',
    'Priority',
    'ExePath',
    'CommandLine',
  ].join(',');

  const lines = processes.map((p) =>
    [
      APP_WATERMARK,
      p.pid,
      p.ppid,
      p.name,
      p.category,
      p.status,
      p.cpuPercent.toFixed(1),
      p.workingSetMb.toFixed(1),
      p.privateBytesMb.toFixed(1),
      p.diskReadMbs.toFixed(1),
      p.diskWriteMbs.toFixed(1),
      p.netSendMbps.toFixed(2),
      p.netRecvMbps.toFixed(2),
      p.gpuPercent.toFixed(1),
      p.vramMb,
      p.powerMw,
      p.ecoQoS,
      p.priority,
      p.exePath,
      p.commandLine,
    ]
      .map(escape)
      .join(',')
  );

  return [header, ...lines].join('\n');
}

export function formatProcessesToJson(processes: ProcessEntry[]): string {
  return JSON.stringify(
    {
      application: 'WinPulse Monitor & Configurator',
      watermark: APP_WATERMARK,
      exportedAt: new Date().toISOString(),
      processCount: processes.length,
      processes,
    },
    null,
    2
  );
}

export function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days}:${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}
