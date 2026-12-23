import { BadRequestError, ConflictError, NotFoundError } from "../errors";
import { isEditableDate, isIsoDate, localDate } from "../lib/dates";

export type RosterStudent = {
	id: string;
	name: string;
	// null = not recorded (no record, or a voided one)
	status: string | null;
	source: string | null;
	lastUpdatedBy: string | null;
	lastUpdatedDateTime: string | null;
};

export type RosterSummary = {
	present: number;
	tardy: number;
	absent: number;
	excused: number;
	notRecorded: number;
};

export type Roster = {
	classroomId: string;
	date: string;
	today: string;
	previousDate: string | null;
	editable: boolean;
	students: RosterStudent[];
	summary: RosterSummary;
};

async function requireClass(db: D1Database, classroomId: string) {
	const row = await db.prepare("SELECT id FROM classroom WHERE id = ?1").bind(classroomId).first();
	if (!row) throw new NotFoundError("Unknown class");
}

// Most recent date before today with an attendance record for an active student in the class
async function previousAttendanceDate(db: D1Database, classroomId: string, today: string): Promise<string | null> {
	const row = await db
		.prepare(
			`SELECT MAX(r.attendance_date) AS d
			   FROM attendance_record r JOIN student s ON s.id = r.student_id
			  WHERE s.classroom_id = ?1 AND s.active = 1 AND r.attendance_date < ?2`,
		)
		.bind(classroomId, today)
		.first<{ d: string | null }>();
	return row?.d ?? null;
}

// Validates the date and the class, and says whether the date can be edited
async function editWindow(db: D1Database, classroomId: string, date: string, now: Date) {
	if (!isIsoDate(date)) throw new BadRequestError("date must be YYYY-MM-DD");
	await requireClass(db, classroomId);
	const today = localDate(now);
	const previousDate = await previousAttendanceDate(db, classroomId, today);
	return { today, previousDate, editable: isEditableDate(date, today, previousDate) };
}

export async function getRoster(db: D1Database, classroomId: string, date?: string, now = new Date()): Promise<Roster> {
	const today = localDate(now);
	const day = date ?? today;
	if (!isIsoDate(day)) throw new BadRequestError("date must be YYYY-MM-DD");
	await requireClass(db, classroomId);
	if (day > today) throw new BadRequestError("date can't be in the future");

	const previousDate = await previousAttendanceDate(db, classroomId, today);
	const { results } = await db
		.prepare(
			`SELECT s.id, s.name, r.student_status, r.source, r.last_updated_by, r.last_updated_date_time
			   FROM student s
			   LEFT JOIN attendance_record r ON r.student_id = s.id AND r.attendance_date = ?2
			  WHERE s.classroom_id = ?1 AND s.active = 1
			  ORDER BY s.name COLLATE NOCASE, s.id`,
		)
		.bind(classroomId, day)
		.all<{
			id: string;
			name: string;
			student_status: string | null;
			source: string | null;
			last_updated_by: string | null;
			last_updated_date_time: string | null;
		}>();

	const summary: RosterSummary = { present: 0, tardy: 0, absent: 0, excused: 0, notRecorded: 0 };
	const students = results.map((r): RosterStudent => {
		const st = r.student_status;
		const recorded = st !== null && st !== "voided";
		if (!recorded) summary.notRecorded++;
		else if (st in summary) summary[st as keyof RosterSummary]++;
		return {
			id: r.id,
			name: r.name,
			status: recorded ? r.student_status : null,
			source: recorded ? r.source : null,
			lastUpdatedBy: recorded ? r.last_updated_by : null,
			lastUpdatedDateTime: recorded ? r.last_updated_date_time : null,
		};
	});

	return {
		classroomId,
		date: day,
		today,
		previousDate,
		editable: isEditableDate(day, today, previousDate),
		students,
		summary,
	};
}

export type SetStatusInput = {
	classroomId: string;
	studentId: string;
	date: string;
	status: "present" | "tardy" | "absent";
	updatedBy: string;
};

// Manual override for one student. One row per student per date: an existing record is updated in
// place, and the AFTER UPDATE trigger keeps the earlier value in attendance_history.
export async function setStatus(db: D1Database, input: SetStatusInput, now = new Date()) {
	const { classroomId, studentId, date, status, updatedBy } = input;
	const { editable } = await editWindow(db, classroomId, date, now);

	const student = await db
		.prepare("SELECT id, active, classroom_id FROM student WHERE id = ?1")
		.bind(studentId)
		.first<{ id: string; active: number; classroom_id: string }>();
	if (!student) throw new NotFoundError("Unknown student");
	if (!student.active) throw new ConflictError("Student is inactive");
	if (student.classroom_id !== classroomId) throw new ConflictError("Student is not in this class");
	if (!editable) throw new ConflictError("This date can't be edited");

	await db
		.prepare(
			`INSERT INTO attendance_record
			   (student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time)
			 VALUES (?1, ?2, ?3, 'manual', ?4, ?5)
			 ON CONFLICT (student_id, attendance_date) DO UPDATE SET
			   student_status = excluded.student_status,
			   source = 'manual',
			   last_updated_by = excluded.last_updated_by,
			   last_updated_date_time = excluded.last_updated_date_time`,
		)
		.bind(studentId, date, status, updatedBy, now.toISOString())
		.run();

	const record = await db
		.prepare(
			`SELECT student_status AS status, source, last_updated_by AS lastUpdatedBy,
			        last_updated_date_time AS lastUpdatedDateTime
			   FROM attendance_record WHERE student_id = ?1 AND attendance_date = ?2`,
		)
		.bind(studentId, date)
		.first<{ status: string; source: string; lastUpdatedBy: string; lastUpdatedDateTime: string }>();
	if (!record) throw new Error("Record not found after save");
	return { studentId, date, ...record };
}

// Marks every "not recorded" student absent: students with no record get one, voided records are
// replaced. Every other existing record (including excused, or a scan that just landed) is untouched.
export async function markUnrecordedAbsent(
	db: D1Database,
	input: { classroomId: string; date: string; updatedBy: string },
	now = new Date(),
): Promise<{ created: number }> {
	const { classroomId, date, updatedBy } = input;
	const { editable } = await editWindow(db, classroomId, date, now);
	if (!editable) throw new ConflictError("This date can't be edited");

	const { results } = await db
		.prepare(
			`INSERT INTO attendance_record
			   (student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time)
			 SELECT s.id, ?2, 'absent', 'manual', ?3, ?4
			   FROM student s
			  WHERE s.classroom_id = ?1 AND s.active = 1
			 ON CONFLICT (student_id, attendance_date) DO UPDATE SET
			   student_status = 'absent',
			   source = 'manual',
			   last_updated_by = excluded.last_updated_by,
			   last_updated_date_time = excluded.last_updated_date_time
			 WHERE attendance_record.student_status = 'voided'
			 RETURNING student_id`,
		)
		.bind(classroomId, date, updatedBy, now.toISOString())
		.all();
	return { created: results.length };
}
