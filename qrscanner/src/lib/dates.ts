export const SCHOOL_TIME_ZONE = "America/Denver"; // Mountain time, handles DST

// YYYY-MM-DD for the given instant in the school's time zone ("en-CA" formats as ISO date)
export const localDate = (d: Date, timeZone = SCHOOL_TIME_ZONE): string =>
	new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// True for a real calendar date written as YYYY-MM-DD (rejects 2026-02-30)
export const isIsoDate = (s: string): boolean => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

// Attendance can be edited for today and the previous attendance date only; never for a future date
export const isEditableDate = (date: string, today: string, previousDate: string | null): boolean =>
	date === today || (previousDate !== null && date === previousDate);
