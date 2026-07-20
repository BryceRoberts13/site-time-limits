import { describe, expect, it } from "vitest";
import { urlMatchesAny, urlMatchesPattern } from "./matching";

describe("urlMatchesPattern", () => {
  it("matches wildcard paths", () => {
    expect(
      urlMatchesPattern("https://www.youtube.com/watch?v=1", "https://www.youtube.com/*"),
    ).toBe(true);
    expect(urlMatchesPattern("https://example.com/", "https://www.youtube.com/*")).toBe(
      false,
    );
  });

  it("matches host wildcards", () => {
    expect(urlMatchesPattern("https://foo.reddit.com/r/x", "https://*.reddit.com/*")).toBe(
      true,
    );
  });
});

describe("urlMatchesAny", () => {
  it("returns true if any pattern matches", () => {
    expect(
      urlMatchesAny("https://a.com/x", ["https://b.com/*", "https://a.com/*"]),
    ).toBe(true);
  });
});
