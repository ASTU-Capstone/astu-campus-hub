import { createApp } from '../server/src/app.js';
import { initDb } from '../server/src/db/database.js';
import { sendReminders } from '../server/src/services/reminders.js';

const app = createApp();
let ready;

export default async function handler(req, res) {
  try {
    // Reuse the pool across warm requests. Schema changes run once during the build.
    ready ??= initDb({ runtimeOnly: true }).catch(error => {
      ready = undefined;
      throw error;
    });
    await ready;
    if (req.url.split('?')[0] === '/api/reminders') {
      const secret = process.env.CRON_SECRET;
      if (!secret || req.method !== 'GET' || req.headers.authorization !== 'Bearer ' + secret) {
        return res.status(401).end();
      }
      await sendReminders();
      return res.status(204).end();
    }
    return app(req, res);
  } catch (error) {
    console.error('API initialization or reminder failure', error.code || error.name);
    return res.status(503).json({ error: 'Service temporarily unavailable.' });
  }
}
