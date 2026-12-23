import { describe, expect, it } from "vitest";
import { isEditableDate, isIsoDate, localDate } from "../../src/lib/dates";

describe("localDate (Mountain time)", () => {
	it("uses the Mountain calendar day, not UTC", () => {
		// 2026-11-25 03:00 UTC = 2026-11-24 20:00 MST
		expect(localDate(new Date("2026-11-25T03:00:00Z"))).toBe("2026-11-24");
		// 2026-11-25 07:00 UTC = 2026-11-25 00:00 MST
		expect(localDate(new Date("2026-11-25T07:00:00Z"))).toBe("2026-11-25");
	});
	it("handles daylight saving (MDT, UTC-6)", () => {
		expect(localDate(new Date("2026-07-01T05:59:00Z"))).toBe("2026-06-30");
		expect(localDate(new Date("2026-07-01T06:00:00Z"))).toBe("2026-07-01");
	});
});

describe("isIsoDate", () => {
	it("accepts real dates and rejects malformed or impossible ones", () => {
		expect(isIsoDate("2026-12-18")).toBe(true);
		expect(isIsoDate("2026-02-30")).toBe(false);
		expect(isIsoDate("2026-1-5")).toBe(false);
		expect(isIsoDate("nope")).toBe(false);
	});
});

describe("isEditableDate", () => {
	it("allows today and the previous attendance date only", () => {
		expect(isEditableDate("2026-12-21", "2026-12-21", "2026-12-18")).toBe(true);
		expect(isEditableDate("2026-12-18", "2026-12-21", "2026-12-18")).toBe(true);
		expect(isEditableDate("2026-12-17", "2026-12-21", "2026-12-18")).toBe(false);
		expect(isEditableDate("2026-12-22", "2026-12-21", "2026-12-18")).toBe(false);
	});
	it("allows only today when there is no previous date", () => {
		expect(isEditableDate("2026-12-20", "2026-12-21", null)).toBe(false);
		expect(isEditableDate("2026-12-21", "2026-12-21", null)).toBe(true);
	});
});
