import { describe, expect, it } from "vitest";
import { isGrounded, quoteIssues } from "./grounding";

const email = "Hello,\nI paid  €49 yesterday.\nAccount ACC-73018.";

describe("grounding", () => {
  it("finds a quote that appears in the email", () => {
    expect(isGrounded("I paid €49 yesterday.", email)).toBe(true);
  });

  it("ignores whitespace differences (line breaks, repeated spaces)", () => {
    expect(isGrounded("€49 yesterday. Account ACC-73018", email)).toBe(true);
  });

  it("does not ignore changes to letters, case or punctuation", () => {
    expect(isGrounded("i paid €49 yesterday", email)).toBe(false);
    expect(isGrounded("I paid 49 € yesterday", email)).toBe(false);
  });

  it("rejects an empty quote", () => {
    expect(isGrounded("   ", email)).toBe(false);
  });

  it("reports an invented quote as an error, and says nothing when there is no quote", () => {
    expect(quoteIssues("Account ACC-99999", email).map((i) => i.code)).toEqual(["quote_not_in_email"]);
    expect(quoteIssues(null, email)).toEqual([]);
  });
});
