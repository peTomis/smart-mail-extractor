import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FieldCorrectionForm } from "./correction-form";
import { FieldCard } from "./field-card";

const action = async () => ({ error: null, savedAt: null });
const props = {
  name: "current_plan" as const,
  field: { value: "Pro", sourceQuotes: [], missingReason: null, alternatives: [] },
  modelValue: "Business",
  result: { status: "valid" as const, issues: [] },
  emailId: "gen-003",
  extractionId: 3,
  action,
};

describe("FieldCard", () => {
  it("shows an Edit button, not the form, in view mode", () => {
    const html = renderToStaticMarkup(<FieldCard {...props} edited={false} />);
    expect(html).toContain(">Edit<");
    expect(html).not.toContain("Not in the email");
  });

  it("marks an edited field and shows the model's original value", () => {
    const html = renderToStaticMarkup(<FieldCard {...props} edited />);
    expect(html).toContain(">Edited<");
    expect(html).toContain("Model&#x27;s value: Business");
  });

  it("does not mark a field the operator did not change", () => {
    const html = renderToStaticMarkup(<FieldCard {...props} edited={false} />);
    expect(html).not.toContain("Edited");
    expect(html).not.toContain("Model&#x27;s value");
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
