import { describe, expect, it } from "vitest";
import { canStart } from "../../ui/src/canStart";

const classes = [{ id: "c1" }, { id: "c2" }];

describe("canStart", () => {
	it("requires both a name and a class", () => {
		expect(canStart("Ms. Rivera", "", classes)).toBe(false);
		expect(canStart("", "c1", classes)).toBe(false);
		expect(canStart("", "", classes)).toBe(false);
		expect(canStart("Ms. Rivera", "c1", classes)).toBe(true);
	});

	it("treats a whitespace-only name as blank", () => {
		expect(canStart("   ", "c1", classes)).toBe(false);
	});

	it("rejects a class that isn't in the list, or when the list isn't loaded", () => {
		expect(canStart("Ms. Rivera", "gone", classes)).toBe(false);
		expect(canStart("Ms. Rivera", "c1", null)).toBe(false);
		expect(canStart("Ms. Rivera", "c1", [])).toBe(false);
	});
});
