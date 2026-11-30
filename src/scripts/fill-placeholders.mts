/**
 * Replaces the placeholders in generated emails (e.g. `[IBAN]`, `[VAT_NUMBER]`)
 * with fictional values, and records every substitution in a manifest.
 *
 * Why: the generator was told to leave sensitive-looking data as placeholders,
 * so that no real IBAN or VAT number could slip into the dataset. Filling them
 * here keeps control over the values: IBANs get a correct country length and
 * mod-97 checksum, and every third IBAN and every third VAT number (in file order)
 * is made invalid on purpose, alternating the kind of defect. The manifest states which ones are valid, so it doubles as the
 * expected result for validation tests.
 *
 * Deterministic: every value is derived from a hash of the email id and the
 * placeholder name, so running the script twice gives the same output.
 *
 * Usage: npm run data:fill-placeholders
 */
import { readFileSync, writeFileSync } from "node:fs";

const RAW_FILE = "data/generated/incoming-email.raw.json";
const OUT_FILE = "data/generated/incoming-email.json";
const MANIFEST_FILE = "data/generated/placeholder-values.json";
/** Every Nth IBAN and every Nth VAT number is made invalid. */
const INVALID_EVERY = 3;

type Email = {
  id: string;
  subject: string;
  from_name: string;
  from_email: string;
  sent_at: string;
  format: "text" | "html";
  body: string;
};

type Country = "IT" | "DE" | "FR" | "NL" | "BE" | "ES";

type Substitution = {
  id: string;
  placeholder: string;
  value: string;
  kind: "iban" | "vat_number" | "other";
  /** Only for IBAN and VAT numbers: whether the value passes validation. */
  valid: boolean | null;
  defect: string | null;
};

// ---------------------------------------------------------------- randomness

function hash(text: string): number {
  // FNV-1a, 32 bit
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small seeded PRNG (mulberry32): same seed, same sequence. */
function rng(seed: string): () => number {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function digits(rand: () => number, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += Math.floor(rand() * 10);
  return s;
}

function letters(rand: () => number, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += String.fromCharCode(65 + Math.floor(rand() * 26));
  return s;
}

function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)];
}

// ---------------------------------------------------------------- countries

const COUNTRIES: readonly Country[] = ["IT", "DE", "FR", "NL", "BE", "ES"];

const COUNTRY_HINTS: Record<Country, RegExp> = {
  IT: /\b(Ital(y|ian)|S\.r\.l\.|SDI)\b/i,
  DE: /\b(German(y)?|GmbH)\b/i,
  FR: /\b(Fran(ce|ç|c)\w*|SAS|SARL)\b/i,
  NL: /\b(Netherlands|Dutch|B\.V\.)\b/i,
  BE: /\b(Belgi(um|an))\b/i,
  ES: /\b(Spain|Spanish|S\.L\.)\b/i,
};

const VAT_RATE: Record<Country, number> = { IT: 22, DE: 19, FR: 20, NL: 21, BE: 21, ES: 21 };

const STREETS: Record<Country, readonly string[]> = {
  IT: ["Via dei Tigli", "Corso Valmora", "Via delle Rondini"],
  DE: ["Lindenweg", "Kastanienallee", "Am Mühlbach"],
  FR: ["Rue des Ormes", "Avenue des Tilleuls", "Chemin du Moulin"],
  NL: ["Kastanjelaan", "Molenstraat", "Zuiderkade"],
  BE: ["Beukenlaan", "Rue du Marché", "Kerkstraat"],
  ES: ["Calle Mayor", "Avenida del Pinar", "Calle de los Olivos"],
};

const CITIES: Record<Country, readonly string[]> = {
  IT: ["Velmora", "Castelrino", "Borgonaro"],
  DE: ["Altenwald", "Kesselbrunn", "Ostermark"],
  FR: ["Saint-Varenne", "Montclair-sur-Lune", "Belvaux"],
  NL: ["Zuidervaart", "Oosterdijk", "Veldhaven"],
  BE: ["Merelbeke-Noord", "Halvoorde", "Steenrode"],
  ES: ["Villanera", "Puerto Selvo", "Castrovalle"],
};

function countryOf(email: Email): Country {
  const text = `${email.subject} ${email.body}`;
  for (const country of COUNTRIES) {
    if (COUNTRY_HINTS[country].test(text)) return country;
  }
  return pick(rng(`country:${email.id}`), COUNTRIES);
}

// ---------------------------------------------------------------- IBAN

