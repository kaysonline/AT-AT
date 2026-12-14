import { Hono } from "hono";
import type { AppEnv } from "../types";

const classes = new Hono<AppEnv>();

// GET /api/classes -> { classes: [{ id, name }] }, sorted by name (case-insensitive), then id
classes.get("/", async (c) => {
	const { results } = await c.env.DB.prepare(
		"SELECT id, name FROM classroom ORDER BY name COLLATE NOCASE, id",
	).all<{ id: string; name: string }>();
	return c.json({ classes: results });
});

export default classes;
