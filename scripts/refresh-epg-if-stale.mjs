import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { dateKey } from '../src/epg.js';
import { GitHub } from '../src/releases.js';

const REPOSITORY = 'TvWasm/autoEPG';
const WORKFLOW = '/actions/workflows/epg.yml';
const MINUTE = 60_000;
const INTERVAL = 4 * 60 * MINUTE;
const SCHEDULE_MINUTE = 17 * MINUTE;
const GRACE_PERIOD = 20 * MINUTE;

export async function refreshEpgIfStale(api, now = Date.now()) {
  // Beijing is UTC+8, so the four-hour slots start at the same minute in UTC.
  const due = Math.floor((now - SCHEDULE_MINUTE) / INTERVAL) * INTERVAL + SCHEDULE_MINUTE;
  const today = dateKey(now / 1000);
  if (dateKey(due / 1000) !== today || now - due < GRACE_PERIOD) {
    return { status: 'waiting', due };
  }

  const latest = await api.call('GET', '/releases/latest', undefined, { allow404: true });
  const xml = latest?.assets?.find(asset => asset.name === 'epg.xml' && asset.state === 'uploaded');
  if (latest?.tag_name === today && xml?.size > 0 && Date.parse(xml.created_at) >= due) {
    return { status: 'fresh', date: today, uploadedAt: xml.created_at };
  }

  const { workflow_runs: runs } = await api.call('GET', `${WORKFLOW}/runs?branch=main&per_page=10`);
  const active = runs.find(run => run.event !== 'pull_request' && run.status !== 'completed');
  if (active) return { status: 'in-progress', runUrl: active.html_url };

  const run = await api.call('POST', `${WORKFLOW}/dispatches`, {
    ref: 'main', inputs: { rebuild_releases: false },
  });
  return { status: 'dispatched', runUrl: run?.html_url ?? `https://github.com/${REPOSITORY}/actions/workflows/epg.yml` };
}

function localGitHubToken() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  let credential;
  try {
    credential = execFileSync('git', ['credential', 'fill'], {
      input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8',
      timeout: 10_000, stdio: ['pipe', 'pipe', 'ignore'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    });
  } catch {
    throw new Error('No GitHub credential available to dispatch the EPG workflow');
  }
  const token = /^password=([^\r\n]+)$/m.exec(credential)?.[1];
  if (!token) throw new Error('Git did not return a GitHub token for the EPG workflow');
  return token;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await refreshEpgIfStale(new GitHub(REPOSITORY, localGitHubToken()));
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
