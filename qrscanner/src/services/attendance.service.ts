import { ConflictError, NotFoundError } from "../errors";
import { localDate } from "../lib/dates";
import type { ScanBody } from "../schemas/scan.schema";

export type AttendanceRow = {
	id: number;
	student_id: string;
	attendance_date: string;
	student_status: string;
	source: string;
	last_updated_by: string;
	last_updated_date_time: string;
};

export type ScanResult = {
	student: { id: string; name: string };
	record: AttendanceRow;
	created: boolean;
};

// Records today's attendance for a student from a QR scan.
// Idempotent: a repeat scan on the same day returns the existing record untouched (created = false).
export async function recordScan(db: D1Database, input: ScanBody, now = new Date()): Promise<ScanResult> {
	const { studentId, scannedBy, classroomId, tardy } = input;

	const student = await db
		.prepare("SELECT id, name, active, classroom_id FROM student WHERE id = ?1")
		.bind(studentId)
		.first<{ id: string; name: string; active: number; classroom_id: string }>();
	if (!student) throw new NotFoundError("Unknown student");
	if (!student.active) throw new ConflictError("Student is inactive");
	// The selected class is only used to validate the scan; it is not stored on the record
	if (student.classroom_id !== classroomId) throw new ConflictError("Student is not in this class");

	const attendanceDate = localDate(now);
	const status = tardy ? "tardy" : "present";

	const insert = await db
		.prepare(
			`INSERT INTO attendance_record
			   (student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time)
			 VALUES (?1, ?2, ?3, 'scan', ?4, ?5)
			 ON CONFLICT (student_id, attendance_date) DO NOTHING`,
		)
		.bind(studentId, attendanceDate, status, scannedBy, now.toISOString())
		.run();
	// changes can exceed 1: the AFTER INSERT trigger also writes a history row
	const created = insert.meta.changes > 0;

	const record = await db
		.prepare("SELECT * FROM attendance_record WHERE student_id = ?1 AND attendance_date = ?2")
		.bind(studentId, attendanceDate)
		.first<AttendanceRow>();
	if (!record) throw new Error("Record not found after insert");

	return { student: { id: student.id, name: student.name }, record, created };
}
