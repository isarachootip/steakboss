import { db } from "../src/lib/db";
import { clearAllOrders, getClearOrdersSummary } from "../src/services/order-clear.service";

async function main() {
  const before = await getClearOrdersSummary(db);
  console.log("Before clear orders:", before);

  const result = await clearAllOrders(db);
  console.log("Clear orders completed:", result);
}

main()
  .catch((err) => {
    console.error("Clear orders failed:", err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
