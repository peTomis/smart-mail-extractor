import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DraftReplyCard } from "./draft-reply-card";

const action = async () => ({ error: null, savedAt: null });
const refTo = { emailId: "gen-003", extractionId: 3 };
const card = (reply: Parameters<typeof DraftReplyCard>[0]["reply"]) => renderToStaticMarkup(<DraftReplyCard reply={reply} refTo={refTo} action={action} />);

describe("DraftReplyCard", () => {
  it("shows the generated draft with Edit and Copy", () => {
    const html = card({ kind: "reply", text: "Hello Sophie,\n\nThank you.", generated: "Hello Sophie,\n\nThank you.", edited: false, generatedChanged: false });
    expect(html).toContain("Hello Sophie,");
    expect(html).toContain(">Generated<");
    expect(html).toContain(">Edit<");
    expect(html).toContain(">Copy<");
  });

  it("marks the operator's version as edited", () => {
    const html = card({ kind: "reply", text: "My reply", generated: "Hello", edited: true, generatedChanged: false });
    expect(html).toContain(">Edited<");
    expect(html).toContain("My reply");
    expect(html).not.toContain("has changed");
  });

  it("says when the generated draft changed after the operator's edit, and offers it", () => {
    const html = card({ kind: "reply", text: "My reply", generated: "New draft", edited: true, generatedChanged: true });
    expect(html).toContain("The generated draft has changed since you edited it");
    expect(html).toContain("New draft");
    expect(html).toContain("Use the new draft instead of mine");
  });

  it("explains why there is no reply", () => {
    const html = card({ kind: "none", reason: "This email needs no reply." });
    expect(html).toContain("This email needs no reply.");
    expect(html).not.toContain(">Edit<");
  });
});
