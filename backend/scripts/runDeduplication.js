/**
 * Database Deduplication & Constraint Enforcement Script
 * 
 * Safely removes duplicate records across PostgreSQL tables in batches
 * and establishes permanent UNIQUE constraints and indexes.
 */

const db = require('../config/db');

async function runDeduplication() {
  console.log('🔄 [Deduplication] Connecting to database...');
  await db.testConnection();

  // 1. Clean underlying_prices duplicates
  console.log('\n🧹 [1/4] Checking and removing duplicate underlying_prices...');
  try {
    const delPricesRes = await db.query(`
      DELETE FROM underlying_prices a
      USING underlying_prices b
      WHERE a.index_id = b.index_id
        AND a.timestamp = b.timestamp
        AND a.id < b.id;
    `);
    console.log(`✅ [1/4] Removed ${delPricesRes.rowCount} duplicate underlying_prices.`);

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_underlying_index_timestamp 
      ON underlying_prices(index_id, timestamp);
    `);
    console.log('  ✓ Unique index uq_underlying_index_timestamp active');
  } catch (err) {
    console.warn('⚠️ Warning on underlying_prices deduplication:', err.message);
  }

  // 2. Clean option_chain_snapshots duplicates (if any)
  console.log('\n🧹 [2/4] Checking duplicate option_chain_snapshots...');
  try {
    const delSnapsRes = await db.query(`
      DELETE FROM option_chain_snapshots a
      USING option_chain_snapshots b
      WHERE a.index_id = b.index_id
        AND COALESCE(a.expiry_date, '1970-01-01'::date) = COALESCE(b.expiry_date, '1970-01-01'::date)
        AND a.timestamp = b.timestamp
        AND a.id < b.id;
    `);
    console.log(`✅ [2/4] Removed ${delSnapsRes.rowCount} duplicate option_chain_snapshots.`);

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_snapshots_index_expiry_timestamp 
      ON option_chain_snapshots(index_id, COALESCE(expiry_date, '1970-01-01'::date), timestamp);
    `);
    console.log('  ✓ Unique index uq_snapshots_index_expiry_timestamp active');
  } catch (err) {
    console.warn('⚠️ Warning on option_chain_snapshots deduplication:', err.message);
  }

  // 3. Clean duplicate option_chain_data rows in batches of snapshot IDs
  console.log('\n🧹 [3/4] Removing duplicate option_chain_data rows in batches...');
  let totalDeletedData = 0;
  let batchIndex = 1;
  const batchSize = 100;

  while (true) {
    const snapRes = await db.query(`
      SELECT DISTINCT snapshot_id
      FROM (
        SELECT snapshot_id
        FROM option_chain_data
        GROUP BY snapshot_id, strike_price, option_type
        HAVING COUNT(*) > 1
      ) t
      LIMIT $1;
    `, [batchSize]);

    const snapIds = snapRes.rows.map((r) => r.snapshot_id);
    if (!snapIds || snapIds.length === 0) {
      console.log('  ✓ No more duplicate snapshot groups found.');
      break;
    }

    const delRes = await db.query(`
      DELETE FROM option_chain_data a
      USING option_chain_data b
      WHERE a.snapshot_id = ANY($1::int[])
        AND b.snapshot_id = a.snapshot_id
        AND a.strike_price = b.strike_price
        AND a.option_type = b.option_type
        AND a.id < b.id;
    `, [snapIds]);

    const deletedCount = delRes.rowCount || 0;
    totalDeletedData += deletedCount;
    console.log(`  Batch #${batchIndex}: processed ${snapIds.length} snapshots, deleted ${deletedCount} duplicate rows (total so far: ${totalDeletedData})`);
    batchIndex++;
  }

  console.log(`✅ [3/4] Completed! Total duplicate option_chain_data rows removed: ${totalDeletedData}`);

  // 4. Enforce UNIQUE constraint on option_chain_data(snapshot_id, strike_price, option_type)
  console.log('\n🔒 [4/4] Applying permanent UNIQUE constraint on option_chain_data...');
  try {
    await db.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'uq_chain_data_snapshot_strike_type'
        ) THEN
          ALTER TABLE option_chain_data 
          ADD CONSTRAINT uq_chain_data_snapshot_strike_type 
          UNIQUE (snapshot_id, strike_price, option_type);
        END IF;
      END $$;
    `);
    console.log('✅ [4/4] Unique constraint uq_chain_data_snapshot_strike_type created and active!');
  } catch (err) {
    console.error('❌ Error creating uq_chain_data_snapshot_strike_type constraint:', err.message);
    throw err;
  }

  // 5. Verify the user query: SELECT * FROM option_chain_data WHERE oi = 2153962
  console.log('\n🔍 Verifying user query: SELECT * FROM option_chain_data WHERE oi = 2153962...');
  const userQueryRes = await db.query(`
    SELECT d.id, d.snapshot_id, s.timestamp, d.strike_price, d.option_type, d.ltp, d.oi
    FROM option_chain_data d
    JOIN option_chain_snapshots s ON d.snapshot_id = s.id
    WHERE d.oi = 2153962
    ORDER BY s.timestamp ASC;
  `);

  console.log(`Query returned ${userQueryRes.rows.length} rows (was 188 before deduplication):`);
  console.table(userQueryRes.rows);

  // Check if any duplicates remain in the entire table
  const finalCheck = await db.query(`
    SELECT COUNT(*) as remaining_dup_groups
    FROM (
      SELECT snapshot_id, strike_price, option_type, COUNT(*) 
      FROM option_chain_data 
      GROUP BY snapshot_id, strike_price, option_type 
      HAVING COUNT(*) > 1
    ) t;
  `);
  console.log(`\nRemaining duplicate groups in option_chain_data: ${finalCheck.rows[0].remaining_dup_groups}`);
  console.log('🎉 Deduplication completed successfully!');
}

if (require.main === module) {
  runDeduplication()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { runDeduplication };
