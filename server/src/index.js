import 'dotenv/config';
import { initDb } from './db/database.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 5000);

async function start() {
  await initDb();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
