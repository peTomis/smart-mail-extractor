import { describe, expect, it } from "vitest";
import { inboxUrl, readInboxQuery } from "./inbox-url";

describe("inboxUrl", () => {
  const none = { query: "", statuses: [], intents: [], page: 1, size: 10 };

  it("is the bare path with default values", () => {
    expect(inboxUrl(none)).toBe("/");
    expect(inboxUrl({ ...none, query: "   " })).toBe("/");
  });

  it("repeats a parameter for each selected value, and keeps non-default paging", () => {
    expect(inboxUrl({ query: "late fee", statuses: ["incomplete", "failed"], intents: ["billing_issue"], page: 2, size: 25 })).toBe(
      "/?q=late+fee&status=incomplete&status=failed&intent=billing_issue&page=2&size=25",
    );
  });
});

describe("readInboxQuery", () => {
  const intents = ["billing_issue", "refund_request"];

  it("reads search, repeated filters and paging", () => {
    expect(readInboxQuery({ q: "late fee", status: ["incomplete", "failed"], intent: "billing_issue", page: "2", size: "25" }, intents)).toEqual({
      query: "late fee",
      statuses: ["incomplete", "failed"],
      intents: ["billing_issue"],
      page: 2,
      size: 25,
    });
  });

  it("drops unknown values and falls back to the defaults", () => {
    expect(readInboxQuery({ status: "bogus", intent: "complaint", page: "-3", size: "13" }, intents)).toEqual({
      query: "",
      statuses: [],
      intents: [],
      page: 1,
      size: 10,
    });
  });

  it("round-trips with inboxUrl", () => {
    const q = { query: "x", statuses: ["ready"], intents: ["refund_request"], page: 3, size: 50 };
    const params = Object.fromEntries([...new URLSearchParams(inboxUrl(q).slice(2))].reduce((m, [k, v]) => m.set(k, [...(m.get(k) ?? []), v]), new Map<string, string[]>()));
    expect(readInboxQuery(params, intents)).toEqual(q);
  });
});
