import { describe, expect, it } from "vitest";
import {
  canPlaceSaAssistedOrder,
  getRoleDisplayLabel,
  resolvePostLoginRedirect,
} from "@/domain/user-roles";
import {
  loginRequestSchema,
  normalizeLoginIdentifier,
  registerCustomerSchema,
} from "@/schemas/auth.schema";
import { updateFactoryStaffSchema } from "@/schemas/dc-factory.schema";
import { createSalesAgentSchema, updateSalesAgentSchema } from "@/schemas/sales-agent.schema";

describe("user-roles domain policy", () => {
  it("maps every role to its correct default portal and respects safe next paths", () => {
    expect(resolvePostLoginRedirect("OWNER")).toBe("/admin");
    expect(resolvePostLoginRedirect("ADMIN")).toBe("/admin");
    expect(resolvePostLoginRedirect("PACKER")).toBe("/admin");
    expect(resolvePostLoginRedirect("FACTORY")).toBe("/factory");
    expect(resolvePostLoginRedirect("SALES_AGENT")).toBe("/sa");
    expect(resolvePostLoginRedirect("CUSTOMER")).toBe("/account");
    expect(resolvePostLoginRedirect("WHOLESALE")).toBe("/account");

    // Respects safe relative next path, rejects open-redirect external URLs
    expect(resolvePostLoginRedirect("SALES_AGENT", "/sa")).toBe("/sa");
    expect(resolvePostLoginRedirect("CUSTOMER", "/checkout")).toBe("/checkout");
    expect(resolvePostLoginRedirect("CUSTOMER", "https://evil.example")).toBe("/account");
    expect(resolvePostLoginRedirect("CUSTOMER", "//evil.example")).toBe("/account");
  });

  it("provides clear Thai labels for all 5 user groups and validates SA active status", () => {
    expect(getRoleDisplayLabel("OWNER")).toContain("Admin");
    expect(getRoleDisplayLabel("ADMIN")).toContain("DC");
    expect(getRoleDisplayLabel("SALES_AGENT")).toContain("SA");
    expect(getRoleDisplayLabel("FACTORY")).toContain("โรงงาน");
    expect(getRoleDisplayLabel("CUSTOMER")).toContain("ลูกค้า");

    expect(canPlaceSaAssistedOrder("ACTIVE")).toBe(true);
    expect(canPlaceSaAssistedOrder("PENDING")).toBe(false);
    expect(canPlaceSaAssistedOrder("SUSPENDED")).toBe(false);
    expect(canPlaceSaAssistedOrder("EXPIRED")).toBe(false);
  });
});

describe("auth schemas for all 5 user types", () => {
  it("normalizes email, staff username, and Thai phone identifiers", () => {
    expect(normalizeLoginIdentifier("Admin")).toEqual({
      kind: "email",
      value: "admin@steakboss.local",
    });
    expect(normalizeLoginIdentifier("factory@steakboss.local")).toEqual({
      kind: "email",
      value: "factory@steakboss.local",
    });
    expect(normalizeLoginIdentifier("089-111-2222")).toEqual({
      kind: "phone",
      value: "0891112222",
    });
    expect(normalizeLoginIdentifier("+66891112222")).toEqual({
      kind: "phone",
      value: "0891112222",
    });
  });

  it("accepts both staff login and customer email/phone login payloads", () => {
    const staffLogin = loginRequestSchema.safeParse({
      mode: "staff",
      email: "dc@steakboss.local",
      password: "dc1234",
    });
    expect(staffLogin.success).toBe(true);

    const custPhoneLogin = loginRequestSchema.safeParse({
      mode: "customer",
      identifier: "089-333-4444",
      password: "cust1234",
    });
    expect(custPhoneLogin.success).toBe(true);

    const reg = registerCustomerSchema.safeParse({
      name: "คุณสมชาย",
      phone: "089-333-4444",
      email: "somchai@example.com",
      password: "password123",
    });
    expect(reg.success).toBe(true);

    const badReg = registerCustomerSchema.safeParse({
      name: "ก",
      phone: "123",
      password: "123",
    });
    expect(badReg.success).toBe(false);
  });

  it("validates factory staff update and SA password schemas", () => {
    expect(
      updateFactoryStaffSchema.safeParse({ isActive: false, password: "newpass123" }).success
    ).toBe(true);
    expect(
      updateFactoryStaffSchema.safeParse({ password: "123" }).success
    ).toBe(false);

    expect(
      createSalesAgentSchema.safeParse({
        name: "SA Test",
        phone: "0891112222",
        email: "agent@steakboss.local",
        password: "agent1234",
      }).success
    ).toBe(true);

    expect(
      updateSalesAgentSchema.safeParse({
        password: "newpassword",
      }).success
    ).toBe(true);
  });
});
