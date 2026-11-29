import { describe, expect, it } from "vitest";
import {
  validateAccountId,
  validateBillingFrequency,
  validateCount,
  validateEmailAddress,
  validateInvoiceNumber,
  validatePlan,
  validateUpdateType,
} from "./formats";

const ok = (issues: unknown[]) => issues.length === 0;

describe("format checks", () => {
  it("account ID", () => {
    expect(ok(validateAccountId("ACC-73018"))).toBe(true);
    expect(ok(validateAccountId("ACC-7301"))).toBe(false);
    expect(ok(validateAccountId("73018"))).toBe(false);
  });

  it("invoice number", () => {
    expect(ok(validateInvoiceNumber("INV-2026-0042"))).toBe(true);
    expect(ok(validateInvoiceNumber("OR-2026-019"))).toBe(false);
  });

  it("plan, case-insensitive, from the closed list only", () => {
    expect(ok(validatePlan("Business"))).toBe(true);
    expect(ok(validatePlan("pro"))).toBe(true);
    expect(ok(validatePlan("Enterprise"))).toBe(false);
  });

  it("billing frequency and update type from their closed lists", () => {
    expect(ok(validateBillingFrequency("yearly"))).toBe(true);
    expect(ok(validateBillingFrequency("quarterly"))).toBe(false);
    expect(ok(validateUpdateType("bank_account"))).toBe(true);
    expect(ok(validateUpdateType("logo"))).toBe(false);
  });

  it("count must be a whole number above zero", () => {
    expect(ok(validateCount(15))).toBe(true);
    expect(ok(validateCount(0))).toBe(false);
    expect(ok(validateCount(2.5))).toBe(false);
  });

  it("email address", () => {
    expect(ok(validateEmailAddress("finance.denvora@example.org"))).toBe(true);
    expect(ok(validateEmailAddress("amministrazione@example"))).toBe(false);
    expect(ok(validateEmailAddress("camille.rost enne@example.fr"))).toBe(false);
  });
});
