import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { scanBodySchema } from "../schemas/scan.schema";
import { recordScan } from "../services/attendance.service";
import type { AppEnv } from "../types";

const scan = new Hono<AppEnv>();

// POST /api/scan  { studentId, scannedBy, classroomId, tardy? }
// 409 if the student is inactive or not in classroomId
// 201 = new record, 200 = already recorded today (idempotent, existing record untouched)
scan.post(
	"/",
	zValidator("json", scanBodySchema, (result, c) => {
		if (!result.success) return c.json({ error: result.error.issues[0].message }, 400);
	}),
	async (c) => {
		const { student, record, created } = await recordScan(c.env.DB, c.req.valid("json"));
		return c.json(
			{
				alreadyScanned: !created,
				student,
				record: {
					id: record.id,
					attendanceDate: record.attendance_date,
					status: record.student_status,
					source: record.source,
					lastUpdatedBy: record.last_updated_by,
					lastUpdatedDateTime: record.last_updated_date_time,
				},
			},
			created ? 201 : 200,
		);
	},
);

export default scan;
