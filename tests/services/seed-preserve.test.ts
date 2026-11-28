import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";

describe("prisma seed non-destructive rebuild safety", () => {
  it("preserves admin edits to product master (price, isActive, name) across rebuild seed runs", async () => {
    const target = await db.product.findUniqueOrThrow({
      where: { slug: "pork-chop-kp" },
    });

    try {
      await db.product.update({
        where: { id: target.id },
        data: {
          priceBaht: 99,
          wholesalePriceBaht: 88,
          isActive: false,
          name: `${target.name} (Edited)`,
        },
      });

      const tsxBin = process.platform === "win32" ? "npx.cmd" : "npx";
      execFileSync(tsxBin, ["tsx", "prisma/seed.ts"], {
        cwd: process.cwd(),
        stdio: "pipe",
        shell: process.platform === "win32",
      });

      const afterSeed = await db.product.findUniqueOrThrow({
        where: { id: target.id },
      });
      expect(afterSeed.priceBaht).toBe(99);
      expect(afterSeed.wholesalePriceBaht).toBe(88);
      expect(afterSeed.isActive).toBe(false);
      expect(afterSeed.name).toBe(`${target.name} (Edited)`);
    } finally {
      await db.product.update({
        where: { id: target.id },
        data: {
          priceBaht: target.priceBaht,
          wholesalePriceBaht: target.wholesalePriceBaht,
          isActive: target.isActive,
          name: target.name,
        },
      });
    }
  });
});
