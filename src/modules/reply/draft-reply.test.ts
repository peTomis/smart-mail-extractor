import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, RECORDINGS_DIR } from "@/config/env";
import { openDatabase } from "@/infrastructure/database/connection";
import { createReplayProvider } from "@/infrastructure/llm/replay.provider";
import { listEmails, seedEmails } from "@/modules/email/email.repository";
import type { Email } from "@/modules/email/email.schema";
import { ExtractionOutputSchema, type ExtractionOutput, type Intent } from "@/modules/extraction/extraction.schema";
import { buildRecord, type Correction, type StoredExtraction } from "@/modules/record/record";
import { loadRecord, processUnprocessed } from "@/workflows/process-email";
import { draftReply, formatForReply } from "./draft-reply";

const email: Email = {
  id: "t-1",
  subject: "Refund",
  from_name: "Sophie Delvane",
  from_email: "s.delvane@example.net",
  sent_at: "2026-03-14T09:12:00+01:00",
  format: "text",
  body: "",
};

/** The text every quote below comes from (validation checks quotes against it). */
const sourceText = [
  "Account ACC-73018. Invoice INV-2026-0318.",
  "Both transactions were for 89,00 EUR.",
  "IBAN: IT00 not an iban",
  "It was the 26th of February, or maybe 24/02/2026.",
  "Sophie",
  "Please cancel from 03/04/2026.",
  "Please cancel when the quarter is over.",
  "My name is Alice.",
].join("\n");
const ctx = { sentAt: email.sent_at, sourceText, senderName: email.from_name };

const missing = { value: null, source_quote: null, missing_reason: "not mentioned", alternatives: [] };
const present = <T,>(value: T, source_quote: string) => ({ value, source_quote, missing_reason: null, alternatives: [] as { value: T; source_quote: string }[] });

function output(primary: Intent, fields: Partial<ExtractionOutput["fields"]> = {}, secondary: Intent[] = []): ExtractionOutput {
  const empty = Object.fromEntries(Object.keys(ExtractionOutputSchema.shape.fields.shape).map((n) => [n, missing]));
  return {
    intent: { primary, secondary, rationale: "test" },
    summary: "test",
    fields: {
      ...(empty as unknown as ExtractionOutput["fields"]),
      customer_name: present("Sophie", "Sophie"),
      account_ids: { values: [{ value: "ACC-73018", source_quote: "Account ACC-73018." }], missing_reason: null },
      ...fields,
    },
  };
}

const extraction = (out: ExtractionOutput | null): StoredExtraction => ({
  id: 1,
  emailId: "t-1",
  createdAt: "2026-11-30T00:00:00Z",
  provider: "replay",
  model: DEFAULT_MODEL,
  fingerprint: "f",
  stopReason: out ? "end_turn" : "refusal",
  rawOutput: null,
  output: out,
  error: out ? null : "The model declined to process this email.",
});

const draft = (out: ExtractionOutput | null, corrections: Correction[] = []) => draftReply(buildRecord(extraction(out), corrections, ctx), email);
const text = (out: ExtractionOutput, corrections: Correction[] = []) => {
  const d = draft(out, corrections);
  if (d.kind !== "draft") throw new Error(`expected a draft, got: ${d.reason}`);
  return d.text;
};

