import { error, type Issue } from "./issues";

/**
 * EU VAT number formats (country prefix + number structure).
 *
 * Format only: whether the number is actually registered can only be checked
 * with the EU VIES online service, which would break the offline demo
 * (see README "Known limitations").
 */
const VAT_FORMAT: Record<string, RegExp> = {
  AT: /^ATU\d{8}$/,
  BE: /^BE[01]\d{9}$/,
  BG: /^BG\d{9,10}$/,
  CY: /^CY\d{8}[A-Z]$/,
  CZ: /^CZ\d{8,10}$/,
  DE: /^DE\d{9}$/,
  DK: /^DK\d{8}$/,
  EE: /^EE\d{9}$/,
  EL: /^EL\d{9}$/,
  ES: /^ES[A-Z0-9]\d{7}[A-Z0-9]$/,
  FI: /^FI\d{8}$/,
  FR: /^FR[A-HJ-NP-Z0-9]{2}\d{9}$/,
  HR: /^HR\d{11}$/,
  HU: /^HU\d{8}$/,
  IE: /^IE\d{7}[A-W][A-I]?$|^IE\d[A-Z+*]\d{5}[A-W]$/,
  IT: /^IT\d{11}$/,
  LT: /^LT(\d{9}|\d{12})$/,
  LU: /^LU\d{8}$/,
  LV: /^LV\d{11}$/,
  MT: /^MT\d{8}$/,
  NL: /^NL\d{9}B\d{2}$/,
  PL: /^PL\d{10}$/,
  PT: /^PT\d{9}$/,
  RO: /^RO\d{2,10}$/,
  SE: /^SE\d{12}$/,
  SI: /^SI\d{8}$/,
  SK: /^SK\d{10}$/,
};

/** Removes spaces, dots and dashes people use when writing VAT numbers. */
export const normalizeVat = (value: string) => value.replace(/[\s.\-]/g, "").toUpperCase();

export function validateVat(value: string): Issue[] {
  const vat = normalizeVat(value);
  const prefix = vat.slice(0, 2);

  if (!/^[A-Z]{2}/.test(vat)) {
    return [error("vat_prefix", `"${value}" has no country prefix: an EU VAT number starts with the country code (e.g. IT, DE).`)];
  }
  const format = VAT_FORMAT[prefix];
  if (format === undefined) {
    return [error("vat_country", `"${prefix}" is not an EU VAT country prefix.`)];
  }
  if (!format.test(vat)) {
    return [error("vat_format", `"${value}" does not match the ${prefix} VAT number format.`)];
  }
  return [];
}
