require('dotenv').config();
const express = require('express');
const cors = require('cors');
const app = express();

// ─── MIDDLEWARE ───────────────────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── REQUEST LOGGER ───────────────────────────────────────────────
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ─── ROUTES ───────────────────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api', require('./routes/general'));

// ─── HEALTH CHECK ─────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'PhysioCare API is running! 💠',
    doctor: 'Dr. Maham Noor Mubarik',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth/patient/register | /api/auth/patient/login | /api/auth/doctor/login',
      appointments: '/api/appointments/book | /api/appointments/my | /api/appointments/all',
      payments: '/api/payments/submit | /api/payments/my | /api/payments/all',
      general: '/api/diseases | /api/history/patient/:id | /api/patients | /api/dashboard/stats'
    }
  });
});

// ─── ERROR HANDLER ────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ─── START SERVER ─────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n💠 PhysioCare Backend running on port ${PORT}`);
  console.log(`📡 API URL: http://localhost:${PORT}`);
  console.log(`👩‍⚕️ Doctor: Dr. Maham Noor Mubarik\n`);
});

module.exports = app;
