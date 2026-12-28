import 'dotenv/config';
import { sendReminders } from './services/reminders.js';
import { initDb } from './db/database.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 5000);

async function start() {
  await initDb();
  const remind = () => sendReminders().catch(error => console.error('Reminder delivery failed', error));
  remind();
  setInterval(remind, 15 * 60000).unref();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
