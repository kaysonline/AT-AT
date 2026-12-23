import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { BadRequestError, ConflictError, NotFoundError } from "../../src/errors";
import { recordScan } from "../../src/services/attendance.service";
import { getRoster, markUnrecordedAbsent, setStatus } from "../../src/services/roster.service";
import { resetDb } from "../helpers/db";

// Monday noon Mountain time; the previous Friday has attendance, the weekend does not
const NOW = new Date("2026-12-21T19:00:00Z");
const TODAY = "2026-12-21";
const FRIDAY = "2026-12-18";
const OLDER = "2026-12-10";

const seedRecord = (studentId: string, date: string, status: string, source = "scan") =>
	env.DB.prepare(
		`INSERT INTO attendance_record (student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time)
		 VALUES (?1, ?2, ?3, ?4, 'seed', '2026-12-01T00:00:00Z')`,
	)
		.bind(studentId, date, status, source)
		.run();

const history = async (studentId: string, date: string) =>
	(
		await env.DB.prepare(
			`SELECT h.student_status, h.source FROM attendance_history h
			   JOIN attendance_record r ON r.id = h.attendance_record_id
			  WHERE r.student_id = ?1 AND r.attendance_date = ?2 ORDER BY h.id`,
		)
			.bind(studentId, date)
			.all<{ student_status: string; source: string }>()
	).results;

beforeEach(async () => {
	await resetDb();
	// s1 Ann (active), s2 Bob (inactive) from resetDb; add more
	await env.DB.batch([
		env.DB.prepare("INSERT INTO student (id, name, classroom_id) VALUES ('s3', 'cara', 'c1')"),
		env.DB.prepare("INSERT INTO student (id, name, classroom_id) VALUES ('s4', 'Dev', 'c1')"),
		env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c2', 'Other')"),
		env.DB.prepare("INSERT INTO student (id, name, classroom_id) VALUES ('s5', 'Eve', 'c2')"),
	]);
});

describe("getRoster", () => {
	it("lists each active student of the class once, sorted, with not-recorded as null", async () => {
		await seedRecord("s1", TODAY, "present");
		await seedRecord("s3", TODAY, "tardy");
		const r = await getRoster(env.DB, "c1", undefined, NOW);
		expect(r.date).toBe(TODAY);
		expect(r.students.map((s) => [s.name, s.status])).toEqual([
			["Ann", "present"],
			["cara", "tardy"],
			["Dev", null],
		]);
		expect(r.summary).toEqual({ present: 1, tardy: 1, absent: 0, excused: 0, notRecorded: 1 });
	});

	it("shows excused as excused and voided as not recorded", async () => {
		await seedRecord("s1", TODAY, "excused");
		await seedRecord("s3", TODAY, "voided");
		const r = await getRoster(env.DB, "c1", TODAY, NOW);
		expect(r.students.find((s) => s.id === "s1")!.status).toBe("excused");
		expect(r.students.find((s) => s.id === "s3")!.status).toBeNull();
		expect(r.summary.excused).toBe(1);
		expect(r.summary.notRecorded).toBe(2); // voided s3 + unrecorded s4
	});

	it("finds the previous attendance date across a weekend, and reports editability", async () => {
		await seedRecord("s1", FRIDAY, "present");
		await seedRecord("s1", OLDER, "present");
		expect((await getRoster(env.DB, "c1", TODAY, NOW)).previousDate).toBe(FRIDAY);
		expect((await getRoster(env.DB, "c1", FRIDAY, NOW)).editable).toBe(true);
		expect((await getRoster(env.DB, "c1", OLDER, NOW)).editable).toBe(false);
		expect((await getRoster(env.DB, "c1", "2026-12-20", NOW)).editable).toBe(false);
	});

	it("has no previous date when there are no earlier records", async () => {
		const r = await getRoster(env.DB, "c1", undefined, NOW);
		expect(r.previousDate).toBeNull();
		expect(r.editable).toBe(true);
	});

	it("rejects an unknown class, a future date and a malformed date", async () => {
		await expect(getRoster(env.DB, "nope", undefined, NOW)).rejects.toBeInstanceOf(NotFoundError);
		await expect(getRoster(env.DB, "c1", "2026-12-22", NOW)).rejects.toBeInstanceOf(BadRequestError);
		await expect(getRoster(env.DB, "c1", "2026-02-30", NOW)).rejects.toBeInstanceOf(BadRequestError);
	});

	it("returns an empty roster for a class with no active students", async () => {
		await env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c3', 'Empty')").run();
		const r = await getRoster(env.DB, "c3", undefined, NOW);
		expect(r.students).toEqual([]);
	});
});

