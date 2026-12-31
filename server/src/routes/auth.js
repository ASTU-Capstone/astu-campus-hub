
import express from 'express';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword } from '../utils/auth.js';
import { startSession, endSession } from '../services/sessions.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { logActivity } from '../services/audit.js';

const router = express.Router();

const STUDENT_ID_PATTERN = /^UGR\/\d{5}\/(?:1[5-9]|[2-9]\d)$/;

// Login
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        error: 'Email/student ID and password are required.',
      });
    }

    const db = getDb();

    const user = await db.get(
      `SELECT * FROM users
       WHERE LOWER(email) = LOWER(?)
       OR LOWER(university_id) = LOWER(?)`,
      [identifier.trim(), identifier.trim()]
    );

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({
        error: 'Invalid email/student ID or password.',
      });
    }

    const session = await startSession(user.id);

    await logActivity(user.id, 'LOGIN', 'User logged in');

    return res.json({
      message: 'Login successful.',
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        university_id: user.university_id,
        role: user.role,
        department_id: user.department_id,
      },
      session,
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      error: 'An error occurred during login.',
    });
  }
});

// Register
router.post('/register', async (req, res) => {
  try {
    const {
      full_name,
      email,
      university_id,
      password,
      department_id,
    } = req.body;

    if (!full_name || !email || !university_id || !password) {
      return res.status(400).json({
        error: 'All required fields must be provided.',
      });
    }

    // Student ID must be a string.
    if (typeof university_id !== 'string') {
      return res.status(400).json({
        error: 'Student ID must be a valid text value.',
      });
    }

    if (typeof full_name !== 'string' || typeof email !== 'string') {
      return res.status(400).json({
        error: 'Name and email must be valid text values.',
      });
    }

    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters long.',
      });
    }

    const studentId = university_id.trim().toUpperCase();

    if (!STUDENT_ID_PATTERN.test(studentId)) {
      return res.status(400).json({
        error: 'Invalid student ID. Use the format UGR/12345/15. Admission year must be 2015 or later.',
      });
    }

    const db = getDb();

    // Check whether email or student ID already exists.
    const existing = await db.get(
      `SELECT id FROM users
       WHERE LOWER(email) = LOWER(?)
       OR LOWER(university_id) = LOWER(?)`,
      [email.trim(), studentId]
    );

    if (existing) {
      return res.status(409).json({
        error: 'An account with this email or student ID already exists.',
      });
    }

    const passwordHash = await hashPassword(password);

    const result = await db.run(
      `INSERT INTO users
       (full_name, email, university_id, password_hash, role, department_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        full_name.trim(),
        email.trim(),
        studentId,
        passwordHash,
        'student',
        department_id || null,
      ]
    );

    await logActivity(result.lastID, 'REGISTER', 'New student registered');

    return res.status(201).json({
      message: 'Registration successful.',
      user: {
        id: result.lastID,
        full_name: full_name.trim(),
        email: email.trim(),
        university_id: studentId,
        role: 'student',
        department_id: department_id || null,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({
      error: 'An error occurred during registration.',
    });
  }
});

// Check session
router.get('/session', optionalAuth, (req, res) => {
  return res.json({
    authenticated: !!req.user,
    user: req.user || null,
  });
});

// Logout
router.post('/logout', authenticate, async (req, res) => {
  try {
    await endSession(req.session?.id);

    await logActivity(req.user.id, 'LOGOUT', 'User logged out');

    return res.json({
      message: 'Logout successful.',
    });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({
      error: 'An error occurred during logout.',
    });
  }
});

// Get current user
router.get('/me', authenticate, (req, res) => {
  return res.json({
    user: req.user,
  });
});

// Get current user's profile
router.get('/profile', authenticate, async (req, res) => {
  try {
    const db = getDb();

    const user = await db.get(
      `SELECT id, full_name, email, university_id, role, department_id
       FROM users
       WHERE id = ?`,
      [req.user.id]
    );

    if (!user) {
      return res.status(404).json({
        error: 'User not found.',
      });
    }

    return res.json({ user });
  } catch (error) {
    console.error('Profile error:', error);
    return res.status(500).json({
      error: 'An error occurred while retrieving the profile.',
    });
  }
});

export default router;
