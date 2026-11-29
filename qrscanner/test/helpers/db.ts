import { env } from "cloudflare:test";

// Clears all tables and seeds one classroom with an active student (s1) and an inactive one (s2).
export async function resetDb() {
	await env.DB.batch([
		env.DB.prepare("DELETE FROM attendance_history"),
		env.DB.prepare("DELETE FROM attendance_record"),
		env.DB.prepare("DELETE FROM student"),
		env.DB.prepare("DELETE FROM classroom"),
		env.DB.prepare("INSERT INTO classroom (id, name) VALUES ('c1', 'Class')"),
		env.DB.prepare("INSERT INTO student (id, name, classroom_id) VALUES ('s1', 'Ann', 'c1')"),
		env.DB.prepare("INSERT INTO student (id, name, classroom_id, active) VALUES ('s2', 'Bob', 'c1', 0)"),
	]);
}