/** BBAN structure per country (fictional bank codes, correct lengths). */
function bban(country: Country, rand: () => number): string {
  switch (country) {
    case "IT": return letters(rand, 1) + digits(rand, 10) + digits(rand, 12); // 27
    case "DE": return digits(rand, 18); // 22
    case "FR": return digits(rand, 23); // 27
    case "NL": return letters(rand, 4) + digits(rand, 10); // 18
    case "BE": return digits(rand, 12); // 16
    case "ES": return digits(rand, 20); // 24
  }
}

function mod97(numeric: string): number {
  let rest = 0;
  for (const ch of numeric) rest = (rest * 10 + Number(ch)) % 97;
  return rest;
}

function toNumeric(text: string): string {
  return [...text].map((ch) => (/[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch)).join("");
}

function validIban(country: Country, rand: () => number): string {
  const b = bban(country, rand);
  const check = 98 - mod97(toNumeric(`${b}${country}00`));
  return `${country}${String(check).padStart(2, "0")}${b}`;
}

/** `defect`: 0 = valid, odd = wrong checksum, even = wrong length. */
function iban(country: Country, rand: () => number, defect: number): Omit<Substitution, "id" | "placeholder"> {
  const value = validIban(country, rand);
  if (defect === 0) return { value, kind: "iban", valid: true, defect: null };
  if (defect % 2 === 1) {
    // change the last digit: same length, checksum no longer matches
    const last = Number(value.at(-1));
    return { value: value.slice(0, -1) + String((last + 1) % 10), kind: "iban", valid: false, defect: "wrong checksum" };
  }
  return { value: value.slice(0, -1), kind: "iban", valid: false, defect: "wrong length for the country" };
}

// ---------------------------------------------------------------- VAT number

function validVat(country: Country, rand: () => number): string {
  switch (country) {
    case "IT": return `IT${digits(rand, 11)}`;
    case "DE": return `DE${digits(rand, 9)}`;
    case "FR": return `FR${digits(rand, 2)}${digits(rand, 9)}`;
    case "NL": return `NL${digits(rand, 9)}B${digits(rand, 2)}`;
    case "BE": return `BE0${digits(rand, 9)}`;
    case "ES": return `ES${letters(rand, 1)}${digits(rand, 7)}${letters(rand, 1)}`;
  }
}

/** `defect`: 0 = valid, odd = missing country prefix, even = wrong length. */
function vat(country: Country, rand: () => number, defect: number): Omit<Substitution, "id" | "placeholder"> {
  const value = validVat(country, rand);
  if (defect === 0) return { value, kind: "vat_number", valid: true, defect: null };
  if (defect % 2 === 1) {
    return { value: value.slice(2), kind: "vat_number", valid: false, defect: "missing country prefix" };
  }
  return { value: value.slice(0, -1), kind: "vat_number", valid: false, defect: "wrong number of characters" };
}

// ---------------------------------------------------------------- other values

function euro(value: number): string {
  const [int, dec] = value.toFixed(2).split(".");
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${dec} EUR`;
}

function other(name: string, country: Country, rand: () => number): string {
  const city = pick(rand, CITIES[country]);
  if (/ADDRESS/.test(name)) return `${pick(rand, STREETS[country])} ${1 + Math.floor(rand() * 120)}, ${digits(rand, 5)} ${city}`;
  if (/BIC|SWIFT/.test(name)) return `${letters(rand, 4)}${country}${letters(rand, 2)}`;
  if (/COMPANY_REGISTRATION|REGISTRATION_NUMBER/.test(name)) return `REG-${country}-${digits(rand, 7)}`;
  if (/PURCHASE_ORDER/.test(name)) return `PO-2026-${digits(rand, 4)}`;
  if (/TRANSACTION|REFUND_REFERENCE/.test(name)) return `TRX${digits(rand, 10)}`;
  if (/FISCAL_CODE|TAX_ID/.test(name)) return country === "IT" ? digits(rand, 11) : `${country}${digits(rand, 10)}`;
  if (/RECIPIENT_CODE/.test(name)) return letters(rand, 7);
  if (/EINVOICE/.test(name)) return `0208:${digits(rand, 10)}`;
  if (/COST_CENTER/.test(name)) return `CC-${digits(rand, 4)}`;
  if (/START_DATE/.test(name)) return "01/01/2026";
  if (/END_DATE/.test(name)) return "31/12/2026";
  if (/SIGNATORY_NAME|ACCOUNT_HOLDER/.test(name)) return `${pick(rand, ["Mara", "Jonas", "Elise", "Tomas", "Ilaria", "Pieter"])} ${pick(rand, ["Vandrell", "Korsten", "Melvane", "Ostrava", "Brenzoli", "Dalvik"])}`;
  if (/SIGNATORY_TITLE/.test(name)) return pick(rand, ["Managing Director", "Chief Financial Officer", "Head of Operations"]);
  if (/SUPPLIER_LEGAL_NAME/.test(name)) return TALLYO.legalName;
  // generic reference: initials of the placeholder name, e.g. PARTNER_REFERENCE -> PR-48213
  return `${name.split("_").map((w) => w[0]).join("")}-${digits(rand, 5)}`;
}

// ---------------------------------------------------------------- Tallyo's own data

/** Emails that quote Tallyo's own bank details must agree with each other. */
const TALLYO = {
  legalName: "Tallyo Software B.V.",
  iban: validIban("NL", rng("tallyo:iban")),
  vat: validVat("NL", rng("tallyo:vat")),
  bic: "TALYNL2A",
};
const QUOTES_TALLYO_DETAILS = new Set(["gen-225", "gen-244"]);

// ---------------------------------------------------------------- main

/** Running counters, so that exactly every Nth IBAN / VAT number is invalid. */
const seen = { iban: 0, vat: 0 };

/** 0 for a valid value, otherwise 1, 2, 3… for the 1st, 2nd, 3rd invalid one. */
function defectFor(counter: "iban" | "vat"): number {
  seen[counter]++;
  return seen[counter] % INVALID_EVERY === 0 ? seen[counter] / INVALID_EVERY : 0;
}

function fill(email: Email, manifest: Substitution[]): Email {
  const country = countryOf(email);
  const values = new Map<string, string>();

  const resolve = (placeholder: string): string => {
    const cached = values.get(placeholder);
    if (cached !== undefined) return cached;

    const name = placeholder.slice(1, -1);
    const rand = rng(`${email.id}:${name}`);
    let sub: Omit<Substitution, "id" | "placeholder">;

    if (QUOTES_TALLYO_DETAILS.has(email.id) && name === "IBAN") {
      sub = { value: TALLYO.iban, kind: "iban", valid: true, defect: null };
    } else if (QUOTES_TALLYO_DETAILS.has(email.id) && name === "VAT_NUMBER") {
      sub = { value: TALLYO.vat, kind: "vat_number", valid: true, defect: null };
    } else if (QUOTES_TALLYO_DETAILS.has(email.id) && name === "BIC") {
      sub = { value: TALLYO.bic, kind: "other", valid: null, defect: null };
    } else if (name === "IBAN") {
      sub = iban(country, rand, defectFor("iban"));
    } else if (/VAT_NUMBER$/.test(name)) {
      sub = vat(country, rand, defectFor("vat"));
    } else if (name === "VAT_AMOUNT" || name === "TOTAL_AMOUNT") {
      // gen-281: derived from the net amount stated in the same email
      const net = Number(/Net commission: ([\d.]+,\d{2})/.exec(email.body)?.[1].replace(/\./g, "").replace(",", ".") ?? NaN);
      const tax = Math.round(net * VAT_RATE[country]) / 100;
      sub = { value: euro(name === "VAT_AMOUNT" ? tax : net + tax), kind: "other", valid: null, defect: null };
    } else {
      sub = { value: other(name, country, rand), kind: "other", valid: null, defect: null };
    }

    manifest.push({ id: email.id, placeholder, ...sub });
    values.set(placeholder, sub.value);
    return sub.value;
  };

  const replace = (text: string) => text.replace(/\[[A-Z][A-Z0-9_]{2,}\]/g, resolve);
  return { ...email, subject: replace(email.subject), body: replace(email.body) };
}

const raw: Email[] = JSON.parse(readFileSync(RAW_FILE, "utf8"));
const manifest: Substitution[] = [];
const filled = raw.map((email) => fill(email, manifest));

const leftover = filled.filter((e) => /\[[A-Z][A-Z0-9_]{2,}\]/.test(e.subject + e.body)).map((e) => e.id);
if (leftover.length > 0) throw new Error(`Placeholders left in: ${leftover.join(", ")}`);

writeFileSync(OUT_FILE, JSON.stringify(filled, null, 2) + "\n");
writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + "\n");

const count = (kind: Substitution["kind"], valid: boolean) =>
  manifest.filter((s) => s.kind === kind && s.valid === valid).length;
console.log(
  `${manifest.length} placeholders filled in ${new Set(manifest.map((s) => s.id)).size} emails. ` +
    `IBAN: ${count("iban", true)} valid, ${count("iban", false)} invalid. ` +
    `VAT: ${count("vat_number", true)} valid, ${count("vat_number", false)} invalid.`,
);
