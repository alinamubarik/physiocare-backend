const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authMiddleware, doctorMiddleware } = require('../middleware/auth');

// ─── GET DISEASES LIST ────────────────────────────────────────────
router.get('/diseases', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM diseases ORDER BY id');
    res.json({ success: true, diseases: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── ADD SESSION HISTORY (Doctor) ────────────────────────────────
router.post('/history', doctorMiddleware, async (req, res) => {
  try {
    const { patient_id, appointment_id, session_date, treatment_given, treatment_given_ur, progress_notes, next_session } = req.body;
    if (!patient_id || !appointment_id || !session_date) {
      return res.status(400).json({ success: false, message: 'Patient, appointment and date required' });
    }
    const [result] = await db.query(
      `INSERT INTO session_history (patient_id, appointment_id, session_date, treatment_given, treatment_given_ur, progress_notes, next_session)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [patient_id, appointment_id, session_date, treatment_given, treatment_given_ur, progress_notes, next_session || null]
    );

    // Notify patient
    await db.query(
      `INSERT INTO notifications (patient_id, title, title_ur, message, message_ur, type) VALUES (?, ?, ?, ?, ?, ?)`,
      [patient_id, 'Session Note Added', 'سیشن نوٹ شامل', `Session recorded for ${session_date}. ${next_session ? 'Next session: ' + next_session : ''}`, `${session_date} کا سیشن ریکارڈ ہوگیا۔`, 'general']
    );

    res.status(201).json({ success: true, message: 'Session history saved / سیشن تاریخ محفوظ', history_id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET PATIENT HISTORY (Patient or Doctor) ─────────────────────
router.get('/history/patient/:patient_id', authMiddleware, async (req, res) => {
  try {
    const pid = req.params.patient_id;
    // Patient can only see own history; doctor can see all
    if (req.user.role === 'patient' && req.user.id != pid) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const [rows] = await db.query(
      `SELECT sh.*, 
       a.consult_type, a.consult_date, a.disease_id, a.status as appt_status,
       d.name_en as disease_en, d.name_ur as disease_ur,
       p.name as patient_name
       FROM session_history sh
       JOIN appointments a ON sh.appointment_id = a.id
       JOIN diseases d ON a.disease_id = d.id
       JOIN patients p ON sh.patient_id = p.id
       WHERE sh.patient_id=?
       ORDER BY sh.session_date DESC`,
      [pid]
    );
    res.json({ success: true, history: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET ALL PATIENTS LIST (Doctor) ──────────────────────────────
router.get('/patients', doctorMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.id, p.name, p.phone, p.email, p.address, p.created_at,
       COUNT(DISTINCT a.id) as total_appointments,
       MAX(a.consult_date) as last_visit
       FROM patients p
       LEFT JOIN appointments a ON p.id = a.patient_id
       WHERE p.is_active = 1
       GROUP BY p.id
       ORDER BY p.name ASC`
    );
    res.json({ success: true, patients: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET SINGLE PATIENT FULL DETAIL (Doctor) ─────────────────────
router.get('/patient/:id/full', doctorMiddleware, async (req, res) => {
  try {
    const [patient] = await db.query('SELECT id,name,phone,email,address,created_at FROM patients WHERE id=?', [req.params.id]);
    if (patient.length === 0) return res.status(404).json({ success: false, message: 'Patient not found' });

    const [appointments] = await db.query(
      `SELECT a.*, d.name_en, d.name_ur, p.status as pay_status, p.amount, p.method
       FROM appointments a JOIN diseases d ON a.disease_id=d.id
       LEFT JOIN payments p ON p.appointment_id=a.id
       WHERE a.patient_id=? ORDER BY a.consult_date DESC`,
      [req.params.id]
    );

    const [history] = await db.query(
      'SELECT * FROM session_history WHERE patient_id=? ORDER BY session_date DESC',
      [req.params.id]
    );

    res.json({ success: true, patient: patient[0], appointments, history });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET NOTIFICATIONS (Patient) ─────────────────────────────────
router.get('/notifications', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM notifications WHERE patient_id=? ORDER BY created_at DESC LIMIT 50',
      [req.user.id]
    );
    await db.query('UPDATE notifications SET is_read=1 WHERE patient_id=?', [req.user.id]);
    res.json({ success: true, notifications: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── DASHBOARD STATS (Doctor) ────────────────────────────────────
router.get('/dashboard/stats', doctorMiddleware, async (req, res) => {
  try {
    const [[totalPatients]] = await db.query('SELECT COUNT(*) as count FROM patients WHERE is_active=1');
    const [[todayAppts]] = await db.query("SELECT COUNT(*) as count FROM appointments WHERE DATE(consult_date)=CURDATE()");
    const [[pendingAppts]] = await db.query("SELECT COUNT(*) as count FROM appointments WHERE status='pending'");
    const [[totalRevenue]] = await db.query("SELECT SUM(amount) as total FROM payments WHERE status='done'");
    const [[pendingPayments]] = await db.query("SELECT COUNT(*) as count FROM payments WHERE status='pending'");

    res.json({
      success: true,
      stats: {
        total_patients: totalPatients.count,
        today_appointments: todayAppts.count,
        pending_appointments: pendingAppts.count,
        total_revenue: totalRevenue.total || 0,
        pending_payments: pendingPayments.count
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