describe("setStatus", () => {
	const base = { classroomId: "c1", studentId: "s4", date: TODAY, status: "absent" as const, updatedBy: "Ms. R" };

	it("creates a manual absent record for an unscanned student", async () => {
		const out = await setStatus(env.DB, base, NOW);
		expect(out).toMatchObject({ status: "absent", source: "manual", lastUpdatedBy: "Ms. R" });
	});

	it("overrides a scanned record in place, keeping every earlier value in history", async () => {
		await recordScan(env.DB, { studentId: "s1", scannedBy: "t", classroomId: "c1", tardy: false }, NOW);
		await setStatus(env.DB, { ...base, studentId: "s1" }, NOW);
		await setStatus(env.DB, { ...base, studentId: "s1", status: "present" }, NOW);
		const rows = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance_record WHERE student_id = 's1'").first<{ n: number }>();
		expect(rows!.n).toBe(1);
		expect(await history("s1", TODAY)).toEqual([
			{ student_status: "present", source: "scan" },
			{ student_status: "absent", source: "manual" },
			{ student_status: "present", source: "manual" },
		]);
	});

	it("adds no history entry when the same manual status is saved again", async () => {
		await setStatus(env.DB, base, NOW);
		await setStatus(env.DB, base, NOW);
		expect(await history("s4", TODAY)).toEqual([{ student_status: "absent", source: "manual" }]);
	});

	it("overrides excused and voided records", async () => {
		await seedRecord("s1", TODAY, "excused");
		await seedRecord("s3", TODAY, "voided");
		expect((await setStatus(env.DB, { ...base, studentId: "s1", status: "present" }, NOW)).status).toBe("present");
		expect((await setStatus(env.DB, { ...base, studentId: "s3", status: "tardy" }, NOW)).status).toBe("tardy");
	});

	it("accepts today and the previous attendance date, rejects older and future dates", async () => {
		await seedRecord("s1", FRIDAY, "present");
		await expect(setStatus(env.DB, { ...base, date: FRIDAY }, NOW)).resolves.toBeTruthy();
		await seedRecord("s1", OLDER, "present");
		await expect(setStatus(env.DB, { ...base, date: OLDER }, NOW)).rejects.toBeInstanceOf(ConflictError);
		await expect(setStatus(env.DB, { ...base, date: "2026-12-22" }, NOW)).rejects.toBeInstanceOf(ConflictError);
	});

	it("rejects an inactive student, another class's student and an unknown student", async () => {
		await expect(setStatus(env.DB, { ...base, studentId: "s2" }, NOW)).rejects.toBeInstanceOf(ConflictError);
		await expect(setStatus(env.DB, { ...base, studentId: "s5" }, NOW)).rejects.toBeInstanceOf(ConflictError);
		await expect(setStatus(env.DB, { ...base, studentId: "zzz" }, NOW)).rejects.toBeInstanceOf(NotFoundError);
	});
});

describe("markUnrecordedAbsent", () => {
	const input = { classroomId: "c1", date: TODAY, updatedBy: "Ms. R" };

	it("marks only unrecorded students, replaces voided, and leaves other records alone", async () => {
		await seedRecord("s1", TODAY, "present");
		await seedRecord("s3", TODAY, "voided");
		await env.DB.prepare("INSERT INTO student (id, name, classroom_id) VALUES ('s6', 'Fay', 'c1')").run();
		await seedRecord("s6", TODAY, "excused");
		const out = await markUnrecordedAbsent(env.DB, input, NOW);
		expect(out.created).toBe(2); // s3 (voided) and s4 (no record)
		const r = await getRoster(env.DB, "c1", TODAY, NOW);
		expect(Object.fromEntries(r.students.map((s) => [s.id, s.status]))).toEqual({
			s1: "present",
			s3: "absent",
			s4: "absent",
			s6: "excused",
		});
		expect(r.summary.notRecorded).toBe(0);
	});

	it("rejects dates that can't be edited", async () => {
		await expect(markUnrecordedAbsent(env.DB, { ...input, date: OLDER }, NOW)).rejects.toBeInstanceOf(ConflictError);
	});
});
