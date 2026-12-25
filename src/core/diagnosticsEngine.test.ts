import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpeedTestSample,
  clampVolume,
  createInitialAudioSessions,
  createInitialDrivers,
  createInitialNetworkBoostTweaks,
  filterDrivers,
  formatDriversToCsv,
  isTamperProtectedSecurityProcess,
  summarizeSpeedTest,
  tickAudioSessions,
} from './diagnosticsEngine';
import { APP_WATERMARK } from './types';

test('isTamperProtectedSecurityProcess guards Microsoft Windows Security processes', () => {
  assert.equal(isTamperProtectedSecurityProcess('MsMpEng.exe'), true);
  assert.equal(isTamperProtectedSecurityProcess('SecurityHealthService.exe'), true);
  assert.equal(isTamperProtectedSecurityProcess('chrome.exe'), false);
  assert.equal(isTamperProtectedSecurityProcess('LegacyReportTool.exe'), false);
});

test('filterDrivers filters by status and search text and exports watermarked CSV', () => {
  const drivers = createInitialDrivers();
  const updates = filterDrivers(drivers, '', 'Update Available');
  assert.equal(updates.length >= 2, true);
  assert.equal(updates.every((d) => d.status === 'Update Available'), true);

  const nvidia = filterDrivers(drivers, 'rtx', 'All');
  assert.equal(nvidia.length, 1);

  const csv = formatDriversToCsv(nvidia);
  assert.equal(csv.includes(APP_WATERMARK), true);
  assert.equal(csv.includes('NVIDIA GeForce RTX 4070'), true);
});

test('audio sessions mute zeroes peak meters and clampVolume enforces 0..100', () => {
  assert.equal(clampVolume(-20), 0);
  assert.equal(clampVolume(150), 100);
  assert.equal(clampVolume(64.4), 64);

  const initial = createInitialAudioSessions();
  const mutedChrome = initial.map((s) => (s.id === 'aud-chrome' ? { ...s, muted: true } : s));
  const next = tickAudioSessions(mutedChrome, 9);
  const chrome = next.find((s) => s.id === 'aud-chrome');
  assert.ok(chrome);
  assert.equal(chrome.peakLeft, 0);
  assert.equal(chrome.peakRight, 0);
  assert.equal(chrome.active, false);
});

test('network speed test produces ping, download, upload phases and boost commands', () => {
  const samples = Array.from({ length: 20 }, (_, i) => buildSpeedTestSample(i + 1, 20, 1.1));
  assert.equal(samples[0].phase, 'ping');
  assert.equal(samples.some((s) => s.phase === 'download'), true);
  assert.equal(samples.some((s) => s.phase === 'upload'), true);
  assert.equal(samples[19].phase, 'done');

  const summary = summarizeSpeedTest(samples, 'Kuala Lumpur (MY-1)');
  assert.equal(summary.downloadMbps > 0, true);
  assert.equal(summary.uploadMbps > 0, true);
  assert.equal(summary.pingMs > 0, true);

  const tweaks = createInitialNetworkBoostTweaks();
  assert.equal(tweaks[0].powershellCommand('cloudflare').includes('1.1.1.1'), true);
});
