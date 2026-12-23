import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { localDate } from "../../src/lib/dates";
import { resetDb } from "../helpers/db";

const url = (path: string) => `https://example.com/api/classes/${path}`;
const send = (method: string, path: string, body?: unknown) =>
	SELF.fetch(url(path), { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const today = () => localDate(new Date());

beforeEach(resetDb);

describe("GET /api/classes/:id/attendance", () => {
	it("returns today's roster", async () => {
		const res = await SELF.fetch(url("c1/attendance"));
		expect(res.status).toBe(200);
		const json: any = await res.json();
		expect(json.date).toBe(today());
		expect(json.editable).toBe(true);
		expect(json.students).toEqual([
			{ id: "s1", name: "Ann", status: null, source: null, lastUpdatedBy: null, lastUpdatedDateTime: null },
		]);
		expect(json.summary.notRecorded).toBe(1);
	});

	it("404s for an unknown class and 400s for a bad or future date", async () => {
		expect((await SELF.fetch(url("nope/attendance"))).status).toBe(404);
		expect((await SELF.fetch(url("c1/attendance?date=garbage"))).status).toBe(400);
		expect((await SELF.fetch(url("c1/attendance?date=2999-01-01"))).status).toBe(400);
	});
});

describe("PUT /api/classes/:id/attendance/:date/students/:studentId", () => {
	it("saves a manual status and shows it in the roster", async () => {
		const res = await send("PUT", `c1/attendance/${today()}/students/s1`, { status: "absent", updatedBy: "Ms. R" });
		expect(res.status).toBe(200);
		const roster: any = await (await SELF.fetch(url("c1/attendance"))).json();
		expect(roster.students[0]).toMatchObject({ status: "absent", source: "manual", lastUpdatedBy: "Ms. R" });
	});

	it("validates the body (400)", async () => {
		const d = today();
		expect((await send("PUT", `c1/attendance/${d}/students/s1`, { status: "excused", updatedBy: "x" })).status).toBe(400);
		expect((await send("PUT", `c1/attendance/${d}/students/s1`, { status: "absent" })).status).toBe(400);
	});

	it("409s for a date outside the editable window", async () => {
		const res = await send("PUT", "c1/attendance/2020-01-01/students/s1", { status: "absent", updatedBy: "x" });
		expect(res.status).toBe(409);
		const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM attendance_record").first<{ n: number }>();
		expect(n!.n).toBe(0);
	});
});

describe("POST /api/classes/:id/attendance/:date/absent-unrecorded", () => {
	it("marks unrecorded students absent and reports how many", async () => {
		const res = await send("POST", `c1/attendance/${today()}/absent-unrecorded`, { updatedBy: "Ms. R" });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ created: 1 });
	});

	it("409s for an uneditable date", async () => {
		const res = await send("POST", "c1/attendance/2020-01-01/absent-unrecorded", { updatedBy: "x" });
		expect(res.status).toBe(409);
	});
});
