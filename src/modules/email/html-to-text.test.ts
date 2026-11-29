import { describe, expect, it } from "vitest";
import { htmlToText } from "./html-to-text";

describe("htmlToText", () => {
  it("turns paragraphs and line breaks into new lines", () => {
    expect(htmlToText("<p>Hello,</p><p>first line<br>second line</p>")).toBe("Hello,\nfirst line\nsecond line");
  });

  it("renders list items as dashes", () => {
    expect(htmlToText("<ul><li>One</li><li>Two</li></ul>")).toBe("- One\n- Two");
  });

  it("keeps table columns apart", () => {
    const html = "<table><tr><td>Plan</td><td>Renewal</td></tr><tr><td>Pro</td><td>30/06/2026</td></tr></table>";
    expect(htmlToText(html)).toBe("Plan | Renewal\nPro | 30/06/2026");
  });

  it("decodes named and numeric entities", () => {
    expect(htmlToText("<p>49,00&nbsp;&euro; &amp; 1.234,50 &#8364; &mdash; R&eacute;union</p>")).toBe(
      "49,00 € & 1.234,50 € — R&eacute;union",
    );
  });

  it("drops style and script blocks", () => {
    expect(htmlToText("<style>p{color:red}</style><p>Text</p><script>alert(1)</script>")).toBe("Text");
  });

  it("collapses whitespace and blank lines", () => {
    expect(htmlToText("<div>  a   b  </div>\n\n\n\n<div>c</div>")).toBe("a b\n\nc");
  });
});
