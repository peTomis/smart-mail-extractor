import { error, type Issue } from "./issues";

/** IBAN length per country (SEPA countries plus the ones most likely in EU emails). */
const IBAN_LENGTH: Record<string, number> = {
  AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24,
  FI: 18, FR: 27, GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21,
  LT: 20, LU: 20, LV: 21, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24,
  SI: 19, SK: 24,
};

/** Removes the spaces people use to group IBAN characters ("IT60 X054 …"). */
export const normalizeIban = (value: string) => value.replace(/\s+/g, "").toUpperCase();

/** ISO 13616 check: move the first four characters to the end, letters to numbers, mod 97 must be 1. */
function mod97(iban: string): number {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of rearranged) {
    const n = /[A-Z]/.test(ch) ? ch.charCodeAt(0) - 55 : Number(ch);
    rest = (n > 9 ? rest * 100 + n : rest * 10 + n) % 97;
  }
  return rest;
}

export function validateIban(value: string): Issue[] {
  const iban = normalizeIban(value);

  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) {
    return [error("iban_format", `"${value}" is not an IBAN: it must start with a country code and two check digits.`)];
  }
  const expected = IBAN_LENGTH[iban.slice(0, 2)];
  if (expected === undefined) {
    return [error("iban_country", `Unknown IBAN country code "${iban.slice(0, 2)}".`)];
  }
  if (iban.length !== expected) {
    return [error("iban_length", `An IBAN for ${iban.slice(0, 2)} has ${expected} characters, this one has ${iban.length}.`)];
  }
  if (mod97(iban) !== 1) {
    return [error("iban_checksum", "The IBAN check digits do not match: the number contains a typo or is invented.")];
  }
  return [];
}
