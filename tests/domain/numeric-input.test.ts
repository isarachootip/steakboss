import { describe, expect, it } from "vitest";
import {
  formatInitialDecimal,
  parseDecimalValue,
  parsePositiveIntValue,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from "@/domain/numeric-input";

describe("numeric-input", () => {
  describe("sanitizeDecimalInput", () => {
    it("allows digits and at most one decimal point with up to 2 decimal places", () => {
      expect(sanitizeDecimalInput("34")).toBe("34");
      expect(sanitizeDecimalInput("0.23")).toBe("0.23");
      expect(sanitizeDecimalInput("25.")).toBe("25.");
      expect(sanitizeDecimalInput("25.567")).toBe("25.56");
      expect(sanitizeDecimalInput("12.3.4")).toBe("12.34");
      expect(sanitizeDecimalInput("abc-12.5x")).toBe("12.5");
      expect(sanitizeDecimalInput("")).toBe("");
    });
  });

  describe("sanitizeIntegerInput", () => {
    it("keeps digits only", () => {
      expect(sanitizeIntegerInput("15")).toBe("15");
      expect(sanitizeIntegerInput("1.5abc-2")).toBe("152");
      expect(sanitizeIntegerInput("")).toBe("");
    });
  });

  describe("parseDecimalValue", () => {
    it("parses valid decimal strings and defaults empty/invalid to 0", () => {
      expect(parseDecimalValue("")).toBe(0);
      expect(parseDecimalValue(".")).toBe(0);
      expect(parseDecimalValue("0.23")).toBe(0.23);
      expect(parseDecimalValue("120.5")).toBe(120.5);
      expect(parseDecimalValue("-5")).toBe(0);
    });
  });

  describe("parsePositiveIntValue", () => {
    it("parses positive integers and falls back when empty or zero", () => {
      expect(parsePositiveIntValue("5")).toBe(5);
      expect(parsePositiveIntValue("0", 1)).toBe(1);
      expect(parsePositiveIntValue("", 3)).toBe(3);
    });
  });

  describe("formatInitialDecimal", () => {
    it("returns empty string for zero and stringified number for positive values", () => {
      expect(formatInitialDecimal(0)).toBe("");
      expect(formatInitialDecimal(-1)).toBe("");
      expect(formatInitialDecimal(34)).toBe("34");
      expect(formatInitialDecimal(0.23)).toBe("0.23");
    });
  });
});
