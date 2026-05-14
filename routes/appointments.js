const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authMiddleware, doctorMiddleware } = require('../middleware/auth');

// ── Fix date format — accepts DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, etc ──
const fixDate = (raw) => {
  if (!raw) return null;
  const s = String(raw).trim();
  // Already correct YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // DD-MM-YYYY or DD/MM/YYYY
  if (/^\d{2}[-\/]\d{2}[-\/]\d{4}$/.test(s)) {
    const [d, m, y] = s.split(/[-\/]/);
    return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
  }
  // Try native Date parse
  const parsed = new Date(s);
  if (!isNaN(parsed)) return parsed.toISOString().slice(0, 10);
  return s;
};

// ─── BOOK APPOINTMENT (Patient) ──────────────────────────────────
router.post('/book', authMiddleware, async (req, res) => {
  try {
    const {
      disease_id, pain_area, pain_area_ur, duration_of_pain,
      occupation, past_medical_history, consult_type, consult_date, consult_time
    } = req.body;

    if (!disease_id || !consult_type || !consult_date) {
      return res.status(400).json({ success: false, message: 'Disease, type and date required / بیماری، قسم اور تاریخ ضروری ہے' });
    }

    const safeDate = fixDate(consult_date);

    // Determine price
    const prices = { online: 1000, clinic: 1500, home: 2000 };
    const amount = prices[consult_type] || 500;

    const [result] = await db.query(
      `INSERT INTO appointments 
      (patient_id, disease_id, pain_area, pain_area_ur, duration_of_pain, occupation, past_medical_history, consult_type, consult_date, consult_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, disease_id, pain_area, pain_area_ur, duration_of_pain, occupation, past_medical_history, consult_type, safeDate, consult_time || null]
    );

    // Create payment record
    await db.query(
      'INSERT INTO payments (appointment_id, patient_id, amount, method, status) VALUES (?, ?, ?, ?, ?)',
      [result.insertId, req.user.id, amount, 'cash', 'pending']
    );

    // Create notification for patient
    await db.query(
      `INSERT INTO notifications (patient_id, title, title_ur, message, message_ur, type) VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, 'Booking Confirmed!', 'بکنگ تصدیق ہوگئی!', `Your appointment on ${safeDate} has been booked. Done Booking!`, `آپ کی ${safeDate} کی اپوائنٹمنٹ بک ہوگئی۔ بکنگ مکمل!`, 'booking']
    );

    res.status(201).json({
      success: true,
      message: 'Appointment booked! Done Booking! / اپوائنٹمنٹ بک ہوگئی!',
      appointment_id: result.insertId,
      amount
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error / سرور خرابی' });
  }
});

// ─── GET PATIENT'S APPOINTMENTS ──────────────────────────────────
router.get('/my', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT a.*, d.name_en as disease_en, d.name_ur as disease_ur, 
       p.status as payment_status, p.amount, p.method
       FROM appointments a
       JOIN diseases d ON a.disease_id = d.id
       LEFT JOIN payments p ON p.appointment_id = a.id
       WHERE a.patient_id = ?
       ORDER BY a.consult_date DESC`,
      [req.user.id]
    );
    res.json({ success: true, appointments: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET ALL APPOINTMENTS (Doctor) ───────────────────────────────
router.get('/all', doctorMiddleware, async (req, res) => {
  try {
    const { date, status } = req.query;
    let query = `SELECT a.*, 
      pat.name as patient_name, pat.phone as patient_phone,
      d.name_en as disease_en, d.name_ur as disease_ur,
      p.status as payment_status, p.amount, p.method
      FROM appointments a
      JOIN patients pat ON a.patient_id = pat.id
      JOIN diseases d ON a.disease_id = d.id
      LEFT JOIN payments p ON p.appointment_id = a.id
      WHERE 1=1`;
    const params = [];
    if (date) { query += ' AND a.consult_date = ?'; params.push(date); }
    if (status) { query += ' AND a.status = ?'; params.push(status); }
    query += ' ORDER BY a.consult_date DESC, a.consult_time ASC';
    const [rows] = await db.query(query, params);
    res.json({ success: true, appointments: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET TODAY'S APPOINTMENTS (Doctor) ───────────────────────────
router.get('/today', doctorMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT a.*, 
       pat.name as patient_name, pat.phone as patient_phone,
       d.name_en as disease_en, d.name_ur as disease_ur,
       p.status as payment_status, p.amount, p.method
       FROM appointments a
       JOIN patients pat ON a.patient_id = pat.id
       JOIN diseases d ON a.disease_id = d.id
       LEFT JOIN payments p ON p.appointment_id = a.id
       WHERE DATE(a.consult_date) = CURDATE()
       ORDER BY a.consult_time ASC`
    );
    res.json({ success: true, appointments: rows, count: rows.length });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── UPDATE APPOINTMENT STATUS (Doctor) ──────────────────────────
router.patch('/:id/status', doctorMiddleware, async (req, res) => {
  try {
    const { status, doctor_notes } = req.body;
    const validStatuses = ['pending', 'confirmed', 'in_progress', 'done', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    await db.query('UPDATE appointments SET status=?, doctor_notes=? WHERE id=?', [status, doctor_notes || null, req.params.id]);

    if (status === 'done') {
      const [appt] = await db.query('SELECT patient_id, consult_date FROM appointments WHERE id=?', [req.params.id]);
      if (appt.length > 0) {
        await db.query(
          `INSERT INTO notifications (patient_id, title, title_ur, message, message_ur, type) VALUES (?, ?, ?, ?, ?, ?)`,
          [appt[0].patient_id, 'Session Completed', 'سیشن مکمل', 'Your session has been marked as done. Thank you!', 'آپ کا سیشن مکمل ہوگیا۔ شکریہ!', 'general']
        );
      }
    }

    res.json({ success: true, message: 'Status updated / اسٹیٹس اپڈیٹ ہوگیا' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── CANCEL APPOINTMENT (Patient) ────────────────────────────────
router.patch('/:id/cancel', authMiddleware, async (req, res) => {
  try {
    const [appt] = await db.query('SELECT * FROM appointments WHERE id=? AND patient_id=?', [req.params.id, req.user.id]);
    if (appt.length === 0) return res.status(404).json({ success: false, message: 'Appointment not found' });
    if (appt[0].status === 'done') return res.status(400).json({ success: false, message: 'Cannot cancel completed appointment' });
    await db.query('UPDATE appointments SET status=? WHERE id=?', ['cancelled', req.params.id]);
    res.json({ success: true, message: 'Appointment cancelled / اپوائنٹمنٹ منسوخ ہوگئی' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET SINGLE APPOINTMENT DETAIL ───────────────────────────────
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT a.*, 
       pat.name as patient_name, pat.phone as patient_phone, pat.email as patient_email,
       d.name_en as disease_en, d.name_ur as disease_ur,
       d.pain_area_en, d.pain_area_ur as disease_pain_ur,
       p.status as payment_status, p.amount, p.method, p.transaction_id
       FROM appointments a
       JOIN patients pat ON a.patient_id = pat.id
       JOIN diseases d ON a.disease_id = d.id
       LEFT JOIN payments p ON p.appointment_id = a.id
       WHERE a.id=?`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, appointment: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;