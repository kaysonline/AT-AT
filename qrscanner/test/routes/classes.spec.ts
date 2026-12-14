import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "../helpers/db";

const getClasses = async () => {
	const res = await SELF.fetch("https://example.com/api/classes");
	expect(res.status).toBe(200);
	return ((await res.json()) as { classes: { id: string; name: string }[] }).classes;
};

beforeEach(resetDb);

describe("GET /api/classes", () => {
	it("returns every class once, sorted by name (duplicate names kept apart)", async () => {
		await env.DB.batch([
			env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c2', 'algebra')"),
			env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c3', 'Zoology')"),
			env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c4', 'Algebra')"),
		]);
		expect(await getClasses()).toEqual([
			{ id: "c2", name: "algebra" },
			{ id: "c4", name: "Algebra" },
			{ id: "c1", name: "Class" },
			{ id: "c3", name: "Zoology" },
		]);
	});

	it("returns an empty list when there are no classes", async () => {
		await env.DB.batch([env.DB.prepare("DELETE FROM student"), env.DB.prepare("DELETE FROM classroom")]);
		expect(await getClasses()).toEqual([]);
	});
});
