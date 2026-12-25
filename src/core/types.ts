export const APP_WATERMARK = 'RazifApps@Nasadef';

export type NavSection =
  | 'processes'
  | 'telemetry'
  | 'drivers'
  | 'audio'
  | 'network'
  | 'configurator'
  | 'solution'
  | 'architect';

export type ThemeMode = 'dark' | 'light';
export type SurfaceMaterial = 'mica' | 'acrylic';
export type PollingIntervalMs = 500 | 1000 | 2000 | 5000 | 0; // 0 = Paused

export type ProcessCategory = 'Apps' | 'Background' | 'Windows';
export type ProcessStatus = 'Running' | 'Suspended' | 'Not Responding';
export type PriorityClass =
  | 'Realtime'
  | 'High'
  | 'Above Normal'
  | 'Normal'
  | 'Below Normal'
  | 'Low';

export interface ProcessEntry {
  pid: number;
  ppid: number;
  name: string;
  description: string;
  category: ProcessCategory;
  status: ProcessStatus;
  cpuPercent: number;
  workingSetMb: number;
  privateBytesMb: number;
  diskReadMbs: number;
  diskWriteMbs: number;
  netSendMbps: number;
  netRecvMbps: number;
  gpuPercent: number;
  vramMb: number;
  powerMw: number;
  ecoQoS: boolean;
  priority: PriorityClass;
  threads: number;
  handles: number;
  user: string;
  elevated: boolean;
  protected: boolean;
  exePath: string;
  commandLine: string;
  startTime: string;
}

