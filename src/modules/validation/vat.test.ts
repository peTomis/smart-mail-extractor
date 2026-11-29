import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateVat } from "./vat";

const codes = (value: string) => validateVat(value).map((i) => i.code);

describe("validateVat", () => {
  it.each(["IT12345678901", "DE123456789", "FR12345678901", "NL123456789B01", "BE0123456789", "ESX1234567Y", "ATU12345678"])(
    "accepts the well-formed VAT number %s",
    (vat) => expect(codes(vat)).toEqual([]),
  );

  it("accepts spaces and dots inside the number", () => {
    expect(codes("IT 123.456.789.01")).toEqual([]);
  });

  it("rejects a number without country prefix", () => {
    expect(codes("12345678901")).toEqual(["vat_prefix"]);
  });

  it("rejects a wrong number of digits for the country", () => {
    expect(codes("IT1234567890")).toEqual(["vat_format"]);
  });

  it("rejects a prefix that is not an EU VAT country", () => {
    expect(codes("US123456789")).toEqual(["vat_country"]);
  });
});

describe("validateVat on the dataset values", () => {
  const manifest: { id: string; value: string; kind: string; valid: boolean }[] = JSON.parse(
    readFileSync("data/generated/placeholder-values.json", "utf8"),
  );
  const vats = manifest.filter((s) => s.kind === "vat_number");

  it("covers both valid and invalid VAT numbers", () => {
    expect(vats.some((s) => s.valid)).toBe(true);
    expect(vats.some((s) => !s.valid)).toBe(true);
  });

  it.each(vats.map((s) => [s.id, s.value, s.valid] as const))("%s: %s is valid = %s", (_id, value, valid) => {
    expect(validateVat(value).length === 0).toBe(valid);
  });
});
