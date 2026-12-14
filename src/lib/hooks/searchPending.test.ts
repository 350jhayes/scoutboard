import { describe, expect, it } from "vitest";
import { isSearchPending } from "./searchPending";

const base = { enabled: true, isFetching: false, minLength: 2 };

describe("isSearchPending", () => {
  it("is pending while the debounce hasn't caught up with what was typed", () => {
    expect(isSearchPending({ ...base, query: "jessup", term: "jes" })).toBe(true);
    expect(isSearchPending({ ...base, query: "jessup", term: "" })).toBe(true);
  });

  it("is pending while the request for the current term is in flight", () => {
    expect(isSearchPending({ ...base, query: "jessup", term: "jessup", isFetching: true })).toBe(
      true,
    );
  });

  it("settles once the current term has an answer", () => {
    expect(isSearchPending({ ...base, query: "jessup", term: "jessup" })).toBe(false);
  });

  it("never searches short queries or a closed palette", () => {
    expect(isSearchPending({ ...base, query: "j", term: "", isFetching: true })).toBe(false);
    expect(isSearchPending({ ...base, enabled: false, query: "jessup", term: "j" })).toBe(false);
  });
});
