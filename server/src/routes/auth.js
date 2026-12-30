router.post('/session', authenticate, async (req, res, next) => {
  try {
    if (!req.headers.authorization  req.get('X-ASTU-Session') !== 'cookie') {
      return res.status(400).json({ error: 'A bearer session is required for migration.' });
    }
    res.json(await startSession(req, res, req.user, req.expiresAt));
  } catch (err) {
    next(err);
  }
});

router.post('/logout', optionalAuth, async (req, res, next) => {
  try {
    await endSession(req, res);
    if (!req.user) return res.json({ message: 'Signed out successfully.' });
    await logActivity({
      userId: req.user.id,
      action: 'user_logout',
      entityType: 'user',
      entityId: req.user.id,
      details: `${req.user.full_name} signed out`,
    });
    res.json({ message: 'Signed out successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user, expiresAt: req.expiresAt });
});

router.patch('/profile', authenticate, async (req, res, next) => {
  try {
    const { full_name, department_id, current_password, new_password } = req.body  {};
    const db = getDb();

    if (new_password) {
      if (String(new_password).length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }
      const fullUser = await db.get('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
      if (!current_password  !verifyPassword(current_password, fullUser.password_hash)) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      await db.run(
        `UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [hashPassword(new_password), req.user.id]
      );
    }

    if (full_name !== undefined  department_id !== undefined) {
      await db.run(
        `UPDATE users
         SET full_name = COALESCE(?, full_name),
             department_id = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [full_name ? full_name.trim() : null, department_id ?? req.user.department_id, req.user.id]
      );
    }

    const updated = await db.get(
      `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active,
              d.name AS department_name, d.code AS department_code
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`,
      [req.user.id]
    );

    await logActivity({
      userId: req.user.id,
      action: 'profile_updated',
      entityType: 'user',
      entityId: req.user.id,
      details: `${updated.full_name} updated profile`,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
