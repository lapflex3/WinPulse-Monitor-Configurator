import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bytesPerSecToMbps,
  bytesPerSecToMbs,
  computeAudioLevelsFromTimeDomain,
  computeCpuUtilizationPct,
  computeJitterMs,
  formatBytesCompact,
  redactCommandLineSecrets,
} from './liveMetrics.ts';

test('redactCommandLineSecrets strips token/key/password values', () => {
  const raw = 'node server.ts --token=abc123 --api-key secretXYZ ADMIN_PASSWORD=hunter2';
  const out = redactCommandLineSecrets(raw);
  assert.equal(out.includes('abc123'), false);
  assert.equal(out.includes('secretXYZ'), false);
  assert.equal(out.includes('hunter2'), false);
  assert.equal(out.includes('[REDACTED]'), true);
});

test('computeCpuUtilizationPct computes accurate tick deltas', () => {
  assert.equal(computeCpuUtilizationPct(100, 200, 150, 300), 50);
  assert.equal(computeCpuUtilizationPct(100, 200, 200, 300), 0);
  assert.equal(computeCpuUtilizationPct(100, 200, 100, 300), 100);
  assert.equal(computeCpuUtilizationPct(100, 200, 100, 200), 0);
});

test('bytesPerSecToMbps and bytesPerSecToMbs convert accurately', () => {
  assert.equal(bytesPerSecToMbps(1_250_000, 1), 10);
  assert.equal(bytesPerSecToMbs(10_485_760, 2), 5);
  assert.equal(bytesPerSecToMbps(0, 1), 0);
});

test('computeAudioLevelsFromTimeDomain measures silence and full-scale signals', () => {
  const silence = new Uint8Array(64).fill(128);
  const silentLevels = computeAudioLevelsFromTimeDomain(silence);
  assert.equal(silentLevels.peakPercent, 0);
  assert.equal(silentLevels.dbFs, -96);

  const loud = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) loud[i] = i % 2 === 0 ? 255 : 1;
  const loudLevels = computeAudioLevelsFromTimeDomain(loud);
  assert.ok(loudLevels.peakPercent >= 98);
  assert.ok(loudLevels.dbFs > -2);
});

test('computeJitterMs calculates mean successive absolute RTT delta', () => {
  assert.equal(computeJitterMs([10, 14, 12, 18]), 4);
  assert.equal(computeJitterMs([15]), 0);
});

test('formatBytesCompact formats bytes cleanly', () => {
  assert.equal(formatBytesCompact(0), '0 B');
  assert.equal(formatBytesCompact(1536), '1.5 KB');
  assert.equal(formatBytesCompact(5 * 1024 * 1024), '5.0 MB');
});
