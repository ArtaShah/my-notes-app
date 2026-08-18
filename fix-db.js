require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432,
});

async function fixDatabase() {
  try {
    console.log(`Connected to database: ${process.env.DB_NAME}`);

    // 1. Fix the Session table (Drop and recreate to ensure perfect schema)
    await pool.query('DROP TABLE IF EXISTS "session" CASCADE;');
    await pool.query(`
      CREATE TABLE "session" (
        "sid" varchar NOT NULL COLLATE "default",
        "sess" json NOT NULL,
        "expire" timestamp(6) NOT NULL,
        CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE
      );
      CREATE INDEX "IDX_session_expire" ON "session" ("expire");
    `);
    console.log("✅ Session table correctly formatted!");

    // 2. Ensure Users table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL
      );
    `);
    console.log("✅ Users table ready!");

    // 3. Ensure Notes table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notes (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) DEFAULT 'New Note',
        content TEXT NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("✅ Notes table ready!");

    console.log("🎉 All database tables verified and fixed!");
    process.exit(0);
  } catch (err) {
    console.error("❌ Database error:", err);
    process.exit(1);
  }
}

fixDatabase();
