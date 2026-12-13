import { afterEach, describe, expect, it } from "vitest";

import { detectLocale } from "./locale";

function fakeWindow(stored: string | null, language: string) {
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: { getItem: () => stored },
    navigator: { language },
  };
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe("detectLocale", () => {
  it("defaults to persian without a browser", () => {
    expect(detectLocale()).toBe("fa");
  });

  it("prefers the stored choice", () => {
    fakeWindow("en", "fa-IR");
    expect(detectLocale()).toBe("en");
  });

  it("detects a persian browser", () => {
    fakeWindow(null, "fa-IR");
    expect(detectLocale()).toBe("fa");
  });

  it("falls back to english", () => {
    fakeWindow(null, "de-DE");
    expect(detectLocale()).toBe("en");
  });

  it("ignores an unknown stored value", () => {
    fakeWindow("fr", "fa-IR");
    expect(detectLocale()).toBe("fa");
  });
});
