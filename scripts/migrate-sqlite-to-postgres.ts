import { db } from "../src/lib/db";
import { importMasterDataSnapshot } from "../src/services/master-data-import.service";
import {
  readMasterSnapshotFromSqliteFile,
  resolveLegacySqlitePath,
} from "../src/services/sqlite-snapshot-reader.service";

async function main() {
  const argPath = process.argv[2]?.trim();
  const sqlitePath = argPath || resolveLegacySqlitePath();
  if (!sqlitePath) {
    throw new Error(
      "ไม่พบไฟล์ SQLite ต้นทาง กรุณาระบุพาธ เช่น npm run db:migrate-sqlite -- /app/data/steakboss.db"
    );
  }
  const keepStock = process.argv.includes("--keep-stock");

  console.log(`Reading legacy SQLite master data from: ${sqlitePath}`);
  const snapshot = readMasterSnapshotFromSqliteFile(sqlitePath);
  console.log(
    `Loaded snapshot: ${snapshot.categories.length} categories, ${snapshot.products.length} products, ${snapshot.users.length} users, ${snapshot.addresses.length} addresses`
  );

  const result = await importMasterDataSnapshot(
    snapshot,
    { zeroStock: !keepStock },
    db
  );
  console.log("PostgreSQL import completed:", result);
}

main()
  .catch((err) => {
    console.error("SQLite -> PostgreSQL migration failed:", err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
