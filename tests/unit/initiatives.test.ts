import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatDateRange,
  groupByTiming,
  initiativeFrom,
  initiativeIcs,
  isHttpsLink,
  isIsoDate,
  timingOf,
  todayIso,
} from "../../src/lib/initiatives.ts";

const TODAY = "2027-06-19";

describe("timingOf", () => {
  it("classifies by dates, inclusive of start and end", () => {
    assert.equal(timingOf({ startDate: null, endDate: null }, TODAY), "ongoing");
    assert.equal(timingOf({ startDate: "2027-06-19", endDate: null }, TODAY), "now");
    assert.equal(timingOf({ startDate: "2027-06-01", endDate: "2027-06-19" }, TODAY), "now");
    assert.equal(timingOf({ startDate: "2027-06-20", endDate: null }, TODAY), "upcoming");
    assert.equal(timingOf({ startDate: "2027-06-18", endDate: null }, TODAY), "past");
    assert.equal(timingOf({ startDate: "2027-05-01", endDate: "2027-06-18" }, TODAY), "past");
  });
});

describe("groupByTiming", () => {
  it("sorts upcoming soonest first and past most recent first", () => {
    const mk = (title: string, startDate: string | null, endDate: string | null = null) => ({ title, startDate, endDate });
    const g = groupByTiming(
      [mk("late", "2027-09-01"), mk("soon", "2027-07-01"), mk("old", "2026-01-01"), mk("recent", "2027-06-01", "2027-06-10"), mk("open", null), mk("today", TODAY)],
      TODAY,
    );
    assert.deepEqual(g.upcoming.map((i) => i.title), ["soon", "late"]);
    assert.deepEqual(g.past.map((i) => i.title), ["recent", "old"]);
    assert.deepEqual(g.now.map((i) => i.title), ["today"]);
    assert.deepEqual(g.ongoing.map((i) => i.title), ["open"]);
  });
});

describe("dates and links", () => {
  it("accepts only real dates", () => {
    assert.ok(isIsoDate("2028-02-29"));
    for (const bad of ["2027-02-29", "2027-13-01", "19/06/2027", "", null, 20270619]) assert.equal(isIsoDate(bad), false, String(bad));
  });
  it("formats single days and ranges", () => {
    assert.equal(formatDateRange("2027-06-19", null), "19 June 2027");
    assert.equal(formatDateRange("2027-06-19", "2027-06-19"), "19 June 2027");
    assert.equal(formatDateRange("2027-09-01", "2027-09-30"), "1–30 September 2027");
    assert.equal(formatDateRange("2027-08-28", "2027-09-03"), "28 August – 3 September 2027");
    assert.equal(formatDateRange("2027-12-30", "2028-01-02"), "30 December 2027 – 2 January 2028");
    assert.equal(formatDateRange(null, null), null);
  });
  it("only allows https links", () => {
    assert.ok(isHttpsLink("https://example.org/register?x=1"));
    for (const bad of ["http://example.org", "javascript:alert(1)", "https://", "https://exa mple.org", "ftp://x"]) assert.equal(isHttpsLink(bad), false, bad);
  });
  it("today is a UTC date", () => {
    assert.equal(todayIso(new Date("2027-06-19T23:30:00Z")), "2027-06-19");
  });
});

describe("initiativeFrom", () => {
  it("drops invalid values instead of trusting them", () => {
    const i = initiativeFrom("x", { kind: "nope", startDate: "2027-06-19", endDate: "2027-06-01", title: 5, featured: "yes", status: "published" });
    assert.equal(i.kind, "campaign");
    assert.equal(i.endDate, null);
    assert.equal(i.title, "Untitled");
    assert.equal(i.featured, false);
    assert.equal(i.status, "published");
  });
});

describe("initiativeIcs", () => {
  const base = initiativeFrom("abc123", {
    kind: "event", title: "Walk, talk; and learn", summary: "A day of\nawareness", startDate: "2027-06-19", endDate: "2027-06-20",
    location: "Lagos, Nigeria", organiser: "Example Org", timeNote: "10am–4pm WAT", status: "published",
  });
  const ics = initiativeIcs(base, "https://beyondthepain.vercel.app/awareness/abc123", new Date("2027-01-02T03:04:05Z"))!;
  it("is an all-day event ending the day after the last day", () => {
    assert.match(ics, /DTSTART;VALUE=DATE:20270619\r\n/);
    assert.match(ics, /DTEND;VALUE=DATE:20270621\r\n/);
    assert.match(ics, /DTSTAMP:20270102T030405Z\r\n/);
    assert.match(ics, /UID:abc123@beyondthepain\r\n/);
  });
  it("escapes text and uses CRLF line endings", () => {
    assert.ok(ics.includes("SUMMARY:Walk\\, talk\\; and learn\r\n"));
    assert.match(ics, /LOCATION:Lagos\\, Nigeria\r\n/);
    assert.ok(!/[^\r]\n/.test(ics), "bare LF found");
  });
  it("folds long lines to 75 octets", () => {
    const long = initiativeIcs({ ...base, summary: "é".repeat(200) }, "https://x.test/a")!;
    for (const line of long.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  });
  it("returns null without dates", () => {
    assert.equal(initiativeIcs({ ...base, startDate: null }, "https://x.test"), null);
  });
});
