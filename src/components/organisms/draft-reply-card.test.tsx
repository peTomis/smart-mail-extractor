import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DraftReplyCard } from "./draft-reply-card";

describe("DraftReplyCard", () => {
  it("shows the draft in an editable text area with a Copy button", () => {
    const html = renderToStaticMarkup(<DraftReplyCard draft={{ kind: "draft", text: "Hello Sophie,\n\nThank you." }} />);
    expect(html).toContain("<textarea");
    expect(html).toContain("Hello Sophie,");
    expect(html).toContain(">Copy<");
  });

  it("explains why there is no draft", () => {
    const html = renderToStaticMarkup(<DraftReplyCard draft={{ kind: "none", reason: "This email needs no reply." }} />);
    expect(html).toContain("This email needs no reply.");
    expect(html).not.toContain("<textarea");
  });
});
