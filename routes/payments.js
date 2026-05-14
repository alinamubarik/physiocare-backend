const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authMiddleware, doctorMiddleware } = require('../middleware/auth');

// ─── SUBMIT PAYMENT (Patient selects method) ─────────────────────
router.post('/submit', authMiddleware, async (req, res) => {
  try {
    const { appointment_id, method, transaction_id } = req.body;
    if (!appointment_id || !method) {
      return res.status(400).json({ success: false, message: 'Appointment and payment method required' });
    }

    const validMethods = ['easypaisa', 'jazzcash', 'bank', 'cash'];
    if (!validMethods.includes(method)) {
      return res.status(400).json({ success: false, message: 'Invalid payment method / غلط ادائیگی کا طریقہ' });
    }

    // Check payment belongs to this patient
    const [payment] = await db.query(
      'SELECT * FROM payments WHERE appointment_id=? AND patient_id=?',
      [appointment_id, req.user.id]
    );
    if (payment.length === 0) {
      return res.status(404).json({ success: false, message: 'Payment record not found' });
    }

    await db.query(
      'UPDATE payments SET method=?, transaction_id=? WHERE appointment_id=? AND patient_id=?',
      [method, transaction_id || null, appointment_id, req.user.id]
    );

    // Send "done booking" notification
    await db.query(
      `INSERT INTO notifications (patient_id, title, title_ur, message, message_ur, type) VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, 'Payment Submitted', 'ادائیگی جمع کرائی گئی', `Payment via ${method} submitted. Doctor will confirm shortly.`, `${method} کے ذریعے ادائیگی جمع کرائی گئی۔ ڈاکٹر جلد تصدیق کریں گی۔`, 'payment']
    );

    res.json({ success: true, message: 'Payment method saved / ادائیگی کا طریقہ محفوظ ہوگیا' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── MARK PAYMENT AS DONE (Doctor) ───────────────────────────────
router.patch('/:id/done', doctorMiddleware, async (req, res) => {
  try {
    const [payment] = await db.query('SELECT * FROM payments WHERE id=?', [req.params.id]);
    if (payment.length === 0) return res.status(404).json({ success: false, message: 'Payment not found' });

    await db.query('UPDATE payments SET status=?, paid_at=NOW() WHERE id=?', ['done', req.params.id]);

    // Notify patient
    await db.query(
      `INSERT INTO notifications (patient_id, title, title_ur, message, message_ur, type) VALUES (?, ?, ?, ?, ?, ?)`,
      [payment[0].patient_id, 'Payment Confirmed ✓', 'ادائیگی تصدیق ✓', `Your payment of ${payment[0].amount} PKR has been confirmed. Thank you!`, `آپ کی ${payment[0].amount} روپے کی ادائیگی تصدیق ہوگئی۔ شکریہ!`, 'payment']
    );

    res.json({ success: true, message: 'Payment confirmed / ادائیگی تصدیق ہوگئی' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET PATIENT PAYMENTS ─────────────────────────────────────────
router.get('/my', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.*, a.consult_date, a.consult_type, d.name_en as disease_en, d.name_ur as disease_ur
       FROM payments p
       JOIN appointments a ON p.appointment_id = a.id
       JOIN diseases d ON a.disease_id = d.id
       WHERE p.patient_id=?
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, payments: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET ALL PAYMENTS (Doctor) ────────────────────────────────────
router.get('/all', doctorMiddleware, async (req, res) => {
  try {
    const { status } = req.query;
    let query = `SELECT p.*, 
      pat.name as patient_name, pat.phone as patient_phone,
      a.consult_date, a.consult_type,
      d.name_en as disease_en, d.name_ur as disease_ur
      FROM payments p
      JOIN patients pat ON p.patient_id = pat.id
      JOIN appointments a ON p.appointment_id = a.id
      JOIN diseases d ON a.disease_id = d.id
      WHERE 1=1`;
    const params = [];
    if (status) { query += ' AND p.status=?'; params.push(status); }
    query += ' ORDER BY p.created_at DESC';
    const [rows] = await db.query(query, params);

    // Summary
    const [summary] = await db.query('SELECT SUM(amount) as total, COUNT(*) as count FROM payments WHERE status="done"');
    const [pending] = await db.query('SELECT SUM(amount) as total, COUNT(*) as count FROM payments WHERE status="pending"');

    res.json({
      success: true,
      payments: rows,
      summary: { collected: summary[0].total || 0, collected_count: summary[0].count, pending: pending[0].total || 0, pending_count: pending[0].count }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
