const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

// ─── PATIENT REGISTER ───────────────────────────────────────────
router.post('/patient/register', async (req, res) => {
  try {
    const { name, phone, email, address, password } = req.body;
    if (!name || !phone || !password) {
      return res.status(400).json({ success: false, message: 'Name, phone and password required / نام، فون اور پاسورڈ ضروری ہے' });
    }
    const [existing] = await db.query('SELECT id FROM patients WHERE phone = ?', [phone]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'Phone already registered / فون پہلے سے رجسٹر ہے' });
    }
    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO patients (name, phone, email, address, password_hash) VALUES (?, ?, ?, ?, ?)',
      [name, phone, email || null, address || null, hash]
    );
    const token = jwt.sign({ id: result.insertId, role: 'patient', name }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.status(201).json({ success: true, message: 'Registered successfully / کامیابی سے رجسٹر ہوگئے', token, patient: { id: result.insertId, name, phone, email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error / سرور خرابی' });
  }
});

// ─── PATIENT LOGIN ───────────────────────────────────────────────
router.post('/patient/login', async (req, res) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ success: false, message: 'Phone and password required / فون اور پاسورڈ ضروری ہے' });
    }
    const [rows] = await db.query('SELECT * FROM patients WHERE phone = ? AND is_active = 1', [phone]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid credentials / غلط معلومات' });
    }
    const patient = rows[0];
    const match = await bcrypt.compare(password, patient.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid password / غلط پاسورڈ' });
    }
    const token = jwt.sign({ id: patient.id, role: 'patient', name: patient.name }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ success: true, message: 'Login successful / کامیابی سے لاگ ان', token, patient: { id: patient.id, name: patient.name, phone: patient.phone, email: patient.email, address: patient.address } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error / سرور خرابی' });
  }
});

// ─── DOCTOR LOGIN ────────────────────────────────────────────────
router.post('/doctor/login', async (req, res) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ success: false, message: 'Phone and password required' });
    }
    const [rows] = await db.query('SELECT * FROM doctor WHERE phone = ?', [phone]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid credentials / غلط معلومات' });
    }
    const doctor = rows[0];
    const match = await bcrypt.compare(password, doctor.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid password / غلط پاسورڈ' });
    }
    const token = jwt.sign({ id: doctor.id, role: 'doctor', name: doctor.name }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ success: true, message: 'Welcome Dr. Maham! / خوش آمدید ڈاکٹر مہم!', token, doctor: { id: doctor.id, name: doctor.name, designation: doctor.designation, qualifications: doctor.qualifications, phone: doctor.phone, email: doctor.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error / سرور خرابی' });
  }
});

// ─── GET PATIENT PROFILE ─────────────────────────────────────────
router.get('/patient/profile', require('../middleware/auth').authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, name, phone, email, address, created_at FROM patients WHERE id = ?', [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Patient not found' });
    res.json({ success: true, patient: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── UPDATE PATIENT PROFILE ──────────────────────────────────────
router.put('/patient/profile', require('../middleware/auth').authMiddleware, async (req, res) => {
  try {
    const { name, email, address } = req.body;
    await db.query('UPDATE patients SET name=?, email=?, address=? WHERE id=?', [name, email, address, req.user.id]);
    res.json({ success: true, message: 'Profile updated / پروفائل اپڈیٹ ہوگئی' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
