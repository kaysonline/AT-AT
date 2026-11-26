import { Hono } from "hono";

/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

// export default {
// 	async fetch(request, env, ctx): Promise<Response> {
// 		return new Response("Hello World!");
// 	},
// } satisfies ExportedHandler<Env>;

const app = new Hono<{ Bindings: Env}>();

app.get("/api/ping", (c) => c.json({ ok: true }));

const SCHOOL_TIME_ZONE = "America/Denver"; // Mountain time, handles DST

// YYYY-MM-DD for the given instant in the school's time zone ("en-CA" formats as ISO date)
export const localDate = (d: Date, timeZone = SCHOOL_TIME_ZONE): string =>
	new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

type ScanBody = { studentId: string; scannedBy: string; late?: boolean };

type AttendanceRow = {
	id: string;
	student_id: string;
	attendance_date: string;
	student_status: string;
	source: string;
	last_updated_by: string;
	last_updated_date_time: string;
};

const isNonEmptyString = (v: unknown): v is string =>
	typeof v === "string" && v.trim().length > 0;

function parseScanBody(body: unknown): ScanBody | string {
	if (typeof body !== "object" || body === null) return "Body must be a JSON object";
	const { studentId, scannedBy, late } = body as Record<string, unknown>;
	if (!isNonEmptyString(studentId)) return "studentId is required";
	if (!isNonEmptyString(scannedBy)) return "scannedBy is required";
	if (late !== undefined && typeof late !== "boolean") return "late must be a boolean";
	return { studentId: studentId.trim(), scannedBy: scannedBy.trim(), late: late ?? false };
}

// POST /api/scan  { studentId, scannedBy, late? }
// 201 = new record, 200 = already recorded today (idempotent, existing record untouched)
app.post("/api/scan", async (c) => {
	let json: unknown;
	try {
		json = await c.req.json();
	} catch {
		return c.json({ error: "Invalid JSON" }, 400);
	}
	const parsed = parseScanBody(json);
	if (typeof parsed === "string") return c.json({ error: parsed }, 400);
	const { studentId, scannedBy, late } = parsed;

	const student = await c.env.DB.prepare(
		"SELECT id, name, active FROM student WHERE id = ?1"
	)
		.bind(studentId)
		.first<{ id: string; name: string; active: number }>();
	if (!student) return c.json({ error: "Unknown student" }, 404);
	if (!student.active) return c.json({ error: "Student is inactive" }, 409);

	const now = new Date();
	const attendanceDate = localDate(now);
	const status = late ? "late" : "present";

	const insert = await c.env.DB.prepare(
		`INSERT INTO attendance_record
		   (id, student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time)
		 VALUES (?1, ?2, ?3, ?4, 'scan', ?5, ?6)
		 ON CONFLICT (student_id, attendance_date) DO NOTHING`
	)
		.bind(crypto.randomUUID(), studentId, attendanceDate, status, scannedBy, now.toISOString())
		.run();
	// changes can exceed 1: the AFTER INSERT trigger also writes a history row
	const created = insert.meta.changes > 0;

	const record = await c.env.DB.prepare(
		"SELECT * FROM attendance_record WHERE student_id = ?1 AND attendance_date = ?2"
	)
		.bind(studentId, attendanceDate)
		.first<AttendanceRow>();
	if (!record) return c.json({ error: "Record not found after insert" }, 500);

	return c.json(
		{
			alreadyScanned: !created,
			student: { id: student.id, name: student.name },
			record: {
				id: record.id,
				attendanceDate: record.attendance_date,
				status: record.student_status,
				source: record.source,
				lastUpdatedBy: record.last_updated_by,
				lastUpdatedDateTime: record.last_updated_date_time,
			},
		},
		created ? 201 : 200
	);
});

export default app;
