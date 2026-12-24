import { describe, expect, it } from "vitest";
import {
  assertDcAccess,
  assertFactoryAccess,
  resolveEffectiveDcId,
} from "@/lib/auth/rbac";

describe("Multi-DC and Factory RBAC isolation helpers", () => {
  it("allows OWNER to view all DCs or filter by any requested DC", () => {
    const owner = { role: "OWNER" as const, dcId: null };
    expect(resolveEffectiveDcId(owner)).toBeUndefined();
    expect(resolveEffectiveDcId(owner, "dc-bkk")).toBe("dc-bkk");
    expect(assertDcAccess(owner, "dc-bkk")).toBe(true);
    expect(assertDcAccess(owner, "dc-cm")).toBe(true);
  });

  it("pins ADMIN and PACKER strictly to their assigned dcId regardless of query params", () => {
    const adminA = { role: "ADMIN" as const, dcId: "dc-a" };
    expect(resolveEffectiveDcId(adminA, "dc-b")).toBe("dc-a");
    expect(resolveEffectiveDcId(adminA, undefined)).toBe("dc-a");
    expect(assertDcAccess(adminA, "dc-a")).toBe(true);
    expect(assertDcAccess(adminA, "dc-b")).toBe(false);
    expect(assertDcAccess(adminA, null)).toBe(false);
  });

  it("restricts FACTORY staff strictly to their own factoryId while OWNER has full access", () => {
    const facStaff = { role: "FACTORY" as const, factoryId: "fac-angthong" };
    const owner = { role: "OWNER" as const, factoryId: null };
    const admin = { role: "ADMIN" as const, factoryId: null };

    expect(assertFactoryAccess(facStaff, "fac-angthong")).toBe(true);
    expect(assertFactoryAccess(facStaff, "fac-other")).toBe(false);
    expect(assertFactoryAccess(owner, "fac-other")).toBe(true);
    expect(assertFactoryAccess(admin, "fac-angthong")).toBe(false);
  });
});
