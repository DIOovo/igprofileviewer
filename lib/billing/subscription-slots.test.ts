import { describe, expect, it } from "vitest";
import { addMonthsClamped, monthlySlotFor, slotKey } from "./subscription-slots";

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

describe("addMonthsClamped", () => {
  it("preserves the complete UTC time-of-day when adding a month", () => {
    expect(addMonthsClamped(new Date("2026-08-21T12:58:55.224Z"), 1).toISOString())
      .toBe("2026-09-21T12:58:55.224Z");
  });

  it("clamps Jan 31 to the last day of a shorter month", () => {
    expect(addMonthsClamped(new Date("2026-01-31T12:58:55.224Z"), 1).toISOString())
      .toBe("2026-02-28T12:58:55.224Z");
  });

  it("honours leap-year February", () => {
    expect(addMonthsClamped(new Date("2028-01-31T12:58:55.224Z"), 1).toISOString())
      .toBe("2028-02-29T12:58:55.224Z");
  });

  it("does not drift cumulatively: Jan 31 + 2 months is Mar 31", () => {
    expect(addMonthsClamped(new Date("2026-01-31T12:58:55.224Z"), 2).toISOString())
      .toBe("2026-03-31T12:58:55.224Z");
  });

  it("anchors every slice to the original annual start", () => {
    const start = new Date("2026-01-31T00:00:00Z");
    expect(iso(addMonthsClamped(start, 1))).toBe("2026-02-28");
    expect(iso(addMonthsClamped(start, 3))).toBe("2026-04-30");
    expect(iso(addMonthsClamped(start, 12))).toBe("2027-01-31");
  });
});

describe("slotKey", () => {
  it("returns the canonical UTC calendar date", () => {
    expect(slotKey(new Date("2026-10-17T00:00:00.000Z"))).toBe("2026-10-17");
    expect(slotKey(new Date("2026-10-17T23:59:59.000Z"))).toBe("2026-10-17");
  });
});

describe("monthlySlotFor", () => {
  const annualStart = new Date("2026-10-17T00:00:00Z");
  const annualEnd = new Date("2027-10-17T00:00:00Z");

  it("returns slice 0 during the first month", () => {
    const slot = monthlySlotFor(annualStart, annualEnd, new Date("2026-10-20T00:00:00Z"));
    expect(slot).not.toBeNull();
    expect(slot?.index).toBe(0);
    expect(iso(slot!.start)).toBe("2026-10-17");
    expect(iso(slot!.end)).toBe("2026-11-17");
  });

  it("returns slice 1 during the second month", () => {
    const slot = monthlySlotFor(annualStart, annualEnd, new Date("2026-11-20T00:00:00Z"));
    expect(slot?.index).toBe(1);
    expect(iso(slot!.start)).toBe("2026-11-17");
    expect(iso(slot!.end)).toBe("2026-12-17");
  });

  it("preserves the annual start time in the current monthly slice", () => {
    const slot = monthlySlotFor(
      new Date("2026-08-21T12:58:55.224Z"),
      new Date("2027-08-21T12:58:55.224Z"),
      new Date("2026-09-26T08:00:00.000Z"),
    );
    expect(slot).not.toBeNull();
    expect(slot?.index).toBe(1);
    expect(slot?.start.toISOString()).toBe("2026-09-21T12:58:55.224Z");
    expect(slot?.end.toISOString()).toBe("2026-10-21T12:58:55.224Z");
  });

  it("clamps slice end to the annual period end when it would overshoot", () => {
    const feb29 = new Date("2028-02-29T00:00:00Z");
    const feb29End = new Date("2029-02-28T00:00:00Z"); // a 365-day year
    // Last slice (index 11) ends on the annual end, never past it.
    const slot = monthlySlotFor(feb29, feb29End, new Date("2029-02-20T00:00:00Z"));
    expect(slot).not.toBeNull();
    expect(iso(slot!.end)).toBe("2029-02-28");
    expect(slot!.end.getTime()).toBeLessThanOrEqual(feb29End.getTime());
  });

  it("returns null once the annual period has ended", () => {
    expect(monthlySlotFor(annualStart, annualEnd, new Date("2027-10-17T00:00:00Z"))).toBeNull();
    expect(monthlySlotFor(annualStart, annualEnd, new Date("2028-01-01T00:00:00Z"))).toBeNull();
  });

  it("returns null before the annual period starts", () => {
    expect(monthlySlotFor(annualStart, annualEnd, new Date("2026-01-01T00:00:00Z"))).toBeNull();
  });
});
