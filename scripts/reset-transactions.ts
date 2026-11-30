import { db } from "../src/lib/db";
import {
  getSystemResetSummary,
  resetTestTransactionsAndZeroStock,
} from "../src/services/system-reset.service";

async function main() {
  const keepChats = process.argv.includes("--keep-chats");
  const before = await getSystemResetSummary(db);
  console.log("Before reset:", before);

  const result = await resetTestTransactionsAndZeroStock(
    { includeChats: !keepChats },
    db
  );
  console.log("Reset completed:", result);
}

main()
  .catch((err) => {
    console.error("Reset failed:", err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
