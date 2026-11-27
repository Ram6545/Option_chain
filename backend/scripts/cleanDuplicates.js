/**
 * Standalone Database Deduplication & Constraint Enforcement Script
 * 
 * Cleans up existing duplicate data in PostgreSQL:
 * 1. underlying_prices (duplicate index_id + timestamp)
 * 2. option_chain_snapshots (duplicate index_id + expiry_date + timestamp)
 * 3. option_chain_data (duplicate snapshot_id + strike_price + option_type)
 * 
 * Applies unique constraints and indexes to permanently reject/upsert duplicates.
 * 
 * Usage: node scripts/cleanDuplicates.js
 */

const { runDeduplication } = require('./runDeduplication');

if (require.main === module) {
  runDeduplication()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { cleanDuplicatesAndApplyConstraints: runDeduplication };
