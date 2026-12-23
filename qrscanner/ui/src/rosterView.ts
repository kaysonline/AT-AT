import type { RosterSummary } from "./api";

export const statusLabel = (status: string | null): string => (status ? status[0].toUpperCase() + status.slice(1) : "Not recorded");

// Attendance is complete when nobody is left without a status
export const allAccountedFor = (s: RosterSummary): boolean => s.notRecorded === 0;

export function summaryText(s: RosterSummary): string {
	const total = s.present + s.tardy + s.absent + s.excused + s.notRecorded;
	if (total === 0) return "No students";
	if (allAccountedFor(s)) return "All students accounted for";
	return `${s.notRecorded} of ${total} not recorded yet`;
}

// "2026-12-18" -> "Fri, Dec 18" without going through the device time zone
export function formatDate(iso: string): string {
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
		weekday: "short",
		month: "short",
		day: "numeric",
		timeZone: "UTC",
	});
}

// A swipe marks present: a clearly rightward, mostly horizontal drag. Vertical scrolling never counts.
export const SWIPE_MIN_PX = 60;
export const isSwipeRight = (dx: number, dy: number): boolean =>
	dx >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.5;
