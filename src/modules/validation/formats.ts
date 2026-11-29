import { BILLING_FREQUENCIES, PLANS, UPDATE_TYPES } from "@/modules/extraction/extraction.schema";
import { error, type Issue } from "./issues";

/** Deliberately simple: one "@", no spaces, a dot in the domain. */
export const isValidEmailAddress = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function validateEmailAddress(value: string): Issue[] {
  return isValidEmailAddress(value) ? [] : [error("email_format", `"${value}" is not a valid email address.`)];
}

export function validateAccountId(value: string): Issue[] {
  return /^ACC-\d{5}$/.test(value.trim())
    ? []
    : [error("account_id_format", `"${value}" is not a Tallyo account ID (format ACC-12345).`)];
}

export function validateInvoiceNumber(value: string): Issue[] {
  return /^INV-\d{4}-\d{4}$/.test(value.trim())
    ? []
    : [error("invoice_number_format", `"${value}" is not a Tallyo invoice number (format INV-2026-0042).`)];
}

function oneOf(list: readonly string[], code: string, label: string) {
  return (value: string): Issue[] =>
    list.some((item) => item.toLowerCase() === value.trim().toLowerCase())
      ? []
      : [error(code, `"${value}" is not a valid ${label}: expected one of ${list.join(", ")}.`)];
}

export const validatePlan = oneOf(PLANS, "plan_unknown", "plan");
export const validateBillingFrequency = oneOf(BILLING_FREQUENCIES, "billing_frequency_unknown", "billing frequency");
export const validateUpdateType = oneOf(UPDATE_TYPES, "update_type_unknown", "update type");

export function validateCount(value: number): Issue[] {
  return Number.isInteger(value) && value > 0
    ? []
    : [error("count_invalid", `${value} is not a valid number of people or seats: expected a whole number above zero.`)];
}
