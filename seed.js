/**
 * PhysioCare — Database Seeder
 * Run: node seed.js
 *
 * Seeds doctor account and all diseases.
 * Run this AFTER importing schema.sql if data is missing.
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

async function seed() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'physiocare',
    charset: 'utf8mb4',
  });

  console.log('🌱 Seeding PhysioCare database...\n');

  // ── Seed Doctor ──────────────────────────────────────────────
  const hash = await bcrypt.hash('doctor123', 10);
  await conn.query(`
    INSERT INTO doctor (id, name, designation, qualifications, phone, email, password_hash)
    VALUES (1,
      'Dr. Maham Noor Mubarik',
      'ORTHOPEDIC REHAB SPECIALIST (PHYSIOTHERAPIST)',
      'DPT(SZABMU)(PAK), MPT(MSK)(IIUI), IDST(PDA)(UK)',
      '03140872736',
      'mahamubarik1@gmail.com',
      ?
    )
    ON DUPLICATE KEY UPDATE
      name='Dr. Maham Noor Mubarik',
      phone='03140872736',
      email='mahamubarik1@gmail.com',
      password_hash=?
  `, [hash, hash]);
  console.log('✅ Doctor seeded — Phone: 03140872736 | Password: doctor123');

  // ── Seed Diseases ────────────────────────────────────────────
  const diseases = [
    ['Cervical Pain',         'سروائیکل درد',       'Neck & Upper Back',        'گردن اور اوپری کمر',  'neck'],
    ['Low Back Pain',         'کمر کا درد',           'Lower Back & Waist',       'نچلی کمر اور کمر',    'lower_back'],
    ['Sciatica',              'عرق النسا',            'Lower Back to Leg',        'کمر سے ٹانگ تک',      'sciatica'],
    ['Lumbar Lordosis',       'لمبر لورڈوسس',         'Lumbar Spine',             'لمبر ریڑھ کی ہڈی',    'lower_back'],
    ['Disc Slip',             'ڈسک سلپ',             'Spine',                    'ریڑھ کی ہڈی',         'spine'],
    ['Frozen Shoulder',       'جمی ہوئی کندھا',       'Shoulder & Upper Arm',     'کندھا اور بازو',      'shoulder'],
    ['Stroke Rehabilitation', 'فالج بحالی',           'Full Body',                'پورا جسم',            'full_body'],
    ['Cerebral Palsy',        'دماغی فالج',           'Full Body',                'پورا جسم',            'full_body'],
    ["Parkinson's Disease",   'پارکنسنز کی بیماری',  'Full Body',                'پورا جسم',            'full_body'],
  ];

  for (const [en, ur, aen, aur, region] of diseases) {
    await conn.query(`
      INSERT INTO diseases (name_en, name_ur, pain_area_en, pain_area_ur, body_region)
      VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE name_ur=VALUES(name_ur)
    `, [en, ur, aen, aur, region]);
    console.log(`  ✓ ${en} / ${ur}`);
  }

  console.log('\n🎉 Seeding complete! Database is ready.\n');
  await conn.end();
}

seed().catch(err => {
  console.error('❌ Seed failed:', err.message);
  process.exit(1);
});
