import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { markAbsentBodySchema, rosterQuerySchema, setStatusBodySchema } from "../schemas/roster.schema";
import { getRoster, markUnrecordedAbsent, setStatus } from "../services/roster.service";
import type { AppEnv } from "../types";

const classes = new Hono<AppEnv>();

// GET /api/classes -> { classes: [{ id, name }] }, sorted by name (case-insensitive), then id
classes.get("/", async (c) => {
	const { results } = await c.env.DB.prepare(
		"SELECT id, name FROM classroom ORDER BY name COLLATE NOCASE, id",
	).all<{ id: string; name: string }>();
	return c.json({ classes: results });
});

const badRequest = (result: { success: boolean; error?: { issues: { message: string }[] } }, c: any) => {
	if (!result.success) return c.json({ error: result.error!.issues[0].message }, 400);
};

// GET /api/classes/:classId/attendance?date=YYYY-MM-DD (default: today)
// -> roster with each active student's status, a summary, and whether the date is editable
classes.get("/:classId/attendance", zValidator("query", rosterQuerySchema, badRequest), async (c) => {
	const { date } = c.req.valid("query");
	return c.json(await getRoster(c.env.DB, c.req.param("classId"), date));
});

// PUT /api/classes/:classId/attendance/:date/students/:studentId  { status, updatedBy }
// 409 if the date is not today or the previous attendance date, or the student is not in the class
classes.put(
	"/:classId/attendance/:date/students/:studentId",
	zValidator("json", setStatusBodySchema, badRequest),
	async (c) => {
		const { status, updatedBy } = c.req.valid("json");
		const record = await setStatus(c.env.DB, {
			classroomId: c.req.param("classId"),
			studentId: c.req.param("studentId"),
			date: c.req.param("date"),
			status,
			updatedBy,
		});
		return c.json({ record });
	},
);

// POST /api/classes/:classId/attendance/:date/absent-unrecorded  { updatedBy } -> { created }
classes.post(
	"/:classId/attendance/:date/absent-unrecorded",
	zValidator("json", markAbsentBodySchema, badRequest),
	async (c) => {
		const { updatedBy } = c.req.valid("json");
		const out = await markUnrecordedAbsent(c.env.DB, {
			classroomId: c.req.param("classId"),
			date: c.req.param("date"),
			updatedBy,
		});
		return c.json(out);
	},
);

export default classes;
