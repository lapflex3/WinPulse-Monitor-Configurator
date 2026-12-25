import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RingBuffer,
  buildProcessTreeRows,
  buildTelemetryFrame,
  calculateProcessCpuDelta,
  collectProcessTreePids,
  createInitialProcesses,
  filterAndSortProcesses,
  formatProcessesToCsv,
  formatProcessesToJson,
  formatUptime,
  tickProcesses,
} from './telemetryEngine';
import { APP_WATERMARK } from './types';

test('RingBuffer maintains fixed capacity and chronological order', () => {
  const rb = new RingBuffer<number>(3);
  rb.push(10);
  rb.push(20);
  rb.push(30);
  rb.push(40);
  assert.equal(rb.length, 3);
  assert.deepEqual(rb.toArray(), [20, 30, 40]);
  assert.equal(rb.latest(), 40);
});

test('calculateProcessCpuDelta computes exact normalized CPU percentage', () => {
  // 200ms CPU time over 1000ms elapsed on 4 cores = 5%
  assert.equal(calculateProcessCpuDelta(1000, 1200, 1000, 4), 5.0);
  // Clamps at 100 and ignores negative/zero deltas
  assert.equal(calculateProcessCpuDelta(500, 400, 1000, 4), 0);
  assert.equal(calculateProcessCpuDelta(0, 10000, 1000, 4), 100);
});

test('filterAndSortProcesses filters by category and search query', () => {
  const list = createInitialProcesses();
  const chromeApps = filterAndSortProcesses(list, 'chrome', 'Apps', 'pid', 'asc');
  assert.equal(chromeApps.length >= 2, true);
  assert.equal(chromeApps.every((p) => p.name.toLowerCase().includes('chrome')), true);
  assert.equal(chromeApps[0].pid <= chromeApps[1].pid, true);
});

test('buildProcessTreeRows nests child processes under parents and respects collapse', () => {
  const list = createInitialProcesses();
  const expanded = buildProcessTreeRows(list, new Set());
  const chromeRoot = expanded.find((r) => r.pid === 6204);
  const chromeChild = expanded.find((r) => r.pid === 6288);
  assert.ok(chromeRoot && chromeRoot.hasChildren);
  assert.ok(chromeChild && chromeChild.depth > chromeRoot.depth);

  const collapsed = buildProcessTreeRows(list, new Set([6204]));
  assert.equal(collapsed.find((r) => r.pid === 6288), undefined);
});

test('collectProcessTreePids finds root and all descendants', () => {
  const list = createInitialProcesses();
  const pids = collectProcessTreePids(list, 6204);
  assert.equal(pids.includes(6204), true);
  assert.equal(pids.includes(6288), true);
  assert.equal(pids.includes(6340), true);
});

test('tickProcesses zeroes suspended process activity and produces valid telemetry frame', () => {
  const initial = createInitialProcesses();
  const next = tickProcesses(initial, 42);
  const suspended = next.find((p) => p.status === 'Suspended');
  assert.ok(suspended);
  assert.equal(suspended.cpuPercent, 0);
  assert.equal(suspended.powerMw, 0);

  const frame = buildTelemetryFrame(next, 42, 3661, 'Balanced');
  assert.equal(frame.cpuCores.length, 14);
  assert.equal(frame.memTotalGb, 32);
  assert.equal(formatUptime(3661), '0:01:01:01');
});

test('CSV and JSON exports embed RazifApps@Nasadef watermark', () => {
  const list = createInitialProcesses().slice(0, 2);
  const csv = formatProcessesToCsv(list);
  const json = JSON.parse(formatProcessesToJson(list));
  assert.equal(csv.includes(APP_WATERMARK), true);
  assert.equal(json.watermark, APP_WATERMARK);
  assert.equal(json.processCount, 2);
});
