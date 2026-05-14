/**
 * PhysioCare — Reset Doctor Password Utility
 * Run: node reset_doctor_password.js
 *
 * Use this script to reset Dr. Maham's login password.
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

const NEW_PASSWORD = 'doctor123'; // ← Change this to your desired password

async function resetPassword() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'physiocare',
  });

  const hash = await bcrypt.hash(NEW_PASSWORD, 10);
  await conn.query(
    "UPDATE doctor SET password_hash = ?, phone = '03140872736' WHERE id = 1",
    [hash]
  );

  console.log('✅ Doctor password reset successfully!');
  console.log(`   Phone : 03140872736`);
  console.log(`   Password : ${NEW_PASSWORD}`);
  await conn.end();
}

resetPassword().catch(console.error);
