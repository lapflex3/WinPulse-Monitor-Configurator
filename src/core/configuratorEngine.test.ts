import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRegistryBackupFile,
  computeDryRunChanges,
  createInitialTweaks,
  createSnapshotFromTweaks,
  restoreTweaksFromSnapshot,
  revertTweaksToDefault,
} from './configuratorEngine';
import { APP_WATERMARK } from './types';

test('computeDryRunChanges returns only pending modified tweaks with commands', () => {
  const tweaks = createInitialTweaks();
  tweaks[0] = { ...tweaks[0], pendingValue: 'Best Performance' };
  const diff = computeDryRunChanges(tweaks);
  assert.equal(diff.length, 1);
  assert.equal(diff[0].tweakId, 'power-plan');
  assert.equal(diff[0].command.includes('powercfg /setactive'), true);
});

test('buildRegistryBackupFile outputs valid .reg header and watermark', () => {
  const tweaks = createInitialTweaks();
  const reg = buildRegistryBackupFile(tweaks, 'Baseline');
  assert.equal(reg.startsWith('Windows Registry Editor Version 5.00'), true);
  assert.equal(reg.includes(APP_WATERMARK), true);
  assert.equal(reg.includes('[HKEY_CURRENT_USER\\'), true);
});

test('snapshot save and restore round-trips tweak state cleanly', () => {
  const initial = createInitialTweaks();
  const baseline = createSnapshotFromTweaks(initial, 'Initial Baseline');

  const modified = initial.map((t) =>
    t.id === 'ux-menu-delay' ? { ...t, currentValue: '40' } : t
  );
  assert.equal(modified.find((t) => t.id === 'ux-menu-delay')?.currentValue, '40');

  const restored = restoreTweaksFromSnapshot(modified, baseline);
  assert.equal(restored.find((t) => t.id === 'ux-menu-delay')?.currentValue, '400');

  const reverted = revertTweaksToDefault(modified, new Set(['ux-menu-delay']));
  assert.equal(reverted.find((t) => t.id === 'ux-menu-delay')?.currentValue, '400');
});
