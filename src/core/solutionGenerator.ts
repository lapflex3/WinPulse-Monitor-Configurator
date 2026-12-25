import { APP_WATERMARK, type SolutionFile } from './types';

export function buildSolutionFiles(): SolutionFile[] {
  return [
    {
      path: 'WinPulse.sln',
      name: 'WinPulse.sln',
      folder: '/',
      framework: 'Root',
      language: 'sln',
      description: 'Visual Studio 2022 Solution linking Core Engine, WinUI 3 Frontend, and Modern WPF Upgrade.',
      content: `Microsoft Visual Studio Solution File, Format Version 12.00
# Visual Studio Version 17
# WinPulse Monitor & Configurator — Watermark="${APP_WATERMARK}"
VisualStudioVersion = 17.10.35027.167
MinimumVisualStudioVersion = 10.0.40219.1
Project("{9A19103F-16F7-4668-BE54-9A1E7A4F7556}") = "WinPulse.Core", "src\\WinPulse.Core\\WinPulse.Core.csproj", "{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B01}"
EndProject
Project("{9A19103F-16F7-4668-BE54-9A1E7A4F7556}") = "WinPulse.WinUI3", "src\\WinPulse.WinUI3\\WinPulse.WinUI3.csproj", "{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B02}"
EndProject
Project("{9A19103F-16F7-4668-BE54-9A1E7A4F7556}") = "WinPulse.Wpf", "src\\WinPulse.Wpf\\WinPulse.Wpf.csproj", "{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B03}"
EndProject
Global
\tGlobalSection(SolutionConfigurationPlatforms) = preSolution
\t\tDebug|x64 = Debug|x64
\t\tRelease|x64 = Release|x64
\tEndGlobalSection
\tGlobalSection(ProjectConfigurationPlatforms) = postSolution
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B01}.Debug|x64.ActiveCfg = Debug|Any CPU
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B01}.Debug|x64.Build.0 = Debug|Any CPU
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B01}.Release|x64.ActiveCfg = Release|Any CPU
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B01}.Release|x64.Build.0 = Release|Any CPU
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B02}.Debug|x64.ActiveCfg = Debug|x64
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B02}.Debug|x64.Build.0 = Debug|x64
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B02}.Release|x64.ActiveCfg = Release|x64
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B02}.Release|x64.Build.0 = Release|x64
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B03}.Debug|x64.ActiveCfg = Debug|Any CPU
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B03}.Debug|x64.Build.0 = Debug|Any CPU
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B03}.Release|x64.ActiveCfg = Release|Any CPU
\t\t{B4F3B2E1-7A11-4F2C-9E3A-1D2E3F4A5B03}.Release|x64.Build.0 = Release|Any CPU
\tEndGlobalSection
\tGlobalSection(SolutionProperties) = preSolution
\t\tHideSolutionNode = FALSE
\tEndGlobalSection
EndGlobal
`,
    },
    {
      path: 'Directory.Build.props',
      name: 'Directory.Build.props',
      folder: '/',
      framework: 'Root',
      language: 'xml',
      description: 'Shared MSBuild metadata injecting the Watermark assembly attribute across all projects.',
      content: `<Project>
  <PropertyGroup>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <LangVersion>latest</LangVersion>
    <Company>RazifApps</Company>
    <Product>WinPulse Monitor &amp; Configurator</Product>
    <Watermark>${APP_WATERMARK}</Watermark>
    <Copyright>Copyright (c) 2026 ${APP_WATERMARK}</Copyright>
    <Deterministic>true</Deterministic>
    <AccelerateBuildsInVisualStudio>true</AccelerateBuildsInVisualStudio>
  </PropertyGroup>
  <ItemGroup>
    <AssemblyAttribute Include="System.Reflection.AssemblyMetadataAttribute">
      <_Parameter1>Watermark</_Parameter1>
      <_Parameter2>${APP_WATERMARK}</_Parameter2>
    </AssemblyAttribute>
  </ItemGroup>
</Project>
`,
    },
    {
      path: 'build.ps1',
      name: 'build.ps1',
      folder: '/',
      framework: 'Root',
      language: 'powershell',
      description: 'PowerShell 7 automation script for restore, build, test, and self-contained publish.',
      content: `<#
.SYNOPSIS
    Automated build and publish pipeline for WinPulse Monitor & Configurator.
    Watermark="${APP_WATERMARK}"
.PARAMETER Target
    WinUI3 | Wpf | All
.PARAMETER Configuration
    Debug | Release
#>
[CmdletBinding()]
param(
    [ValidateSet("All", "WinUI3", "Wpf")]
    [string]$Target = "All",
    [ValidateSet("Debug", "Release")]
    [string]$Configuration = "Release",
    [switch]$Publish
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Watermark = "${APP_WATERMARK}"
$Artifacts = Join-Path $Root "artifacts"

Write-Host "=== WinPulse Build Pipeline | Watermark=$Watermark ===" -ForegroundColor Cyan

# Ensure .NET 8 SDK is present
$dotnetVer = & dotnet --version
if (-not $dotnetVer) { throw ".NET 8 SDK not found on PATH." }
Write-Host "Using .NET SDK: $dotnetVer" -ForegroundColor Gray

# Restore solution
dotnet restore "$Root\\WinPulse.sln" --nologo

if ($Target -in @("All", "WinUI3")) {
    Write-Host "Building WinUI 3 (Windows App SDK)..." -ForegroundColor Green
    dotnet build "$Root\\src\\WinPulse.WinUI3\\WinPulse.WinUI3.csproj" -c $Configuration -p:Platform=x64 --no-restore
    if ($Publish) {
        dotnet publish "$Root\\src\\WinPulse.WinUI3\\WinPulse.WinUI3.csproj" \`
            -c $Configuration -r win-x64 --self-contained true \`
            -p:PublishSingleFile=false -p:WindowsAppSDKSelfContained=true \`
            -o "$Artifacts\\WinUI3-$Configuration"
    }
}

if ($Target -in @("All", "Wpf")) {
    Write-Host "Building Modern WPF Fluent Upgrade..." -ForegroundColor Green
    dotnet build "$Root\\src\\WinPulse.Wpf\\WinPulse.Wpf.csproj" -c $Configuration --no-restore
    if ($Publish) {
        dotnet publish "$Root\\src\\WinPulse.Wpf\\WinPulse.Wpf.csproj" \`
            -c $Configuration -r win-x64 --self-contained true \`
            -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true \`
            -o "$Artifacts\\Wpf-$Configuration"
    }
}

Write-Host "Build completed successfully. Artifacts: $Artifacts" -ForegroundColor Cyan
`,
    },
    {
      path: 'src/WinPulse.Core/WinPulse.Core.csproj',
      name: 'WinPulse.Core.csproj',
      folder: 'src/WinPulse.Core',
      framework: 'Shared',
      language: 'xml',
      description: 'Shared low-overhead telemetry, P/Invoke, MVVM ViewModel, and rollback engine library.',
      content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net8.0-windows10.0.19041.0</TargetFramework>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <RootNamespace>WinPulse.Core</RootNamespace>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="CommunityToolkit.Mvvm" Version="8.3.2" />
    <PackageReference Include="System.Management" Version="8.0.0" />
    <PackageReference Include="System.Diagnostics.PerformanceCounter" Version="8.0.0" />
  </ItemGroup>
</Project>
`,
    },
    {
      path: 'src/WinPulse.Core/Telemetry/TelemetryRingBuffer.cs',
      name: 'TelemetryRingBuffer.cs',
      folder: 'src/WinPulse.Core/Telemetry',
      framework: 'Shared',
      language: 'csharp',
      description: 'Allocation-free thread-safe ring buffer for 60 FPS CPU, RAM, Disk, Network, GPU, and NPU graphs.',
      content: `// Watermark="${APP_WATERMARK}"
namespace WinPulse.Core.Telemetry;

public sealed class TelemetryRingBuffer<T>
{
    private readonly T[] _buffer;
    private readonly object _gate = new();
    private int _head;
    private int _count;

    public int Capacity => _buffer.Length;

    public TelemetryRingBuffer(int capacity)
    {
        if (capacity < 1)
            throw new ArgumentOutOfRangeException(nameof(capacity), "Capacity must be >= 1.");
        _buffer = new T[capacity];
    }

    public void Push(T sample)
    {
        lock (_gate)
        {
            _buffer[_head] = sample;
            _head = (_head + 1) % _buffer.Length;
            if (_count < _buffer.Length) _count++;
        }
    }

    public int CopyTo(Span<T> destination)
    {
        lock (_gate)
        {
            var toCopy = Math.Min(_count, destination.Length);
            var start = (_head - toCopy + _buffer.Length) % _buffer.Length;
            for (var i = 0; i < toCopy; i++)
            {
                destination[i] = _buffer[(start + i) % _buffer.Length];
            }
            return toCopy;
        }
    }
}
`,
    },
    {
      path: 'src/WinPulse.Core/Native/NativeMethods.cs',
      name: 'NativeMethods.cs',
      folder: 'src/WinPulse.Core/Native',
      framework: 'Shared',
      language: 'csharp',
      description: 'Win32 P/Invoke declarations for EcoQoS Power Throttling, Suspend/Resume, and safe handle management.',
      content: `// Watermark="${APP_WATERMARK}"
using System.Runtime.InteropServices;

namespace WinPulse.Core.Native;

internal static partial class NativeMethods
{
    internal const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
    internal const uint PROCESS_SET_INFORMATION = 0x0200;
    internal const uint PROCESS_SUSPEND_RESUME = 0x0800;
    internal const uint PROCESS_TERMINATE = 0x0001;

    internal const int ProcessPowerThrottling = 4;
    internal const uint PROCESS_POWER_THROTTLING_CURRENT_VERSION = 1;
    internal const uint PROCESS_POWER_THROTTLING_EXECUTION_SPEED = 0x1;

    [StructLayout(LayoutKind.Sequential)]
    internal struct PROCESS_POWER_THROTTLING_STATE
    {
        public uint Version;
        public uint ControlMask;
        public uint StateMask;
    }

    [LibraryImport("kernel32.dll", SetLastError = true)]
    internal static partial IntPtr OpenProcess(
        uint desiredAccess,
        [MarshalAs(UnmanagedType.Bool)] bool inheritHandle,
        int processId);

    [LibraryImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool CloseHandle(IntPtr hObject);

    [LibraryImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool SetProcessInformation(
        IntPtr hProcess,
        int processInformationClass,
        ref PROCESS_POWER_THROTTLING_STATE processInformation,
        uint processInformationSize);

    [LibraryImport("ntdll.dll")]
    internal static partial int NtSuspendProcess(IntPtr processHandle);

    [LibraryImport("ntdll.dll")]
    internal static partial int NtResumeProcess(IntPtr processHandle);

    [LibraryImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    internal static partial bool GetProcessTimes(
        IntPtr hProcess,
        out long creationTime,
        out long exitTime,
        out long kernelTime,
        out long userTime);

    public static bool TrySetEcoQoS(int pid, bool enable, out string error)
    {
        error = string.Empty;
        var handle = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if (handle == IntPtr.Zero)
        {
            error = Marshal.GetLastWin32Error() == 5
                ? "AccessDenied: Run elevated helper for protected/SYSTEM processes."
                : $"OpenProcess failed (Win32 {Marshal.GetLastWin32Error()}).";
            return false;
        }

        try
        {
            var state = new PROCESS_POWER_THROTTLING_STATE
            {
                Version = PROCESS_POWER_THROTTLING_CURRENT_VERSION,
                ControlMask = PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
                StateMask = enable ? PROCESS_POWER_THROTTLING_EXECUTION_SPEED : 0u
            };
            var ok = SetProcessInformation(
                handle,
                ProcessPowerThrottling,
                ref state,
                (uint)Marshal.SizeOf<PROCESS_POWER_THROTTLING_STATE>());
            if (!ok) error = $"SetProcessInformation failed (Win32 {Marshal.GetLastWin32Error()}).";
            return ok;
        }
        finally
        {
            CloseHandle(handle);
        }
    }
}
`,
    },
    {
      path: 'src/WinPulse.Core/Services/ProcessMonitorService.cs',
      name: 'ProcessMonitorService.cs',
      folder: 'src/WinPulse.Core/Services',
      framework: 'Shared',
      language: 'csharp',
      description: 'Background PeriodicTimer polling engine with delta CPU%, string interning, and AccessDenied safety.',
      content: `// Watermark="${APP_WATERMARK}"
using System.Collections.Concurrent;
using System.Diagnostics;
using WinPulse.Core.Native;

namespace WinPulse.Core.Services;

public sealed record ProcessSnapshotItem(
    int Pid,
    string Name,
    double CpuPercent,
    double WorkingSetMb,
    double PrivateBytesMb,
    int Threads,
    int Handles,
    bool IsElevatedOrProtected,
    string? ExecutablePath
);

public sealed class ProcessMonitorService : IAsyncDisposable
{
    public const string Watermark = "${APP_WATERMARK}";
    private readonly ConcurrentDictionary<int, (long KernelUser100ns, long StampTicks)> _cpuBaseline = new();
    private readonly ConcurrentDictionary<string, string> _pathInternPool = new(StringComparer.OrdinalIgnoreCase);
    private readonly int _logicalCores = Environment.ProcessorCount;
    private PeriodicTimer? _timer;
    private CancellationTokenSource? _cts;
    private Task? _workerTask;

    public event Action<IReadOnlyList<ProcessSnapshotItem>>? SnapshotReady;

    public void Start(TimeSpan interval)
    {
        Stop();
        _cts = new CancellationTokenSource();
        _timer = new PeriodicTimer(interval);
        _workerTask = Task.Run(() => PollLoopAsync(_cts.Token));
    }

    public void Stop()
    {
        _cts?.Cancel();
        _timer?.Dispose();
        _cts?.Dispose();
        _timer = null;
        _cts = null;
    }

    private async Task PollLoopAsync(CancellationToken ct)
    {
        while (_timer is not null && await _timer.WaitForNextTickAsync(ct).ConfigureAwait(false))
        {
            var results = CaptureOnce();
            SnapshotReady?.Invoke(results);
        }
    }

    public IReadOnlyList<ProcessSnapshotItem> CaptureOnce()
    {
        var nowTicks = Stopwatch.GetTimestamp();
        var activePids = new HashSet<int>();
        var list = new List<ProcessSnapshotItem>(256);

        foreach (var proc in Process.GetProcesses())
        {
            using (proc)
            {
                activePids.Add(proc.Id);
                double cpuPct = 0;
                bool protectedAccess = false;
                string? exePath = null;

                var hProc = NativeMethods.OpenProcess(NativeMethods.PROCESS_QUERY_LIMITED_INFORMATION, false, proc.Id);
                if (hProc == IntPtr.Zero)
                {
                    protectedAccess = true;
                }
                else
                {
                    try
                    {
                        if (NativeMethods.GetProcessTimes(hProc, out _, out _, out var kTime, out var uTime))
                        {
                            var total100ns = kTime + uTime;
                            if (_cpuBaseline.TryGetValue(proc.Id, out var prev))
                            {
                                var elapsed100ns = (nowTicks - prev.StampTicks) * (10_000_000.0 / Stopwatch.Frequency);
                                if (elapsed100ns > 0)
                                {
                                    cpuPct = Math.Clamp(((total100ns - prev.KernelUser100ns) / (elapsed100ns * _logicalCores)) * 100.0, 0, 100);
                                }
                            }
                            _cpuBaseline[proc.Id] = (total100ns, nowTicks);
                        }
                        try
                        {
                            var rawPath = proc.MainModule?.FileName;
                            if (!string.IsNullOrEmpty(rawPath))
                                exePath = _pathInternPool.GetOrAdd(rawPath, static p => string.Intern(p));
                        }
                        catch { protectedAccess = true; }
                    }
                    finally
                    {
                        NativeMethods.CloseHandle(hProc);
                    }
                }

                list.Add(new ProcessSnapshotItem(
                    Pid: proc.Id,
                    Name: string.Intern(proc.ProcessName),
                    CpuPercent: Math.Round(cpuPct, 1),
                    WorkingSetMb: Math.Round(proc.WorkingSet64 / 1_048_576.0, 1),
                    PrivateBytesMb: Math.Round(proc.PrivateMemorySize64 / 1_048_576.0, 1),
                    Threads: proc.Threads.Count,
                    Handles: proc.HandleCount,
                    IsElevatedOrProtected: protectedAccess,
                    ExecutablePath: exePath
                ));
            }
        }

        // Prune exited PIDs so dictionary never leaks memory
        foreach (var stalePid in _cpuBaseline.Keys)
        {
            if (!activePids.Contains(stalePid))
                _cpuBaseline.TryRemove(stalePid, out _);
        }

        return list;
    }

    public async ValueTask DisposeAsync()
    {
        Stop();
        if (_workerTask is not null)
        {
            try { await _workerTask.ConfigureAwait(false); } catch (OperationCanceledException) { }
        }
    }
}
`,
    },
    {
      path: 'src/WinPulse.Core/Services/ConfiguratorEngine.cs',
      name: 'ConfiguratorEngine.cs',
      folder: 'src/WinPulse.Core/Services',
      framework: 'Shared',
      language: 'csharp',
      description: 'Safe Windows 11 tweak engine with dry-run previews, .reg backup snapshots, System Restore Points, and audit logs.',
      content: `// Watermark="${APP_WATERMARK}"
using System.Management;
using System.Text;
using Microsoft.Win32;

namespace WinPulse.Core.Services;

public sealed record TweakChangeRequest(
    RegistryHive Hive,
    string SubKeyPath,
    string ValueName,
    object NewValue,
    RegistryValueKind ValueKind,
    bool RequiresAdmin
);

public sealed record AuditEntry(
    DateTimeOffset Timestamp,
    string Action,
    string Target,
    string BeforeValue,
    string AfterValue,
    string ElevationStatus
);

public sealed class ConfiguratorEngine
{
    public const string Watermark = "${APP_WATERMARK}";
    private readonly List<AuditEntry> _auditLog = new();
    public IReadOnlyList<AuditEntry> AuditLog => _auditLog;

    public string ExportRegistrySnapshot(IEnumerable<TweakChangeRequest> targets, string backupFolder)
    {
        Directory.CreateDirectory(backupFolder);
        var path = Path.Combine(backupFolder, $"WinPulse_Backup_{DateTime.Now:yyyyMMdd_HHmmss}.reg");
        var sb = new StringBuilder();
        sb.AppendLine("Windows Registry Editor Version 5.00");
        sb.AppendLine($"; Watermark=\\"{Watermark}\\"");
        sb.AppendLine($"; Created={DateTimeOffset.Now:O}");
        sb.AppendLine();

        foreach (var t in targets)
        {
            using var baseKey = RegistryKey.OpenBaseKey(t.Hive, RegistryView.Registry64);
            using var key = baseKey.OpenSubKey(t.SubKeyPath, writable: false);
            var existing = key?.GetValue(t.ValueName);
            var hiveName = t.Hive == RegistryHive.LocalMachine ? "HKEY_LOCAL_MACHINE" : "HKEY_CURRENT_USER";
            sb.AppendLine($"[{hiveName}\\\\{t.SubKeyPath}]");
            if (existing is int dword)
                sb.AppendLine($"\\"{t.ValueName}\\"=dword:{dword:x8}");
            else if (existing is not null)
                sb.AppendLine($"\\"{t.ValueName}\\"=\\"{existing}\\"");
            sb.AppendLine();
        }

        File.WriteAllText(path, sb.ToString(), Encoding.Unicode);
        return path;
    }

    public bool TryCreateRestorePoint(string description, out string status)
    {
        try
        {
            var scope = new ManagementScope(@"\\\\localhost\\root\\default");
            var classPath = new ManagementPath("SystemRestore");
            using var srClass = new ManagementClass(scope, classPath, null);
            var inParams = srClass.GetMethodParameters("CreateRestorePoint");
            inParams["Description"] = $"{description} [{Watermark}]";
            inParams["RestorePointType"] = 12; // MODIFY_SETTINGS
            inParams["EventType"] = 100; // BEGIN_SYSTEM_CHANGE
            var outParams = srClass.InvokeMethod("CreateRestorePoint", inParams, null);
            var retVal = Convert.ToUInt32(outParams["ReturnValue"]);
            status = retVal == 0 ? "RestorePointCreated" : $"WmiError:{retVal}";
            return retVal == 0;
        }
        catch (UnauthorizedAccessException)
        {
            status = "AccessDenied (Elevation required for System Restore Point)";
            return false;
        }
        catch (Exception ex)
        {
            status = $"Skipped: {ex.Message}";
            return false;
        }
    }

    public bool TryApply(TweakChangeRequest req, bool dryRun, out string message)
    {
        var target = $"{req.Hive}\\\\{req.SubKeyPath}\\\\{req.ValueName}";
        if (dryRun)
        {
            message = $"[DRY-RUN] Would write {req.NewValue} ({req.ValueKind}) to {target}";
            return true;
        }

        try
        {
            using var baseKey = RegistryKey.OpenBaseKey(req.Hive, RegistryView.Registry64);
            using var key = baseKey.CreateSubKey(req.SubKeyPath, writable: true);
            var before = key?.GetValue(req.ValueName)?.ToString() ?? "<unset>";
            key?.SetValue(req.ValueName, req.NewValue, req.ValueKind);
            _auditLog.Add(new AuditEntry(DateTimeOffset.UtcNow, "ApplyTweak", target, before, req.NewValue.ToString() ?? "", req.RequiresAdmin ? "Administrator" : "Standard"));
            message = $"Applied {target}";
            return true;
        }
        catch (UnauthorizedAccessException)
        {
            _auditLog.Add(new AuditEntry(DateTimeOffset.UtcNow, "ApplyTweak", target, "-", req.NewValue.ToString() ?? "", "AccessDenied"));
            message = "AccessDenied: Launch elevated helper to modify HKLM keys.";
            return false;
        }
    }
}
`,
    },
    {
      path: 'src/WinPulse.Core/ViewModels/MainViewModel.cs',
      name: 'MainViewModel.cs',
      folder: 'src/WinPulse.Core/ViewModels',
      framework: 'Shared',
      language: 'csharp',
      description: 'CommunityToolkit.Mvvm ViewModel powering both WinUI 3 and modern WPF shells identically.',
      content: `// Watermark="${APP_WATERMARK}"
using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using WinPulse.Core.Native;
using WinPulse.Core.Services;

namespace WinPulse.Core.ViewModels;

public sealed partial class MainViewModel : ObservableObject
{
    public string Watermark => "${APP_WATERMARK}";

    private readonly ProcessMonitorService _monitor;
    private readonly SynchronizationContext? _uiContext;

    [ObservableProperty]
    private string _searchQuery = string.Empty;

    [ObservableProperty]
    private int _intervalMs = 1000;

    [ObservableProperty]
    private bool _isPaused;

    [ObservableProperty]
    private string _statusBanner = "Live monitoring active";

    public ObservableCollection<ProcessSnapshotItem> Processes { get; } = new();

    public MainViewModel(ProcessMonitorService monitor)
    {
        _monitor = monitor;
        _uiContext = SynchronizationContext.Current;
        _monitor.SnapshotReady += OnSnapshotReady;
        _monitor.Start(TimeSpan.FromMilliseconds(IntervalMs));
    }

    private void OnSnapshotReady(IReadOnlyList<ProcessSnapshotItem> items)
    {
        if (IsPaused) return;
        _uiContext?.Post(_ =>
        {
            Processes.Clear();
            var q = SearchQuery.Trim();
            foreach (var p in items)
            {
                if (q.Length == 0 || p.Name.Contains(q, StringComparison.OrdinalIgnoreCase) || p.Pid.ToString().Contains(q))
                    Processes.Add(p);
            }
        }, null);
    }

    [RelayCommand]
    private void TogglePause()
    {
        IsPaused = !IsPaused;
        StatusBanner = IsPaused ? "Polling paused" : $"Polling every {IntervalMs}ms";
    }

    [RelayCommand]
    private void SetEcoQoS(ProcessSnapshotItem? item)
    {
        if (item is null) return;
        if (NativeMethods.TrySetEcoQoS(item.Pid, true, out var error))
            StatusBanner = $"EcoQoS enabled for {item.Name} ({item.Pid})";
        else
            StatusBanner = error;
    }
}
`,
    },
    {
      path: 'src/WinPulse.WinUI3/WinPulse.WinUI3.csproj',
      name: 'WinPulse.WinUI3.csproj',
      folder: 'src/WinPulse.WinUI3',
      framework: 'WinUI3',
      language: 'xml',
      description: 'Windows App SDK / WinUI 3 native desktop application project file.',
      content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>net8.0-windows10.0.19041.0</TargetFramework>
    <TargetPlatformMinVersion>10.0.17763.0</TargetPlatformMinVersion>
    <RootNamespace>WinPulse.WinUI3</RootNamespace>
    <ApplicationManifest>app.manifest</ApplicationManifest>
    <Platforms>x64;ARM64</Platforms>
    <UseWinUI>true</UseWinUI>
    <WindowsPackageType>None</WindowsPackageType>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\WinPulse.Core\\WinPulse.Core.csproj" />
    <PackageReference Include="Microsoft.WindowsAppSDK" Version="1.6.240923002" />
  </ItemGroup>
</Project>
`,
    },
    {
      path: 'src/WinPulse.WinUI3/MainWindow.xaml',
      name: 'MainWindow.xaml',
      folder: 'src/WinPulse.WinUI3',
      framework: 'WinUI3',
      language: 'xml',
      description: 'WinUI 3 Fluent Design shell with native MicaBackdrop and virtualized process ListView.',
      content: `<!-- Watermark="${APP_WATERMARK}" -->
<Window
    x:Class="WinPulse.WinUI3.MainWindow"
    xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
    xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
    Title="WinPulse Monitor &amp; Configurator">
    <Window.SystemBackdrop>
        <MicaBackdrop Kind="Base" />
    </Window.SystemBackdrop>
    <Grid RowDefinitions="Auto,*,Auto" Padding="16">
        <StackPanel Orientation="Horizontal" Spacing="12" Margin="0,0,0,12">
            <TextBox PlaceholderText="Search process name or PID..."
                     Width="280"
                     Text="{x:Bind ViewModel.SearchQuery, Mode=TwoWay, UpdateSourceTrigger=PropertyChanged}" />
            <Button Content="Pause / Resume" Command="{x:Bind ViewModel.TogglePauseCommand}" />
        </StackPanel>
        <ListView Grid.Row="1"
                  ItemsSource="{x:Bind ViewModel.Processes}"
                  SelectionMode="Single">
            <ListView.ItemTemplate>
                <DataTemplate>
                    <Grid ColumnDefinitions="220,80,90,110,80" ColumnSpacing="12" Padding="4">
                        <TextBlock Text="{Binding Name}" FontWeight="SemiBold" />
                        <TextBlock Grid.Column="1" Text="{Binding Pid}" />
                        <TextBlock Grid.Column="2" Text="{Binding CpuPercent}" />
                        <TextBlock Grid.Column="3" Text="{Binding WorkingSetMb}" />
                        <TextBlock Grid.Column="4" Text="{Binding Threads}" />
                    </Grid>
                </DataTemplate>
            </ListView.ItemTemplate>
        </ListView>
        <Grid Grid.Row="2" Padding="0,8,0,0">
            <TextBlock Text="{x:Bind ViewModel.StatusBanner, Mode=OneWay}" Opacity="0.75" />
            <TextBlock HorizontalAlignment="Right" Text="Watermark=${APP_WATERMARK}" Opacity="0.45" FontSize="11" />
        </Grid>
    </Grid>
</Window>
`,
    },
    {
      path: 'src/WinPulse.WinUI3/app.manifest',
      name: 'app.manifest',
      folder: 'src/WinPulse.WinUI3',
      framework: 'WinUI3',
      language: 'xml',
      description: 'Principle-of-least-privilege manifest (asInvoker); elevated tweaks delegate to signed helper.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<!-- Watermark="${APP_WATERMARK}" -->
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="1.0.0.0" name="WinPulse.WinUI3.app"/>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v2">
    <security>
      <requestedPrivileges xmlns="urn:schemas-microsoft-com:asm.v3">
        <!-- Use asInvoker for UI shell; launch elevated worker only for HKLM/PowerCfg tweaks -->
        <requestedExecutionLevel level="asInvoker" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>
`,
    },
    {
      path: 'src/WinPulse.Wpf/WinPulse.Wpf.csproj',
      name: 'WinPulse.Wpf.csproj',
      folder: 'src/WinPulse.Wpf',
      framework: 'WPF',
      language: 'xml',
      description: 'Modern WPF (.NET 8) Fluent UI upgrade project using WPF-UI for Windows 11 Mica/Acrylic chrome.',
      content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>net8.0-windows10.0.19041.0</TargetFramework>
    <UseWPF>true</UseWPF>
    <RootNamespace>WinPulse.Wpf</RootNamespace>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\WinPulse.Core\\WinPulse.Core.csproj" />
    <PackageReference Include="WPF-UI" Version="3.0.5" />
  </ItemGroup>
</Project>
`,
    },
    {
      path: 'src/WinPulse.Wpf/MainWindow.xaml',
      name: 'MainWindow.xaml',
      folder: 'src/WinPulse.Wpf',
      framework: 'WPF',
      language: 'xml',
      description: 'Modern WPF FluentWindow upgrade featuring VirtualizingStackPanel and live telemetry binding.',
      content: `<!-- Watermark="${APP_WATERMARK}" -->
<ui:FluentWindow
    x:Class="WinPulse.Wpf.MainWindow"
    xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
    xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
    xmlns:ui="http://schemas.lepo.co/wpfui/2022/xaml"
    Title="WinPulse Monitor &amp; Configurator (WPF Fluent)"
    WindowBackdropType="Mica"
    ExtendsContentIntoTitleBar="True"
    Tag="${APP_WATERMARK}">
    <Grid Margin="16">
        <Grid.RowDefinitions>
            <RowDefinition Height="Auto" />
            <RowDefinition Height="*" />
            <RowDefinition Height="Auto" />
        </Grid.RowDefinitions>
        <ui:TitleBar Title="WinPulse Monitor &amp; Configurator" />
        <DataGrid Grid.Row="1"
                  ItemsSource="{Binding Processes}"
                  AutoGenerateColumns="False"
                  EnableRowVirtualization="True"
                  VirtualizingPanel.IsVirtualizing="True"
                  VirtualizingPanel.VirtualizationMode="Recycling"
                  IsReadOnly="True">
            <DataGrid.Columns>
                <DataGridTextColumn Header="Process" Binding="{Binding Name}" Width="220" />
                <DataGridTextColumn Header="PID" Binding="{Binding Pid}" Width="80" />
                <DataGridTextColumn Header="CPU %" Binding="{Binding CpuPercent, StringFormat={}{0:F1}%}" Width="80" />
                <DataGridTextColumn Header="RAM (MB)" Binding="{Binding WorkingSetMb, StringFormat={}{0:F1}}" Width="100" />
                <DataGridTextColumn Header="Threads" Binding="{Binding Threads}" Width="80" />
            </DataGrid.Columns>
        </DataGrid>
        <DockPanel Grid.Row="2" Margin="0,8,0,0">
            <TextBlock Text="{Binding StatusBanner}" Opacity="0.75" />
            <TextBlock DockPanel.Dock="Right" Text="Watermark=${APP_WATERMARK}" Opacity="0.45" FontSize="11" HorizontalAlignment="Right" />
        </DockPanel>
    </Grid>
</ui:FluentWindow>
`,
    },
    {
      path: 'README.md',
      name: 'README.md',
      folder: '/',
      framework: 'Root',
      language: 'markdown',
      description: 'Project layout, architecture separation, security notes, and PowerShell build instructions.',
      content: `# WinPulse Monitor & Configurator

Watermark="${APP_WATERMARK}"

## Folder Structure
\`\`\`text
WinPulse.sln
Directory.Build.props
build.ps1
src/
  WinPulse.Core/
    Native/NativeMethods.cs
    Telemetry/TelemetryRingBuffer.cs
    Services/ProcessMonitorService.cs
    Services/ConfiguratorEngine.cs
    ViewModels/MainViewModel.cs
  WinPulse.WinUI3/
    WinPulse.WinUI3.csproj
    MainWindow.xaml
    app.manifest
  WinPulse.Wpf/
    WinPulse.Wpf.csproj
    MainWindow.xaml
\`\`\`

## Build & Run (PowerShell 7 on Windows 11)
\`\`\`powershell
# Build both WinUI 3 and Modern WPF targets
./build.ps1 -Target All -Configuration Release

# Publish self-contained x64 executables
./build.ps1 -Target WinUI3 -Configuration Release -Publish
./build.ps1 -Target Wpf -Configuration Release -Publish
\`\`\`

## Security Architecture
- UI shell runs as \`asInvoker\` by default to minimize attack surface.
- Protected/SYSTEM process handles gracefully catch \`ERROR_ACCESS_DENIED (5)\` without crashing.
- Registry and PowerCfg tweaks run through dry-run preview, WMI System Restore Point creation, and \`.reg\` snapshot backup before commit.
`,
    },
  ];
}
