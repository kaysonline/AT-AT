import { describe, expect, it } from "vitest";
import { allAccountedFor, isSwipeRight, statusLabel, summaryText } from "../../ui/src/rosterView";

const sum = (o: Partial<Record<"present" | "tardy" | "absent" | "excused" | "notRecorded", number>>) => ({
	present: 0,
	tardy: 0,
	absent: 0,
	excused: 0,
	notRecorded: 0,
	...o,
});

describe("rosterView", () => {
	it("knows when everyone is accounted for", () => {
		expect(allAccountedFor(sum({ present: 3, absent: 1 }))).toBe(true);
		expect(allAccountedFor(sum({ present: 3, notRecorded: 1 }))).toBe(false);
	});

	it("summarises the roster", () => {
		expect(summaryText(sum({ present: 3, notRecorded: 1 }))).toBe("1 of 4 not recorded yet");
		expect(summaryText(sum({ present: 2 }))).toBe("All students accounted for");
		expect(summaryText(sum({}))).toBe("No students");
	});

	it("labels a missing status as not recorded", () => {
		expect(statusLabel(null)).toBe("Not recorded");
		expect(statusLabel("tardy")).toBe("Tardy");
	});

	it("treats only a clear, mostly horizontal rightward drag as a swipe", () => {
		expect(isSwipeRight(90, 10)).toBe(true);
		expect(isSwipeRight(40, 0)).toBe(false); // too short
		expect(isSwipeRight(-90, 0)).toBe(false); // leftward
		expect(isSwipeRight(80, 70)).toBe(false); // mostly a vertical scroll
	});
});
