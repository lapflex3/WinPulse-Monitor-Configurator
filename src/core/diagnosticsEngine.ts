import {
  APP_WATERMARK,
  type AudioSession,
  type DriverComponent,
  type DriverStatus,
  type NetworkBoostTweak,
  type NetworkRepairStep,
  type NetworkSpeedResult,
  type NetworkSpeedSample,
} from './types';

function seeded(n: number): number {
  const x = Math.sin(n * 19.31 + 41.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Checks whether a process belongs to Windows Security / Tamper-Protected PPL.
 * Even under elevated or Superuser mode, destructive termination is blocked
 * so OS security guarantees are respected.
 */
export function isTamperProtectedSecurityProcess(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return (
    normalized === 'msmpeng.exe' ||
    normalized === 'securityhealthservice.exe' ||
    normalized === 'nissrv.exe' ||
    normalized === 'msseces.exe' ||
    normalized === 'wdfilter.sys'
  );
}

export function createInitialDrivers(): DriverComponent[] {
  return [
    {
      id: 'drv-cpu',
      deviceName: 'Intel Core Ultra 7 155H (14-Core Hybrid)',
      category: 'Processor',
      provider: 'Intel Corporation',
      version: '10.0.26100.1742',
      latestVersion: '10.0.26100.1742',
      driverDate: '2026-08-14',
      infName: 'cpu.inf',
      signed: true,
      hardwareId: 'ACPI\\GenuineIntel_-_Intel64',
      status: 'Up to Date',
    },
    {
      id: 'drv-gpu',
      deviceName: 'NVIDIA GeForce RTX 4070 Laptop GPU',
      category: 'Display',
      provider: 'NVIDIA',
      version: '32.0.15.6109',
      latestVersion: '32.0.15.6614',
      driverDate: '2026-09-02',
      infName: 'oem42.inf',
      signed: true,
      hardwareId: 'PCI\\VEN_10DE&DEV_2820',
      status: 'Update Available',
    },
    {
      id: 'drv-npu',
      deviceName: 'Intel AI Boost NPU Accelerator',
      category: 'NPU',
      provider: 'Intel Corporation',
      version: '32.0.100.2890',
      latestVersion: '32.0.100.3104',
      driverDate: '2026-07-21',
      infName: 'oem57.inf',
      signed: true,
      hardwareId: 'PCI\\VEN_8086&DEV_7D1D',
      status: 'Update Available',
    },
    {
      id: 'drv-audio',
      deviceName: 'Realtek High Definition Audio (SST)',
      category: 'Audio',
      provider: 'Realtek Semiconductor Corp.',
      version: '6.0.9712.1',
      latestVersion: '6.0.9712.1',
      driverDate: '2026-10-08',
      infName: 'oem18.inf',
      signed: true,
      hardwareId: 'INTELAUDIO\\FUNC_01&VEN_10EC',
      status: 'Up to Date',
    },
    {
      id: 'drv-wifi',
      deviceName: 'Intel Wi-Fi 7 BE200 320MHz',
      category: 'Network',
      provider: 'Intel Corporation',
      version: '23.80.1.3',
      latestVersion: '23.90.0.2',
      driverDate: '2026-08-29',
      infName: 'oem31.inf',
      signed: true,
      hardwareId: 'PCI\\VEN_8086&DEV_272B',
      status: 'Update Available',
    },
    {
      id: 'drv-eth',
      deviceName: 'Realtek PCIe 2.5GbE Family Controller',
      category: 'Network',
      provider: 'Realtek',
      version: '1125.19.610.2026',
      latestVersion: '1125.19.610.2026',
      driverDate: '2026-06-10',
      infName: 'oem22.inf',
      signed: true,
      hardwareId: 'PCI\\VEN_10EC&DEV_8125',
      status: 'Up to Date',
    },
    {
      id: 'drv-nvme',
      deviceName: 'Samsung NVMe SSD 990 PRO (2 TB)',
      category: 'Storage',
      provider: 'Microsoft / Samsung',
      version: '10.0.26100.1882',
      latestVersion: '10.0.26100.1882',
      driverDate: '2026-09-18',
      infName: 'stornvme.inf',
      signed: true,
      hardwareId: 'PCI\\VEN_144D&DEV_A80C',
      status: 'Up to Date',
    },
    {
      id: 'drv-bt',
      deviceName: 'Intel Wireless Bluetooth 5.4',
      category: 'Bluetooth',
      provider: 'Intel Corporation',
      version: '23.70.0.3',
      latestVersion: '23.70.0.3',
      driverDate: '2026-07-12',
      infName: 'oem29.inf',
      signed: true,
      hardwareId: 'USB\\VID_8087&PID_0036',
      status: 'Up to Date',
    },
    {
      id: 'drv-chipset',
      deviceName: 'Intel Management Engine Interface #1',
      category: 'Chipset',
      provider: 'Intel',
      version: '2422.6.3.0',
      latestVersion: '2435.6.11.0',
      driverDate: '2026-05-19',
      infName: 'oem09.inf',
      signed: true,
      hardwareId: 'PCI\\VEN_8086&DEV_7E70',
      status: 'Warning',
    },
    {
      id: 'drv-usb4',
      deviceName: 'USB4 Root Router & Thunderbolt 4 Controller',
      category: 'USB',
      provider: 'Microsoft',
      version: '10.0.26100.1742',
      latestVersion: '10.0.26100.1742',
      driverDate: '2026-08-01',
      infName: 'usb4hostrouter.inf',
      signed: true,
      hardwareId: 'PCI\\VEN_8086&DEV_7EC2',
      status: 'Up to Date',
    },
    {
      id: 'drv-legacy-usb',
      deviceName: 'Legacy Serial-to-USB Bridge Adapter',
      category: 'USB',
      provider: 'Third-Party Vendor',
      version: '1.4.2.0',
      latestVersion: '1.4.2.0',
      driverDate: '2023-11-04',
      infName: 'oem88.inf',
      signed: false,
      hardwareId: 'USB\\VID_1A86&PID_7523',
      status: 'Unsigned',
    },
    {
      id: 'drv-uefi',
      deviceName: 'System Firmware (UEFI 2.9 / TPM 2.0)',
      category: 'Firmware',
      provider: 'OEM System Board',
      version: '1.14.0',
      latestVersion: '1.14.0',
      driverDate: '2026-10-15',
      infName: 'firmware.inf',
      signed: true,
      hardwareId: 'UEFI\\RES_{WINPULSE-2026}',
      status: 'Up to Date',
    },
  ];
}

export function filterDrivers(
  drivers: DriverComponent[],
  search: string,
  statusFilter: 'All' | DriverStatus
): DriverComponent[] {
  const q = search.trim().toLowerCase();
  return drivers.filter((d) => {
    if (statusFilter !== 'All' && d.status !== statusFilter) return false;
    if (!q) return true;
    return (
      d.deviceName.toLowerCase().includes(q) ||
      d.provider.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      d.infName.toLowerCase().includes(q) ||
      d.hardwareId.toLowerCase().includes(q)
    );
  });
}

export function formatDriversToCsv(drivers: DriverComponent[]): string {
  const esc = (v: string | boolean) => `"${String(v).replaceAll('"', '""')}"`;
  const header = [
    'Watermark',
    'DeviceName',
    'Category',
    'Provider',
    'Version',
    'LatestVersion',
    'DriverDate',
    'INF',
    'Signed',
    'HardwareID',
    'Status',
  ].join(',');
  const rows = drivers.map((d) =>
    [
      APP_WATERMARK,
      d.deviceName,
      d.category,
      d.provider,
      d.version,
      d.latestVersion,
      d.driverDate,
      d.infName,
      d.signed,
      d.hardwareId,
      d.status,
    ]
      .map(esc)
      .join(',')
  );
  return [header, ...rows].join('\n');
}

export const DRIVER_SCAN_POWERSHELL = `# WinPulse Device & Driver Auto-Scan Script
# Watermark="${APP_WATERMARK}"
Get-CimInstance Win32_PnPSignedDriver |
  Where-Object { $_.DeviceName -ne $null } |
  Select-Object DeviceClass, DeviceName, Manufacturer, DriverVersion, DriverDate, InfName, IsSigned |
  Sort-Object DeviceClass, DeviceName |
  Export-Csv -Path "$PSScriptRoot\\WinPulse-DriverReport.csv" -NoTypeInformation -Encoding UTF8
Write-Host "Driver inventory saved to WinPulse-DriverReport.csv" -ForegroundColor Cyan`;

export const AUDIO_ENDPOINTS = [
  'Speakers (Realtek High Definition Audio)',
  'Headphones (Wireless BT 5.4 Low Latency)',
  'HDMI Output (NVIDIA High Definition Audio)',
  'Virtual Cable (WASAPI Loopback Monitor)',
];

export function createInitialAudioSessions(): AudioSession[] {
  return [
    {
      id: 'aud-chrome',
      pid: 6204,
      processName: 'chrome.exe',
      displayName: 'Google Chrome (Media Stream)',
      endpoint: AUDIO_ENDPOINTS[0],
      volume: 82,
      muted: false,
      peakLeft: 44,
      peakRight: 41,
      sampleRateHz: 48000,
      bitDepth: 24,
      exclusiveMode: false,
      latencyMs: 10.6,
      active: true,
    },
    {
      id: 'aud-teams',
      pid: 8820,
      processName: 'ms-teams.exe',
      displayName: 'Microsoft Teams (Voice Call)',
      endpoint: AUDIO_ENDPOINTS[0],
      volume: 90,
      muted: false,
      peakLeft: 28,
      peakRight: 27,
      sampleRateHz: 48000,
      bitDepth: 16,
      exclusiveMode: false,
      latencyMs: 12.0,
      active: true,
    },
    {
      id: 'aud-audiodg',
      pid: 3120,
      processName: 'audiodg.exe',
      displayName: 'Windows Audio Device Graph Isolation',
      endpoint: AUDIO_ENDPOINTS[0],
      volume: 100,
      muted: false,
      peakLeft: 52,
      peakRight: 49,
      sampleRateHz: 48000,
      bitDepth: 24,
      exclusiveMode: false,
      latencyMs: 3.2,
      active: true,
    },
    {
      id: 'aud-media',
      pid: 7612,
      processName: 'MediaPlayer.exe',
      displayName: 'Windows Media Player (FLAC)',
      endpoint: AUDIO_ENDPOINTS[1],
      volume: 68,
      muted: true,
      peakLeft: 0,
      peakRight: 0,
      sampleRateHz: 96000,
      bitDepth: 24,
      exclusiveMode: true,
      latencyMs: 4.8,
      active: false,
    },
    {
      id: 'aud-terminal',
      pid: 7316,
      processName: 'WindowsTerminal.exe',
      displayName: 'Windows Terminal (System Bell)',
      endpoint: AUDIO_ENDPOINTS[0],
      volume: 45,
      muted: false,
      peakLeft: 4,
      peakRight: 4,
      sampleRateHz: 48000,
      bitDepth: 16,
      exclusiveMode: false,
      latencyMs: 10.6,
      active: false,
    },
    {
      id: 'aud-winpulse',
      pid: 7020,
      processName: 'WinPulse.App.exe',
      displayName: 'WinPulse Alert Synthesizer',
      endpoint: AUDIO_ENDPOINTS[0],
      volume: 55,
      muted: false,
      peakLeft: 8,
      peakRight: 7,
      sampleRateHz: 48000,
      bitDepth: 24,
      exclusiveMode: false,
      latencyMs: 6.4,
      active: false,
    },
  ];
}

export function clampVolume(value: number): number {
  return Math.round(Math.max(0, Math.min(100, value)));
}

export function tickAudioSessions(sessions: AudioSession[], tick: number): AudioSession[] {
  return sessions.map((s, idx) => {
    if (s.muted || s.volume === 0) {
      return { ...s, peakLeft: 0, peakRight: 0, active: false };
    }
    const base = s.processName === 'chrome.exe' ? 58 : s.processName === 'ms-teams.exe' ? 38 : s.processName === 'audiodg.exe' ? 66 : 12;
    const waveL = seeded(tick * 7 + idx * 13);
    const waveR = seeded(tick * 11 + idx * 17 + 5);
    const scale = s.volume / 100;
    const peakLeft = Math.round(Math.min(100, Math.max(0, (base * 0.35 + waveL * base) * scale)));
    const peakRight = Math.round(Math.min(100, Math.max(0, (base * 0.35 + waveR * base) * scale)));
    return {
      ...s,
      peakLeft,
      peakRight,
      active: peakLeft > 12 || peakRight > 12,
    };
  });
}

export function createInitialNetworkBoostTweaks(): NetworkBoostTweak[] {
  return [
    {
      id: 'net-dns',
      title: 'DNS Resolver Profile',
      description: 'Switches IPv4 DNS to low-latency encrypted-capable resolvers or restores automatic DHCP.',
      requiresAdmin: true,
      currentValue: 'dhcp',
      recommendedValue: 'cloudflare',
      options: [
        { label: 'Automatic (DHCP)', value: 'dhcp' },
        { label: 'Cloudflare (1.1.1.1 / 1.0.0.1)', value: 'cloudflare' },
        { label: 'Google (8.8.8.8 / 8.8.4.4)', value: 'google' },
        { label: 'Quad9 (9.9.9.9)', value: 'quad9' },
      ],
      powershellCommand: (val) => {
        if (val === 'dhcp') return `Set-DnsClientServerAddress -InterfaceAlias "Wi-Fi" -ResetServerAddresses`;
        const map: Record<string, string> = {
          cloudflare: '@("1.1.1.1","1.0.0.1")',
          google: '@("8.8.8.8","8.8.4.4")',
          quad9: '@("9.9.9.9","149.112.112.112")',
        };
        return `Set-DnsClientServerAddress -InterfaceAlias "Wi-Fi" -ServerAddresses ${map[val] ?? map.cloudflare}`;
      },
    },
    {
      id: 'net-autotuning',
      title: 'TCP Receive Window Auto-Tuning',
      description: 'Keeps Windows scaling TCP receive buffers dynamically for high-bandwidth fiber links.',
      requiresAdmin: true,
      currentValue: 'normal',
      recommendedValue: 'normal',
      options: [
        { label: 'Normal (Recommended)', value: 'normal' },
        { label: 'Experimental (High Latency)', value: 'experimental' },
        { label: 'Disabled', value: 'disabled' },
      ],
      powershellCommand: (val) => `netsh int tcp set global autotuninglevel=${val}`,
    },
    {
      id: 'net-rsc',
      title: 'Receive Segment Coalescing (RSC)',
      description: 'Combines incoming TCP packets in the NIC driver to reduce CPU interrupts under heavy downloads.',
      requiresAdmin: true,
      currentValue: 'enabled',
      recommendedValue: 'enabled',
      options: [
        { label: 'Enabled', value: 'enabled' },
        { label: 'Disabled (Lower Jitter)', value: 'disabled' },
      ],
      powershellCommand: (val) => `netsh int tcp set global rsc=${val}`,
    },
    {
      id: 'net-eee',
      title: 'Adapter Energy-Efficient Ethernet (Power Saving)',
      description: 'Disabling sleep transitions on Ethernet/Wi-Fi adapters can stabilize ping spikes.',
      requiresAdmin: true,
      currentValue: 'enabled',
      recommendedValue: 'disabled',
      options: [
        { label: 'Enabled (Power Save)', value: 'enabled' },
        { label: 'Disabled (Low Latency)', value: 'disabled' },
      ],
      powershellCommand: (val) => `Set-NetAdapterAdvancedProperty -Name "*" -DisplayKeyword "Energy-Efficient Ethernet" -RegistryValue ${val === 'enabled' ? 1 : 0}`,
    },
  ];
}

export function createInitialNetworkRepairSteps(): NetworkRepairStep[] {
  return [
    {
      id: 'rep-dns',
      label: 'Flush DNS Resolver Cache',
      command: 'ipconfig /flushdns',
      status: 'idle',
      detail: 'Clears stale or corrupted hostname mappings.',
    },
    {
      id: 'rep-arp',
      label: 'Purge ARP Neighbor Cache',
      command: 'netsh interface ip delete arpcache',
      status: 'idle',
      detail: 'Forces fresh gateway MAC address resolution.',
    },
    {
      id: 'rep-dhcp',
      label: 'Verify DHCP Lease & Renewal',
      command: 'ipconfig /renew',
      status: 'idle',
      detail: 'Checks IPv4 lease health and default gateway reachability.',
    },
    {
      id: 'rep-winsock',
      label: 'Audit Winsock Catalog Integrity',
      command: 'netsh winsock show catalog',
      status: 'idle',
      detail: 'Detects broken layered service providers without rebooting.',
    },
    {
      id: 'rep-route',
      label: 'Check Gateway & DNS Reachability',
      command: 'Test-NetConnection 1.1.1.1 -Port 443',
      status: 'idle',
      detail: 'Verifies outbound HTTPS socket connectivity.',
    },
  ];
}

export function buildSpeedTestSample(step: number, totalSteps: number, boostFactor = 1.0): NetworkSpeedSample {
  const progress = Math.max(0, Math.min(1, step / Math.max(1, totalSteps)));
  if (progress < 0.16) {
    return {
      step,
      phase: 'ping',
      pingMs: Math.round((14 + seeded(step * 5) * 8) / boostFactor),
      downloadMbps: 0,
      uploadMbps: 0,
    };
  }
  if (progress < 0.6) {
    const t = (progress - 0.16) / 0.44;
    const curve = 1 - Math.exp(-4.2 * t);
    return {
      step,
      phase: 'download',
      pingMs: Math.round((12 + seeded(step * 7) * 5) / boostFactor),
      downloadMbps: Math.round((curve * 412 * boostFactor + seeded(step * 13) * 28) * 10) / 10,
      uploadMbps: 0,
    };
  }
  if (progress < 1) {
    const t = (progress - 0.6) / 0.4;
    const curve = 1 - Math.exp(-3.8 * t);
    return {
      step,
      phase: 'upload',
      pingMs: Math.round((13 + seeded(step * 9) * 5) / boostFactor),
      downloadMbps: Math.round((418 * boostFactor + seeded(step * 17) * 16) * 10) / 10,
      uploadMbps: Math.round((curve * 196 * boostFactor + seeded(step * 19) * 18) * 10) / 10,
    };
  }
  return {
    step,
    phase: 'done',
    pingMs: Math.round(12 / boostFactor),
    downloadMbps: Math.round(426 * boostFactor * 10) / 10,
    uploadMbps: Math.round(204 * boostFactor * 10) / 10,
  };
}

export function summarizeSpeedTest(samples: NetworkSpeedSample[], serverNode: string): NetworkSpeedResult {
  const dlSamples = samples.filter((s) => s.downloadMbps > 0).map((s) => s.downloadMbps);
  const ulSamples = samples.filter((s) => s.uploadMbps > 0).map((s) => s.uploadMbps);
  const pingSamples = samples.map((s) => s.pingMs).filter((p) => p > 0);
  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const minPing = pingSamples.length ? Math.min(...pingSamples) : 12;
  const maxPing = pingSamples.length ? Math.max(...pingSamples) : 18;
  return {
    testedAt: new Date().toISOString(),
    pingMs: Math.round(avg(pingSamples) * 10) / 10,
    jitterMs: Math.round((maxPing - minPing) * 0.45 * 10) / 10,
    downloadMbps: Math.round((dlSamples.length ? Math.max(...dlSamples) * 0.94 : 0) * 10) / 10,
    uploadMbps: Math.round((ulSamples.length ? Math.max(...ulSamples) * 0.93 : 0) * 10) / 10,
    packetLossPct: 0,
    serverNode,
  };
}
