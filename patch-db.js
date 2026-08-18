require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432,
});

async function patchDatabase() {
  try {
    console.log(`Connected to database: ${process.env.DB_NAME}`);

    // Forcefully add the missing title column
    await pool.query(`
      ALTER TABLE notes 
      ADD COLUMN IF NOT EXISTS title VARCHAR(255) DEFAULT 'New Note';
    `);
    
    console.log("✅ Successfully added the 'title' column to your notes table!");
    process.exit(0);
  } catch (err) {
    console.error("❌ Database error:", err);
    process.exit(1);
  }
}

patchDatabase();
