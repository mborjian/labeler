import { describe, expect, it } from "vitest";

import { en, fa, translate } from "./messages";

describe("messages", () => {
  it("has the same keys in both languages", () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });

  it("has no empty entry", () => {
    for (const dictionary of [en, fa]) {
      for (const value of Object.values(dictionary)) {
        expect(value.trim()).not.toBe("");
      }
    }
  });

  it("fills placeholders", () => {
    expect(translate("en", "phase.label", { n: 3 })).toBe("Phase 3");
    expect(translate("fa", "phase.label", { n: "۳" })).toBe("فاز ۳");
    expect(translate("en", "users.count", { n: 2 })).toBe("2 accounts");
  });

  it("keeps a placeholder without a value", () => {
    expect(translate("en", "phase.label")).toBe("Phase {n}");
  });
});
