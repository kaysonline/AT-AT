import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "../helpers/db";

const scan = (body: unknown) =>
	SELF.fetch("https://example.com/api/scan", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});

beforeEach(resetDb);

describe("POST /api/scan", () => {
	it("marks present and writes a history row", async () => {
		const res = await scan({ studentId: "s1", scannedBy: "teacher", classroomId: "c1" });
		expect(res.status).toBe(201);
		const json: any = await res.json();
		expect(json.alreadyScanned).toBe(false);
		expect(json.record.status).toBe("present");
		expect(json.record.source).toBe("scan");
		const hist = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance_history").first<{ n: number }>();
		expect(hist!.n).toBe(1);
	});

	it("marks tardy when tardy=true", async () => {
		const res = await scan({ studentId: "s1", scannedBy: "teacher", classroomId: "c1", tardy: true });
		expect(res.status).toBe(201);
		expect(((await res.json()) as any).record.status).toBe("tardy");
	});

	it("is idempotent: repeat scan returns existing record unchanged", async () => {
		await scan({ studentId: "s1", scannedBy: "teacher", classroomId: "c1" });
		const res = await scan({ studentId: "s1", scannedBy: "other", classroomId: "c1", tardy: true });
		expect(res.status).toBe(200);
		const json: any = await res.json();
		expect(json.alreadyScanned).toBe(true);
		expect(json.record.status).toBe("present");
		expect(json.record.lastUpdatedBy).toBe("teacher");
		const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance_record").first<{ n: number }>();
		expect(n!.n).toBe(1);
	});

	it("validates input", async () => {
		expect((await scan({ scannedBy: "t", classroomId: "c1" })).status).toBe(400);
		expect((await scan({ studentId: "s1", classroomId: "c1" })).status).toBe(400);
		const noClass = await scan({ studentId: "s1", scannedBy: "t" });
		expect(noClass.status).toBe(400);
		expect(((await noClass.json()) as any).error).toBe("classroomId is required");
		expect((await scan({ studentId: "s1", scannedBy: "t", classroomId: "c1", tardy: "yes" })).status).toBe(400);
		const bad = await SELF.fetch("https://example.com/api/scan", { method: "POST", body: "nope" });
		expect(bad.status).toBe(400);
	});

	it("404 for unknown student, 409 for inactive", async () => {
		expect((await scan({ studentId: "nope", scannedBy: "t", classroomId: "c1" })).status).toBe(404);
		expect((await scan({ studentId: "s2", scannedBy: "t", classroomId: "c1" })).status).toBe(409);
	});

	it("409 when the student is not in the selected class, and nothing is written", async () => {
		await env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c2', 'Other')").run();
		const res = await scan({ studentId: "s1", scannedBy: "t", classroomId: "c2" });
		expect(res.status).toBe(409);
		expect(((await res.json()) as any).error).toBe("Student is not in this class");
		const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance_record").first<{ n: number }>();
		expect(n!.n).toBe(0);
	});
});

describe("scan after a manual override", () => {
	it("returns the existing manual record untouched", async () => {
		await env.DB.prepare(
			`INSERT INTO attendance_record (student_id, attendance_date, student_status, source, last_updated_by, last_updated_date_time)
			 VALUES ('s1', ?1, 'absent', 'manual', 'Ms. R', '2026-12-01T00:00:00Z')`,
		)
			.bind(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date()))
			.run();
		const res = await scan({ studentId: "s1", scannedBy: "teacher", classroomId: "c1" });
		const json: any = await res.json();
		expect(json.alreadyScanned).toBe(true);
		expect(json.record.status).toBe("absent");
		expect(json.record.source).toBe("manual");
	});
});
