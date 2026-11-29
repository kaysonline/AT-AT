export const SCHOOL_TIME_ZONE = "America/Denver"; // Mountain time, handles DST

// YYYY-MM-DD for the given instant in the school's time zone ("en-CA" formats as ISO date)
export const localDate = (d: Date, timeZone = SCHOOL_TIME_ZONE): string =>
	new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