describe("draftReply", () => {
  it("acknowledges the request with the checked values and signs off", () => {
    const t = text(
      output("refund_request", {
        invoice_number: present("INV-2026-0318", "Invoice INV-2026-0318."),
        refund_amount: present({ amount: 89, currency: "EUR" }, "Both transactions were for 89,00 EUR."),
      }),
    );
    expect(t).toMatch(/^Hello Sophie,/);
    expect(t).toContain("Thank you for your refund request of 89.00 EUR for invoice INV-2026-0318.");
    expect(t).toContain("We will get back to you shortly.");
    expect(t).toMatch(/Kind regards,\nTallyo Support$/);
  });

  it("asks for the missing required data", () => {
    const t = text(output("billing_issue", { account_ids: { values: [], missing_reason: "not mentioned" } }));
    expect(t).toContain("To proceed, could you please send us:\n- your Tallyo account ID (e.g. ACC-12345)");
    expect(t).not.toContain("We will get back to you shortly.");
  });

  it("never states an invalid value: it asks to confirm it instead", () => {
    const t = text(output("refund_request", { iban: present("IT00 not an iban", "IBAN: IT00 not an iban") }));
    expect(t).toContain("the IBAN: the one in your message does not appear to be valid");
    expect(t).not.toContain("IT00");
  });

  it("asks to confirm conflicting values, listing them", () => {
    const t = text(
      output("refund_request", {
        charge_date: {
          value: null,
          source_quote: null,
          missing_reason: "two dates",
          alternatives: [
            { value: "2026-02-26", source_quote: "the 26th of February" },
            { value: "2026-02-24", source_quote: "24/02/2026" },
          ],
        },
      }),
    );
    expect(t).toContain("the date of the charge: your message mentions 26 February 2026 and 24 February 2026");
  });

  it("does not ask again about a conflict the customer already resolved, nor state it", () => {
    const t = text(
      output("refund_request", {
        charge_date: { value: "2026-02-26", source_quote: "the 26th of February", missing_reason: null, alternatives: [{ value: "2026-02-24", source_quote: "24/02/2026" }] },
      }),
    );
    expect(t).not.toContain("confirm");
    expect(t).not.toContain("February");
  });

  it("uses a value set by the operator", () => {
    const corrected: Correction = { id: 1, extractionId: 1, createdAt: "", kind: "set", target: "invoice_number", value: "INV-2026-0999", note: null };
    expect(text(output("billing_issue"), [corrected])).toContain("invoice INV-2026-0999");
  });

  it("does not mention a value that is missing", () => {
    const t = text(output("refund_request"));
    expect(t).toContain("Thank you for your refund request. We are reviewing it.");
  });

  it("greets with the sender's name from the email header when the name was not extracted", () => {
    expect(text(output("how_to_question", { customer_name: missing }))).toMatch(/^Hello Sophie Delvane,/);
  });

  it("notes the secondary requests", () => {
    expect(text(output("cancellation", {}, ["refund_request"]))).toContain("We have also noted your request about a refund.");
  });

  it("suggests no reply for emails that need none, or when there is no extraction", () => {
    expect(draft(output("no_action"))).toMatchObject({ kind: "none" });
    expect(draft(null)).toMatchObject({ kind: "none", reason: expect.stringMatching(/extract the email first/) });
    expect(draftReply(null, email)).toMatchObject({ kind: "none" });
  });
});

describe("draftReply with uncertain values", () => {
  it("does not state a date whose day and month could be swapped: it asks which reading is right", () => {
    const t = text(output("cancellation", { effective_date: present("2026-04-03", "Please cancel from 03/04/2026.") }));
    expect(t).toContain("We have received your cancellation request.");
    expect(t).not.toContain("to take effect on");
    expect(t).toContain("Could you please confirm:\n- the date from which the change should apply: did you mean 3 April 2026 or 4 March 2026?");
  });

  it("neither states nor asks about a value with another warning: the operator checks it", () => {
    const t = text(output("cancellation", { effective_date: present("2026-03-31", "Please cancel when the quarter is over.") }));
    expect(t).not.toContain("31 March");
    expect(t).not.toContain("confirm");
  });

  it("does not greet with a name that is not in its quote: it uses the sender's name", () => {
    const t = text(output("how_to_question", { customer_name: present("Invented Person", "My name is Alice.") }));
    expect(t).toMatch(/^Hello Sophie Delvane,/);
    expect(t).not.toContain("Invented Person");
  });
});

describe("formatForReply", () => {
  it("spells dates out and writes amounts with their currency", () => {
    expect(formatForReply("2026-02-26")).toBe("26 February 2026");
    expect(formatForReply({ amount: 1234.5, currency: "EUR" })).toBe("1234.50 EUR");
    expect(formatForReply({ amount: 49, currency: null })).toBe("49.00");
    expect(formatForReply(["ACC-1", "ACC-2"])).toBe("ACC-1, ACC-2");
  });
});

describe("draftReply on the 300 recorded emails", () => {
  it("asks for something whenever a record is incomplete, and never writes a placeholder", async () => {
    const db = openDatabase(":memory:");
    seedEmails(db);
    await processUnprocessed({ db, provider: createReplayProvider(RECORDINGS_DIR), model: DEFAULT_MODEL });

    for (const e of listEmails(db)) {
      const { record } = loadRecord(db, e.id);
      const d = draftReply(record, e);
      if (d.kind === "none") {
        expect(record?.output?.intent.primary).toBe("no_action");
        continue;
      }
      expect(d.text, e.id).not.toMatch(/\b(null|undefined|NaN)\b|\[object Object\]/);
      if (record?.status === "incomplete") expect(d.text, e.id).toMatch(/To proceed|confirm/);
    }
  });
});
