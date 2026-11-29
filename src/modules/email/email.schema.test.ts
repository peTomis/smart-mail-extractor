import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EmailListSchema, EmailSchema } from "./email.schema";

const dataset = JSON.parse(readFileSync("data/generated/incoming-email.json", "utf8"));

describe("EmailSchema", () => {
  it("accepts every email in the dataset", () => {
    const result = EmailListSchema.safeParse(dataset);
    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.data).toHaveLength(300);
  });

  it("accepts an invalid sender address: it is flagged later by validation, not rejected at ingestion", () => {
    const email = dataset.find((e: { id: string }) => e.id === "gen-006");
    expect(email.from_email).toContain(" ");
    expect(EmailSchema.safeParse(email).success).toBe(true);
  });

  it("rejects a sent_at that is not an ISO datetime with offset", () => {
    expect(EmailSchema.safeParse({ ...dataset[0], sent_at: "12/03/2026" }).success).toBe(false);
  });
});
