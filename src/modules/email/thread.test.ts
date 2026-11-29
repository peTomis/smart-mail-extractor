import { describe, expect, it } from "vitest";
import { splitThread } from "./thread";

const latest = "Please refund the second payment.\nSophie";

describe("splitThread", () => {
  it.each([
    ["On 13/03/2026 at 15:22, Tallyo Support wrote:"],
    ["On Tue, 17 Mar 2026 at 15:23, Tallyo Support wrote:"],
    ["On 30 March at 15:04, Tallyo Support replied:"],
    ["Le 18 mars 2026 à 16:40, Tallyo Support a écrit :"],
    ["14 April 2026 — Tallyo Sales:"],
    ["2 April, Tallyo Support:"],
    ["31/03/2026 — Tallyo Support:"],
    ["30 March 2026, 09:14 — Tallyo Support:"],
    ["Original enquiry, 27 March:"],
  ])("splits at the reply header %j", (header) => {
    const thread = splitThread(`${latest}\n${header}\n> Earlier message.`);
    expect(thread.latestMessage).toBe(latest);
    expect(thread.quotedHistory).toBe(`${header}\n> Earlier message.`);
  });

  it("splits at an Outlook-style header (From: followed by Sent:)", () => {
    const thread = splitThread(`${latest}\nFrom: Tallyo Support\nSent: Friday, 13 March 2026 15:18\nSubject: Re: Import`);
    expect(thread.latestMessage).toBe(latest);
    expect(thread.quotedHistory?.startsWith("From: Tallyo Support")).toBe(true);
  });

  it("splits at the first quoted line when there is no header", () => {
    const thread = splitThread(`${latest}\n> Hi Sophie,\n> Could you confirm?`);
    expect(thread.latestMessage).toBe(latest);
    expect(thread.quotedHistory).toBe("> Hi Sophie,\n> Could you confirm?");
  });

  it("keeps forwarded content in the latest message, even if it contains From:/Sent:", () => {
    const text = `Why did we receive this invoice?\nForwarded message\nFrom: Tallyo Billing\nSent: 6 April 2026\nDear Dresval Engineering`;
    expect(splitThread(text)).toEqual({ latestMessage: text, quotedHistory: null });
  });

  it("does not split a line that merely mentions a date", () => {
    const text = "We switched to Pro on 01/02/2026.\nThe upgrade went through on the 3rd.";
    expect(splitThread(text)).toEqual({ latestMessage: text, quotedHistory: null });
  });

  it("returns an empty latest message when the email is only quoted text", () => {
    expect(splitThread("> Earlier message only")).toEqual({ latestMessage: "", quotedHistory: "> Earlier message only" });
  });
});
