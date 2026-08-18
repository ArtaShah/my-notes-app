require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432,
});

async function seedDatabase() {
  const TARGET_USER_ID = 4; 
  
  const TOTAL_NOTES = 500000000; // 500 Million
  const BATCH_SIZE = 5000000;    // 5 Million per batch
  const BATCHES = TOTAL_NOTES / BATCH_SIZE;

  console.log(`Starting massive seed: ${TOTAL_NOTES} notes...`);
  console.time("Seed Time");

  try {
    for (let i = 0; i < BATCHES; i++) {
      const offset = i * BATCH_SIZE;
      
      // We let Postgres generate the data internally. Super fast!
      const query = `
        INSERT INTO notes (title, content, user_id)
        SELECT 
          'Title ' || (g.n + $1),
          (g.n + $1),
          $2
        FROM generate_series(1, $3) as g(n);
      `;

      await pool.query(query, [offset, TARGET_USER_ID, BATCH_SIZE]);
      
      console.log(`Batch ${i + 1} of ${BATCHES} completed (${(i + 1) * BATCH_SIZE} rows inserted)`);
    }

    console.log("Seeding complete! Optimizing table statistics...");
    
    // ANALYZE tells the Postgres query planner about the massive new data
    // so it knows how to optimize future searches.
    await pool.query('ANALYZE notes;');
    
    console.timeEnd("Seed Time");
  } catch (error) {
    console.error("Seeding failed:", error);
  } finally {
    pool.end();
  }
}

seedDatabase();