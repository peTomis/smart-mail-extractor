import { describe, expect, it } from "vitest";
import { openDatabase } from "@/infrastructure/database/connection";
import { getEmail, insertEmails, listEmails, seedEmails } from "./email.repository";

describe("email repository", () => {
  it("seeds the 300 sample emails into an empty database, once", () => {
    const db = openDatabase(":memory:");
    expect(seedEmails(db)).toBe(300);
    expect(seedEmails(db)).toBe(0);
    expect(listEmails(db)).toHaveLength(300);
  });

  it("returns an email exactly as stored", () => {
    const db = openDatabase(":memory:");
    seedEmails(db);
    expect(getEmail(db, "gen-006")?.from_email).toBe("camille.rost enne@example.fr");
    expect(getEmail(db, "missing")).toBeNull();
  });

  it("never modifies an email that is already stored", () => {
    const db = openDatabase(":memory:");
    seedEmails(db);
    const original = getEmail(db, "gen-001")!;
    expect(insertEmails(db, [{ ...original, body: "changed" }])).toBe(0);
    expect(getEmail(db, "gen-001")?.body).toBe(original.body);
  });
});
