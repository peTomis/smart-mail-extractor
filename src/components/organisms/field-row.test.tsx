import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, RECORDINGS_DIR } from "@/config/env";
import { openDatabase } from "@/infrastructure/database/connection";
import { createReplayProvider } from "@/infrastructure/llm/replay.provider";
import { seedEmails } from "@/modules/email/email.repository";
import { loadRecord, processEmail } from "@/workflows/process-email";
import { FieldCorrectionForm } from "./correction-form";
import { groupFields } from "./extraction-panels";
import { FieldRow, fieldLabel } from "./field-row";

const action = async () => ({ error: null, savedAt: null });
const props = {
  name: "current_plan" as const,
  field: { value: "Pro", sourceQuotes: [], missingReason: null, alternatives: [] },
  modelValue: "Business",
  result: { status: "valid" as const, issues: [] },
  required: false,
  emailId: "gen-003",
  extractionId: 3,
  action,
};

describe("FieldRow", () => {
  it("shows the label, the value and an Edit button; no badge for a plain valid value", () => {
    const html = renderToStaticMarkup(<FieldRow {...props} edited={false} />);
    expect(html).toContain(">Current plan<");
    expect(html).toContain(">Pro<");
    expect(html).toContain(">Edit<");
    expect(html).not.toContain(">Valid<");
    expect(html).not.toContain("Not in the email");
  });

  it("marks an edited field and shows the model's original value", () => {
    const html = renderToStaticMarkup(<FieldRow {...props} edited />);
    expect(html).toContain(">Edited<");
    expect(html).toContain("Model&#x27;s value: Business");
  });

  it("flags a required value that is missing, with the reason", () => {
    const html = renderToStaticMarkup(
      <FieldRow
        {...props}
        name="account_ids"
        field={{ value: null, sourceQuotes: [], missingReason: "not mentioned", alternatives: [] }}
        result={{ status: "missing", issues: [] }}
        required
        edited={false}
      />,
    );
    expect(html).toContain(">Required<");
    expect(html).toContain("not mentioned");
    expect(html).not.toContain(">Missing<");
  });
});

describe("FieldCorrectionForm", () => {
  const form = (edited: boolean) =>
    renderToStaticMarkup(
      <FieldCorrectionForm refTo={{ emailId: "gen-003", extractionId: 3, target: "current_plan" }} kind="text" current="Pro" alternatives={[]} edited={edited} action={action} />,
    );

  it("offers to restore the model's value only for an edited field", () => {
    expect(form(true)).toContain("Restore the model&#x27;s value");
    expect(form(false)).not.toContain("Restore");
  });
});

describe("groupFields", () => {
  it("puts conflicts and missing required data first, valid values next, absent ones last", async () => {
    const db = openDatabase(":memory:");
    seedEmails(db);
    const deps = { db, provider: createReplayProvider(RECORDINGS_DIR), model: DEFAULT_MODEL };

    await processEmail(deps, "gen-003"); // refund with a resolved date conflict
    const r3 = loadRecord(db, "gen-003").record!;
    const g3 = groupFields({ ...r3, output: r3.output! });
    expect(g3.attention).toContain("charge_date");
    expect(g3.found).toContain("refund_amount");
    expect(g3.notFound).toContain("invoice_number");

    await processEmail(deps, "gen-005"); // cancellation without an account ID
    const r5 = loadRecord(db, "gen-005").record!;
    const g5 = groupFields({ ...r5, output: r5.output! });
    expect(g5.attention).toContain("account_ids");
    expect(g5.required.has("account_ids")).toBe(true);
    expect(g5.notFound).not.toContain("account_ids");
  });

  it("sorts each group alphabetically by label", async () => {
    const db = openDatabase(":memory:");
    seedEmails(db);
    await processEmail({ db, provider: createReplayProvider(RECORDINGS_DIR), model: DEFAULT_MODEL }, "gen-003");
    const r = loadRecord(db, "gen-003").record!;
    const groups = groupFields({ ...r, output: r.output! });
    for (const group of [groups.attention, groups.found, groups.notFound]) {
      const labels = group.map(fieldLabel);
      expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
    }
  });
});

describe("fieldLabel", () => {
  it("turns a field name into a label", () => {
    expect(fieldLabel("charge_date")).toBe("Charge date");
  });
});
