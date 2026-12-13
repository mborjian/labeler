import { describe, expect, it } from "vitest";

import { formatDate, formatNumber, formatPercent, kappaTone } from "./format";

describe("formatNumber", () => {
  it("returns a dash for a missing value", () => {
    expect(formatNumber(null, "en")).toBe("—");
    expect(formatNumber(undefined, "fa")).toBe("—");
  });

  it("uses latin digits for english", () => {
    expect(formatNumber(42, "en")).toBe("42");
    expect(formatNumber("7", "en")).toBe("7");
  });

  it("uses persian digits for persian", () => {
    expect(formatNumber(42, "fa")).toBe("۴۲");
  });

  it("keeps text that is not a number", () => {
    expect(formatNumber("abc", "en")).toBe("abc");
  });
});

describe("formatPercent", () => {
  it("rounds and adds the right suffix", () => {
    expect(formatPercent(55.6, "en")).toBe("56%");
    expect(formatPercent(10, "fa")).toBe("۱۰٪");
  });
});

describe("formatDate", () => {
  it("returns a dash for a missing date", () => {
    expect(formatDate(null, "en")).toBe("—");
  });

  it("keeps the first ten characters of an invalid date", () => {
    expect(formatDate("not-a-date", "en")).toBe("not-a-date");
  });

  it("formats a valid date", () => {
    expect(formatDate("2024-01-05T10:00:00Z", "en")).toContain("2024");
  });
});

describe("kappaTone", () => {
  it("marks a strong agreement green", () => {
    expect(kappaTone(0.85)).toContain("emerald");
  });

  it("marks a weak agreement red", () => {
    expect(kappaTone(0.2)).toContain("rose");
  });

  it("falls back to grey without a value", () => {
    expect(kappaTone(null)).toContain("slate");
  });
});
