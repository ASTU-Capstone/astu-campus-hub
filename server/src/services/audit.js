import { getDb } from '../db/database.js';

export async function logActivity({ userId = null, action, entityType, entityId = null, details = '' }) {
  const db = getDb();
  await db.insert(
    `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, action, entityType, entityId, details]
  );
}
