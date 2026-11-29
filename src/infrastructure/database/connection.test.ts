import { describe, expect, it } from "vitest";
import { migrate, openDatabase } from "./connection";
import { MIGRATIONS } from "./migrations";

describe("openDatabase", () => {
  it("applies every migration and records the version", () => {
    const db = openDatabase(":memory:");
    expect(db.pragma("user_version", { simple: true })).toBe(MIGRATIONS.length);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    expect(tables.map((t) => (t as { name: string }).name)).toEqual(
      expect.arrayContaining(["corrections", "emails", "extractions"]),
    );
  });

  it("does nothing when migrating an up-to-date database again", () => {
    const db = openDatabase(":memory:");
    expect(() => migrate(db)).not.toThrow();
    expect(db.pragma("user_version", { simple: true })).toBe(MIGRATIONS.length);
  });

  it("enforces foreign keys", () => {
    const db = openDatabase(":memory:");
    const insert = () =>
      db
        .prepare("INSERT INTO extractions (email_id, provider, model, fingerprint, record_status) VALUES (?, ?, ?, ?, ?)")
        .run("no-such-email", "replay", "m", "f", "ready");
    expect(insert).toThrow(/FOREIGN KEY/);
  });
});
