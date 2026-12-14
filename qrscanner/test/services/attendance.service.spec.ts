import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { ConflictError, NotFoundError } from "../../src/errors";
import { recordScan } from "../../src/services/attendance.service";
import { resetDb } from "../helpers/db";

beforeEach(resetDb);

describe("recordScan", () => {
	it("creates a present record for an active student", async () => {
		const r = await recordScan(env.DB, { studentId: "s1", scannedBy: "teacher", classroomId: "c1", tardy: false });
		expect(r.created).toBe(true);
		expect(r.student).toEqual({ id: "s1", name: "Ann" });
		expect(r.record.student_status).toBe("present");
		expect(r.record.source).toBe("scan");
	});

	it("records tardy when tardy=true", async () => {
		const r = await recordScan(env.DB, { studentId: "s1", scannedBy: "teacher", classroomId: "c1", tardy: true });
		expect(r.record.student_status).toBe("tardy");
	});

	it("uses the Mountain calendar day for attendance_date", async () => {
		// 2026-11-25 03:00 UTC = 2026-11-24 20:00 MST
		const r = await recordScan(
			env.DB,
			{ studentId: "s1", scannedBy: "t", classroomId: "c1", tardy: false },
			new Date("2026-11-25T03:00:00Z"),
		);
		expect(r.record.attendance_date).toBe("2026-11-24");
	});

	it("is idempotent within a day: second scan returns the first record unchanged", async () => {
		await recordScan(env.DB, { studentId: "s1", scannedBy: "teacher", classroomId: "c1", tardy: false });
		const r = await recordScan(env.DB, { studentId: "s1", scannedBy: "other", classroomId: "c1", tardy: true });
		expect(r.created).toBe(false);
		expect(r.record.student_status).toBe("present");
		expect(r.record.last_updated_by).toBe("teacher");
	});

	it("assigns increasing integer ids and links history to the record", async () => {
		await env.DB.prepare("INSERT INTO student (id, name, classroom_id) VALUES ('s3', 'Cy', 'c1')").run();
		const a = await recordScan(env.DB, { studentId: "s1", scannedBy: "t", classroomId: "c1", tardy: false });
		const b = await recordScan(env.DB, { studentId: "s3", scannedBy: "t", classroomId: "c1", tardy: false });
		expect(Number.isInteger(a.record.id)).toBe(true);
		expect(b.record.id).toBeGreaterThan(a.record.id);
		const hist = await env.DB.prepare(
			"SELECT attendance_record_id FROM attendance_history WHERE attendance_record_id = ?1",
		)
			.bind(a.record.id)
			.all();
		expect(hist.results).toHaveLength(1);
	});

	it("throws NotFoundError for an unknown student", async () => {
		await expect(recordScan(env.DB, { studentId: "nope", scannedBy: "t", classroomId: "c1", tardy: false })).rejects.toBeInstanceOf(
			NotFoundError,
		);
	});

	it("throws ConflictError for an inactive student", async () => {
		await expect(recordScan(env.DB, { studentId: "s2", scannedBy: "t", classroomId: "c1", tardy: false })).rejects.toBeInstanceOf(
			ConflictError,
		);
	});

	it("throws ConflictError when the student is in a different class, even if already checked in", async () => {
		await recordScan(env.DB, { studentId: "s1", scannedBy: "t", classroomId: "c1", tardy: false });
		await expect(
			recordScan(env.DB, { studentId: "s1", scannedBy: "t", classroomId: "c2", tardy: false }),
		).rejects.toThrow("Student is not in this class");
	});
});
