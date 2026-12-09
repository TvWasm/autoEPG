import { setTimeout as sleep } from 'node:timers/promises';
import { dateKey, windowFor } from '../src/epg.js';
import { GitHub, promoteTodayRelease } from '../src/releases.js';

try {
  const api = new GitHub(process.env.GITHUB_REPOSITORY, process.env.GH_TOKEN);
  if (process.argv.includes('--midnight')) {
    const now = Date.now();
    const nextMidnight = windowFor(dateKey(now / 1000), 0, 0).stop * 1000;
    // The scheduler can start early. Wait for the new day before selecting its tag.
    if (nextMidnight - now <= 15 * 60_000) await sleep(nextMidnight - now);
  }
  const result = await promoteTodayRelease(api);
  console.log(JSON.stringify(result));
  if (process.env.GITHUB_ACTIONS && result.status === 'unavailable') {
    console.warn(`::warning::No completed EPG release for ${result.date}; the regular refresh can still publish it.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
