import assert from 'node:assert/strict';
import test from 'node:test';
import { refreshEpgIfStale } from '../scripts/refresh-epg-if-stale.mjs';

const now = Date.parse('2026-12-03T08:42:00+08:00');
const workflow = '/actions/workflows/epg.yml';
const runUrl = 'https://github.com/TvWasm/autoEPG/actions/runs/123';

function release(uploadedAt, date = '2026-12-03') {
  return { tag_name: date, assets: [{ name: 'epg.xml', state: 'uploaded', size: 1024, created_at: uploadedAt }] };
}

function mockGitHub(latest, runs = []) {
  const calls = [];
  return {
    calls,
    async call(method, path, body) {
      calls.push([method, path, body]);
      if (path === '/releases/latest') return latest;
      if (path === `${workflow}/runs?branch=main&per_page=10`) return { workflow_runs: runs };
      assert.equal(path, `${workflow}/dispatches`);
      return { html_url: runUrl };
    },
  };
}

test('allows the native trigger a grace period and does not check the previous Beijing day', async () => {
  const api = mockGitHub(null);
  for (const time of ['00:01', '00:25', '08:36']) {
    assert.equal((await refreshEpgIfStale(api, Date.parse(`2026-12-03T${time}:00+08:00`))).status, 'waiting');
  }
  assert.deepEqual(api.calls, []);
});

test('does not dispatch when today’s XML has been refreshed for the current slot', async () => {
  const api = mockGitHub(release('2026-12-03T00:25:00Z'));
  assert.equal((await refreshEpgIfStale(api, now)).status, 'fresh');
  assert.deepEqual(api.calls.map(([method, path]) => [method, path]), [['GET', '/releases/latest']]);
});

test('does not duplicate an in-progress native or manual run', async () => {
  for (const status of ['queued', 'in_progress']) {
    const api = mockGitHub(null, [{ status, html_url: runUrl }]);
    assert.deepEqual(await refreshEpgIfStale(api, now), { status: 'in-progress', runUrl });
    assert.equal(api.calls.length, 2);
  }
});

test('dispatches a normal main refresh when the current slot has stale or missing XML', async () => {
  for (const latest of [null, release('2026-12-03T00:10:00Z'), release('2026-12-03T00:25:00Z', '2026-12-02')]) {
    const api = mockGitHub(latest, [{ status: 'completed', conclusion: 'success' }, { event: 'pull_request', status: 'in_progress' }]);
    assert.deepEqual(await refreshEpgIfStale(api, now), { status: 'dispatched', runUrl });
    assert.deepEqual(api.calls.at(-1), ['POST', `${workflow}/dispatches`, { ref: 'main', inputs: { rebuild_releases: false } }]);
  }
});