export interface ProcessTreeRow extends ProcessEntry {
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

export type ProcessSortKey =
  | 'name'
  | 'pid'
  | 'status'
  | 'cpuPercent'
  | 'workingSetMb'
  | 'diskTotal'
  | 'netTotal'
  | 'gpuPercent'
  | 'powerMw';

export type SortDirection = 'asc' | 'desc';

export interface HardwareCoreMetric {
  id: number;
  label: string;
  kind: 'P-Core' | 'E-Core';
  utilization: number;
  freqGhz: number;
}

export interface TelemetryFrame {
  timestamp: number;
  cpuTotal: number;
  cpuCores: HardwareCoreMetric[];
  memUsedGb: number;
  memTotalGb: number;
  memCachedGb: number;
  memCommittedGb: number;
  memAvailableGb: number;
  diskReadMbs: number;
  diskWriteMbs: number;
  diskActivePercent: number;
  netSendMbps: number;
  netRecvMbps: number;
  gpuPercent: number;
  gpuTempC: number;
  vramUsedGb: number;
  vramTotalGb: number;
  npuPercent: number;
  cpuTempC: number;
  packagePowerW: number;
  uptimeSeconds: number;
  totalThreads: number;
  totalHandles: number;
  powerState: string;
}

export type TweakCategory =
  | 'Power & Performance'
  | 'Startup & Background'
  | 'Visual & UX'
  | 'Privacy & Telemetry';

export interface ConfigTweak {
  id: string;
  category: TweakCategory;
  title: string;
  description: string;
  risk: 'Safe' | 'Moderate' | 'Caution';
  requiresAdmin: boolean;
  policyManaged?: boolean;
  policyWarning?: string;
  registryHive?: 'HKLM' | 'HKCU';
  registryPath: string;
  valueName: string;
  valueType: 'REG_DWORD' | 'REG_SZ' | 'POWERCFG' | 'STARTUP';
  defaultValue: string | number | boolean;
  recommendedValue: string | number | boolean;
  currentValue: string | number | boolean;
  pendingValue?: string | number | boolean;
  options?: Array<{ label: string; value: string | number | boolean }>;
  powershellPreview: (nextValue: string | number | boolean) => string;
}

export interface ConfigSnapshot {
  id: string;
  label: string;
  createdAt: string;
  watermark: string;
  restorePointName: string;
  values: Record<string, string | number | boolean>;
  regFileContent: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  target: string;
  before: string;
  after: string;
  elevation: 'Standard' | 'Administrator' | 'AccessDenied';
  status: 'Applied' | 'Reverted' | 'Blocked' | 'Snapshot' | 'Process Action' | 'SecurityGuard' | 'Network Repair';
  watermark: string;
}

export type DriverStatus = 'Up to Date' | 'Update Available' | 'Unsigned' | 'Warning';

export interface DriverComponent {
  id: string;
  deviceName: string;
  category: 'Processor' | 'Display' | 'Audio' | 'Network' | 'Storage' | 'Chipset' | 'NPU' | 'Bluetooth' | 'USB' | 'Firmware';
  provider: string;
  version: string;
  latestVersion: string;
  driverDate: string;
  infName: string;
  signed: boolean;
  hardwareId: string;
  status: DriverStatus;
}

export interface AudioSession {
  id: string;
  pid: number;
  processName: string;
  displayName: string;
  endpoint: string;
  volume: number; // 0..100
  muted: boolean;
  peakLeft: number; // 0..100
  peakRight: number; // 0..100
  sampleRateHz: number;
  bitDepth: number;
  exclusiveMode: boolean;
  latencyMs: number;
  active: boolean;
}

export interface NetworkSpeedSample {
  step: number;
  phase: 'ping' | 'download' | 'upload' | 'done';
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
}

export interface NetworkSpeedResult {
  testedAt: string;
  pingMs: number;
  jitterMs: number;
  downloadMbps: number;
  uploadMbps: number;
  packetLossPct: number;
  serverNode: string;
}

export interface NetworkBoostTweak {
  id: string;
  title: string;
  description: string;
  requiresAdmin: boolean;
  currentValue: string;
  recommendedValue: string;
  options: Array<{ label: string; value: string }>;
  powershellCommand: (val: string) => string;
}

export interface NetworkRepairStep {
  id: string;
  label: string;
  command: string;
  status: 'idle' | 'running' | 'ok' | 'warning';
  detail: string;
}

export interface SuperuserAuthState {
  loaded: boolean;
  envConfigured: boolean;
  claimed: boolean;
  authenticated: boolean;
  username: string | null;
  token: string | null;
}

export interface SolutionFile {
  path: string;
  name: string;
  folder: string;
  framework: 'Shared' | 'WinUI3' | 'WPF' | 'Root';
  language: 'csharp' | 'xml' | 'powershell' | 'markdown' | 'sln' | 'json';
  description: string;
  content: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  model?: string;
  attachmentName?: string;
  isError?: boolean;
}

export interface LiveNetworkInterface {
  name: string;
  rxBytes: number;
  txBytes: number;
  rxPackets: number;
  txPackets: number;
  rxErrs: number;
  txErrs: number;
  rxDrop: number;
  txDrop: number;
  rxMbps: number;
  txMbps: number;
  addresses: string[];
  internal: boolean;
}

export interface LiveHostInfo {
  hostname: string;
  platform: string;
  arch: string;
  release: string;
  kernelVersion: string;
  cpuVendor: string;
  cpuModel: string;
  cpuCount: number;
  cpuMhz: number;
  cacheKb: number;
  loadAvg: [number, number, number];
  nodeVersion: string;
}

export interface LiveCapabilities {
  gpuAvailable: boolean;
  npuAvailable: boolean;
  thermalAvailable: boolean;
  diskIoAvailable: boolean;
  audioDeviceCount: number;
  sourceLabel: string;
}

export interface LiveStorageInfo {
  mount: string;
  totalGb: number;
  usedGb: number;
  availableGb: number;
  usedPercent: number;
}

export interface LiveSnapshotResponse {
  timestamp: number;
  elapsedSeconds: number;
  host: LiveHostInfo;
  storage: LiveStorageInfo | null;
  frame: TelemetryFrame;
  networkInterfaces: LiveNetworkInterface[];
  processes: ProcessEntry[];
  capabilities: LiveCapabilities;
  watermark: string;
}

export interface LiveDeviceComponent {
  id: string;
  deviceName: string;
  category: DriverComponent['category'] | 'Kernel' | 'Memory' | 'Filesystem';
  provider: string;
  version: string;
  detail: string;
  status: 'Active' | 'Available' | 'Not Exposed' | 'Warning';
  source: string;
}

export interface LiveDevicesResponse {
  scannedAt: string;
  hostKernel: string;
  hostname: string;
  components: LiveDeviceComponent[];
  watermark: string;
}

export interface LiveAudioStatusResponse {
  checkedAt: string;
  platform: string;
  osAudioAvailable: boolean;
  cards: string[];
  note: string;
  watermark: string;
}

export interface LiveDiagnosticStep {
  id: string;
  label: string;
  command: string;
  status: 'idle' | 'running' | 'ok' | 'warning';
  detail: string;
  latencyMs?: number;
}

export interface LiveDiagnosticsResponse {
  checkedAt: string;
  steps: LiveDiagnosticStep[];
  interfaces: LiveNetworkInterface[];
  watermark: string;
}

