import { describe, expect, it } from "vitest";
import { findDates, validateDate } from "./dates";

// Saturday 14 March 2026, as written by the sender
const sentAt = "2026-03-14T09:12:00+01:00";
const isos = (text: string) => findDates(text, sentAt).map((d) => d.iso);
const codes = (value: string, quote: string | null, pastEvent = false) =>
  validateDate(value, quote, { sentAt, pastEvent }).map((i) => i.code);

describe("findDates", () => {
  it.each([
    ["on 26/02/2026", "2026-02-26"],
    ["on 26.02.2026", "2026-02-26"],
    ["dated 2026-02-26", "2026-02-26"],
    ["the 26th of February", "2026-02-26"],
    ["26 February 2026", "2026-02-26"],
    ["12 Mar 2026", "2026-03-12"],
    ["March 12, 2026", "2026-03-12"],
  ])("reads %j as %s", (text, iso) => {
    expect(isos(text)).toContain(iso);
  });

  it("uses the year of the email when the text gives none", () => {
    expect(isos("renewal on 1 April")).toEqual(["2026-04-01"]);
  });

  it.each([
    ["yesterday", "2026-03-13"],
    ["today", "2026-03-14"],
    ["tomorrow", "2026-03-15"],
    ["last Tuesday", "2026-03-10"],
    ["next Monday", "2026-03-16"],
    ["by the end of the month", "2026-03-31"],
  ])("resolves the relative date %j from the sending date", (text, iso) => {
    expect(findDates(text, sentAt)).toEqual([{ iso, relative: true, ambiguous: false }]);
  });

  it("marks numeric dates whose day and month could be swapped as ambiguous", () => {
    expect(findDates("03/04/2026", sentAt)).toEqual([{ iso: "2026-04-03", relative: false, ambiguous: true }]);
    expect(findDates("26/02/2026", sentAt)[0].ambiguous).toBe(false);
  });

  it("ignores impossible dates", () => {
    expect(isos("31/02/2026")).toEqual([]);
  });
});

describe("validateDate", () => {
  it("accepts a date that matches the quote", () => {
    expect(codes("2026-02-26", "It was definitely the 26th of February", true)).toEqual([]);
  });

  it("rejects a date that is not the one in the quote", () => {
    expect(codes("2026-02-26", "one successful payment on 24/02/2026", true)).toEqual(["date_not_in_quote"]);
  });

  it("rejects an impossible calendar date", () => {
    expect(codes("2026-02-31", null)).toEqual(["date_invalid"]);
  });

  it("checks a relative date against the sending date, not against the model", () => {
    expect(codes("2026-03-13", "Another €49 yesterday.", true)).toEqual([]);
    expect(codes("2026-03-12", "Another €49 yesterday.", true)).toEqual(["date_not_in_quote"]);
  });

  it("warns when the quote contains no date the code can read", () => {
    expect(codes("2026-03-31", "around the end of the quarter")).toEqual(["date_unverifiable"]);
  });

  it("warns when a numeric date is ambiguous", () => {
    expect(codes("2026-04-03", "effective 03/04/2026")).toEqual(["date_ambiguous"]);
  });

  it("does not warn when the other reading is impossible: a charge after the email was sent", () => {
    // 05/03/2026 as month/day is 3 May, after the email (14 March): only 5 March is possible.
    expect(codes("2026-03-05", "charged on 05/03/2026", true)).toEqual([]);
    // As month/day 02/03/2026 is 3 February, before the email: still ambiguous.
    expect(codes("2026-03-02", "charged on 02/03/2026", true)).toEqual(["date_ambiguous"]);
  });

  it("warns when a deadline without a year lands before the email: the year was assumed", () => {
    expect(codes("2026-01-05", "by 5 January")).toEqual(["date_year_assumed"]);
    // an explicit year, or an event in the past, is not a problem
    expect(codes("2026-01-05", "by 5 January 2026")).toEqual([]);
    expect(codes("2026-01-05", "charged on 5 January", true)).toEqual([]);
  });

  it("warns when an event date is later than the email", () => {
    expect(codes("2026-03-20", "charged on 20/03/2026", true)).toEqual(["date_after_email"]);
    expect(codes("2026-03-20", "effective 20/03/2026", false)).toEqual([]);
  });
});
