import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, describe, expect, it } from "vitest";
import { readMasterSnapshotFromSqliteFile } from "@/services/sqlite-snapshot-reader.service";

describe("sqlite-snapshot-reader service (SQLite -> PostgreSQL master data transfer)", () => {
  const dbPath = path.join(
    os.tmpdir(),
    `steakboss-sqlite-reader-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
  );

  afterAll(() => {
    for (const suffix of ["", "-journal", "-wal", "-shm"]) {
      const f = `${dbPath}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  });

  it("extracts categories, product master (stock=0), users, addresses, guest order backfill, and settings while excluding test transactions", () => {
    const sqlite = new DatabaseSync(dbPath);
    try {
      sqlite.exec(`
        CREATE TABLE Category (id TEXT PRIMARY KEY, slug TEXT, name TEXT, sortOrder INTEGER);
        CREATE TABLE Product (
          id TEXT PRIMARY KEY, slug TEXT, sku TEXT, name TEXT, subtitle TEXT, description TEXT,
          categoryId TEXT, weightGrams INTEGER, priceBaht REAL, wholesalePriceBaht REAL,
          bulkPriceBaht REAL, bulkMinQty INTEGER, packSize INTEGER, costBaht REAL,
          stockQty INTEGER, lowStockThreshold INTEGER, isBundle INTEGER, isNew INTEGER,
          isActive INTEGER, tag TEXT, platedImgUrl TEXT, packImgUrl TEXT, wideImgUrl TEXT, sortOrder INTEGER
        );
        CREATE TABLE User (
          id TEXT PRIMARY KEY, role TEXT, isActive INTEGER, name TEXT, phone TEXT,
          email TEXT, lineUserId TEXT, linePictureUrl TEXT, passwordHash TEXT
        );
        CREATE TABLE Address (
          id TEXT PRIMARY KEY, userId TEXT, label TEXT, recipientName TEXT,
          phone TEXT, addressLine TEXT, postalCode TEXT, isDefault INTEGER
        );
        CREATE TABLE "Order" (
          id TEXT PRIMARY KEY, orderNo TEXT, userId TEXT, customerName TEXT,
          customerPhone TEXT, customerEmail TEXT, addressText TEXT, postalCode TEXT
        );
        CREATE TABLE StoreSetting (
          id TEXT PRIMARY KEY, bkkShipBaht INTEGER, upcShipBaht INTEGER, freeShipThreshold INTEGER,
          codFeeBaht INTEGER, wholesaleMinPacks INTEGER, phone TEXT, lineId TEXT, lineOaUrl TEXT,
          promptpayId TEXT, promptpayName TEXT, facebookPage TEXT, unpaidExpireHours INTEGER
        );
        CREATE TABLE Coupon (
          id TEXT PRIMARY KEY, code TEXT, type TEXT, value REAL, minSubtotal REAL,
          maxUses INTEGER, usedCount INTEGER, expiresAt TEXT, isActive INTEGER
        );
      `);

      sqlite.exec(`
        INSERT INTO Category VALUES ('c1', 'pork', 'หมู', 1);
        INSERT INTO Product VALUES (
          'p1', 'pork-chop-kp', 'SB-KP', 'พอร์คชอป KP', 'หมักพริกไทยดำ', 'อร่อย',
          'c1', 180, 65, 52, 50, 10, 1, 39, 95, 10, 0, 1, 1, 'ขายดี',
          '/api/uploads/custom.jpg', '/images/b.jpg', NULL, 1
        );
        INSERT INTO User VALUES ('u1', 'CUSTOMER', 1, 'ลูกค้า LINE', '0811111111', NULL, 'U_123', NULL, NULL);
        INSERT INTO Address VALUES ('a1', 'u1', 'บ้าน', 'ลูกค้า LINE', '0811111111', '100 สุขุมวิท', '10110', 1);
        INSERT INTO "Order" VALUES ('o1', 'SB-001', NULL, 'ลูกค้า Guest', '089-888-7777', 'guest@example.com', '88 รามอินทรา', '10220');
        INSERT INTO StoreSetting VALUES ('default', 60, 120, 990, 20, 10, '081-234-5678', '@831uzirg', 'https://line.me/R/ti/p/@831uzirg', '0932896292', 'วรัป เจริญโพธิ์', 'steakbossoriginal', 24);
        INSERT INTO Coupon VALUES ('cp1', 'BOSS50', 'FIXED', 50, 300, NULL, 9, NULL, 1);
      `);
    } finally {
      sqlite.close();
    }

    const snap = readMasterSnapshotFromSqliteFile(dbPath);
    expect(snap.categories).toHaveLength(1);
    expect(snap.products).toHaveLength(1);
    expect(snap.products[0]?.stockQty).toBe(0);
    expect(snap.products[0]?.platedImgUrl).toBe("/api/uploads/custom.jpg");
    expect(snap.users).toHaveLength(2);
    expect(snap.users.map((u) => u.phone).sort()).toEqual(["0811111111", "0898887777"]);
    expect(snap.addresses).toHaveLength(2);
    expect(snap.coupons[0]?.usedCount).toBe(0);
    expect(snap.storeSetting?.promptpayId).toBe("0932896292");
  });
});
