// Never fall back to a temporary SQLite database on Vercel.
for (const key of ['DATABASE_URL', 'JWT_SECRET', 'CRON_SECRET']) {
  if (!process.env[key]?.trim()) throw new Error('Missing Vercel environment variable: ' + key);
}
if (process.env.JWT_SECRET.length < 32 || process.env.CRON_SECRET.length < 32 ||
    process.env.JWT_SECRET === process.env.CRON_SECRET) {
  throw new Error('Use distinct random JWT_SECRET and CRON_SECRET values of at least 32 characters.');
}
process.env.NODE_ENV = 'production';
const { initDb } = await import('../src/db/database.js');
const db = await initDb();
await db.close();
