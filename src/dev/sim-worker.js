// The dev arena's Sim tab: headless fights (dev/fight-bot.js) run off the page's thread. Each run gets
// a fresh worker, so the Tune changes it is handed never linger into the next run.
import { fight, applyOverrides } from './fight-bot.js';

self.onmessage = ({ data }) => {
  const { jobs = [], overrides = {} } = data ?? {};
  applyOverrides(overrides);
  for (const job of jobs) {
    try {
      const result = fight(job.kind, job.level, job.actives, job.seed ?? 7, { weapon: job.weapon || null });
      self.postMessage({ type: 'result', job, result });
    } catch (err) {
      self.postMessage({ type: 'error', job, message: String(err?.message ?? err) });
    }
  }
  self.postMessage({ type: 'done' });
};
