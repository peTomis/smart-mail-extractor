import { describe, expect, it } from "vitest";
import { resolveReply } from "./resolve-reply";

const draft = (text: string) => ({ kind: "draft" as const, text });
const edit = (text: string, basedOn: string | null) => ({ text, basedOn, createdAt: "2026-11-30T12:00:00Z" });

describe("resolveReply", () => {
  it("shows the generated draft when the operator has not edited it", () => {
    expect(resolveReply(draft("Hello"), null)).toEqual({ kind: "reply", text: "Hello", generated: "Hello", edited: false, generatedChanged: false });
  });

  it("shows the operator's text, keeping the generated draft next to it", () => {
    expect(resolveReply(draft("Hello"), edit("Hi there", "Hello"))).toEqual({
      kind: "reply",
      text: "Hi there",
      generated: "Hello",
      edited: true,
      generatedChanged: false,
    });
  });

  it("keeps the operator's text when the generated draft changes, and says it changed", () => {
    expect(resolveReply(draft("Hello, no account needed"), edit("Hi there", "Hello, send your account"))).toMatchObject({
      text: "Hi there",
      generated: "Hello, no account needed",
      generatedChanged: true,
    });
  });

  it("keeps an operator's reply even when no draft is suggested any more", () => {
    expect(resolveReply({ kind: "none", reason: "No reply needed." }, edit("Thanks!", "Hello"))).toMatchObject({
      kind: "reply",
      text: "Thanks!",
      generated: null,
      generatedChanged: true,
    });
  });

  it("explains why there is no reply when there is neither a draft nor an edit", () => {
    expect(resolveReply({ kind: "none", reason: "No reply needed." }, null)).toEqual({ kind: "none", reason: "No reply needed." });
  });
});
