import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { NotFoundError } from "../errors";
import { qrPng, qrSvg } from "../lib/qr";
import { qrQuerySchema } from "../schemas/qr.schema";
import type { AppEnv } from "../types";

const students = new Hono<AppEnv>();

const fileSafe = (s: string) =>
	s
		.normalize("NFKD")
		.replace(/[^\w.-]+/g, "_")
		.replace(/^_+|_+$/g, "");

// GET /api/students/:id/qr?format=png|svg&scale=10&download=1
// The QR payload is the student id, which is exactly what POST /api/scan expects.
students.get(
	"/:id/qr",
	zValidator("query", qrQuerySchema, (result, c) => {
		if (!result.success) return c.json({ error: result.error.issues[0].message }, 400);
	}),
	async (c) => {
		const id = c.req.param("id");
		const { format, scale, download } = c.req.valid("query");

		const student = await c.env.DB.prepare("SELECT id, name FROM student WHERE id = ?1")
			.bind(id)
			.first<{ id: string; name: string }>();
		if (!student) throw new NotFoundError("Unknown student");

		const body = format === "svg" ? qrSvg(student.id) : await qrPng(student.id, scale);
		const filename = `${fileSafe(student.name) || "student"}-${fileSafe(student.id)}.${format}`;

		return new Response(body, {
			headers: {
				"Content-Type": format === "svg" ? "image/svg+xml" : "image/png",
				"Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
				"Cache-Control": "private, max-age=3600",
			},
		});
	},
);

export default students;
