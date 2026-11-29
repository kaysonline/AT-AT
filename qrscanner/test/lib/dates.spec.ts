import { describe, expect, it } from "vitest";
import { localDate } from "../../src/lib/dates";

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
