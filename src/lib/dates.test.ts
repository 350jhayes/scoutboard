import { describe, expect, it } from "vitest";
import { formatAgo, formatDateTime } from "@/lib/dates";

const now = "2027-03-10T12:00:00Z";

describe("formatAgo", () => {
  it.each([
    ["2027-03-10T11:59:30Z", "just now"],
    ["2027-03-10T11:15:00Z", "45m ago"],
    ["2027-03-10T03:00:00Z", "9h ago"],
    ["2027-03-07T12:00:00Z", "3d ago"],
    ["2027-01-02T12:00:00Z", "Jan 2, 2027"],
  ])("%s → %s", (iso, expected) => {
    expect(formatAgo(iso, now)).toBe(expected);
  });
});

describe("formatDateTime", () => {
  it("formats in UTC", () => {
    expect(formatDateTime("2027-03-10T15:05:00Z")).toBe("Mar 10, 2027, 3:05 PM UTC");
  });
});
