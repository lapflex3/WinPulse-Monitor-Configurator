/**
 * Pure, testable helpers for real-time host telemetry, secret redaction,
 * and Web Audio API RMS/dBFS metering.
 * Watermark="RazifApps@Nasadef"
 */

export function redactCommandLineSecrets(cmd: string): string {
  if (!cmd) return '';
  return cmd
    .replace(
      /(--?(?:api[-_]?key|token|secret|password|passwd|auth|bearer|client[-_]?secret)[=\s]+)([^\s"']+)/gi,
      '$1[REDACTED]'
    )
    .replace(
      /((?:GEMINI_API_KEY|ADMIN_PASSWORD|API_KEY|ACCESS_TOKEN|SECRET_KEY|PASSWORD)=)([^\s"']+)/gi,
      '$1[REDACTED]'
    )
    .slice(0, 512);
}

export function computeCpuUtilizationPct(
  prevIdle: number,
  prevTotal: number,
  currIdle: number,
  currTotal: number
): number {
  const deltaTotal = currTotal - prevTotal;
  const deltaIdle = currIdle - prevIdle;
  if (deltaTotal <= 0) return 0;
  const busy = Math.max(0, deltaTotal - Math.max(0, deltaIdle));
  return Math.min(100, Math.round((busy / deltaTotal) * 1000) / 10);
}

export function bytesPerSecToMbps(deltaBytes: number, elapsedSeconds: number): number {
  if (deltaBytes <= 0 || elapsedSeconds <= 0) return 0;
  const mbps = (deltaBytes * 8) / (elapsedSeconds * 1_000_000);
  return Math.round(mbps * 100) / 100;
}

export function bytesPerSecToMbs(deltaBytes: number, elapsedSeconds: number): number {
  if (deltaBytes <= 0 || elapsedSeconds <= 0) return 0;
  const mbs = deltaBytes / (elapsedSeconds * 1_048_576);
  return Math.round(mbs * 100) / 100;
}

export function computeAudioLevelsFromTimeDomain(samples: ArrayLike<number>): {
  peakPercent: number;
  rmsPercent: number;
  dbFs: number;
} {
  if (!samples || samples.length === 0) {
    return { peakPercent: 0, rmsPercent: 0, dbFs: -96 };
  }
  let maxAbs = 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const centered = (samples[i] - 128) / 128;
    const abs = Math.abs(centered);
    if (abs > maxAbs) maxAbs = abs;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  const dbFs = rms > 0.000016 ? Math.max(-96, Math.round(20 * Math.log10(rms) * 10) / 10) : -96;
  return {
    peakPercent: Math.min(100, Math.round(maxAbs * 100)),
    rmsPercent: Math.min(100, Math.round(rms * 141.4)),
    dbFs,
  };
}

export function computeJitterMs(pings: number[]): number {
  if (pings.length < 2) return 0;
  let diffSum = 0;
  for (let i = 1; i < pings.length; i += 1) {
    diffSum += Math.abs(pings[i] - pings[i - 1]);
  }
  return Math.round((diffSum / (pings.length - 1)) * 10) / 10;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}
