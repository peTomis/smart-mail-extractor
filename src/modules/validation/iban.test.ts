import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateIban } from "./iban";

const codes = (value: string) => validateIban(value).map((i) => i.code);

describe("validateIban", () => {
  it.each(["DE89370400440532013000", "GB82WEST12345698765432", "NL91ABNA0417164300", "BE68539007547034"])(
    "accepts the valid IBAN %s",
    (iban) => expect(codes(iban)).toEqual([]),
  );

  it("accepts an IBAN written in groups of four", () => {
    expect(codes("DE89 3704 0044 0532 0130 00")).toEqual([]);
  });

  it("rejects a wrong check digit", () => {
    expect(codes("DE89370400440532013001")).toEqual(["iban_checksum"]);
  });

  it("rejects a wrong length for the country", () => {
    expect(codes("DE8937040044053201300")).toEqual(["iban_length"]);
  });

  it("rejects an unknown country code", () => {
    expect(codes("ZZ89370400440532013000")).toEqual(["iban_country"]);
  });

  it("rejects text that is not an IBAN at all", () => {
    expect(codes("see attached")).toEqual(["iban_format"]);
  });
});

describe("validateIban on the dataset values", () => {
  // placeholder-values.json states which generated IBANs are valid and which were broken on purpose
  const manifest: { id: string; value: string; kind: string; valid: boolean }[] = JSON.parse(
    readFileSync("data/generated/placeholder-values.json", "utf8"),
  );
  const ibans = manifest.filter((s) => s.kind === "iban");

  it("covers both valid and invalid IBANs", () => {
    expect(ibans.some((s) => s.valid)).toBe(true);
    expect(ibans.some((s) => !s.valid)).toBe(true);
  });

  it.each(ibans.map((s) => [s.id, s.value, s.valid] as const))("%s: %s is valid = %s", (_id, value, valid) => {
    expect(validateIban(value).length === 0).toBe(valid);
  });
});
