import { Hono } from "hono";
import type { AppEnv } from "../types";

const ping = new Hono<AppEnv>();

ping.get("/", (c) => c.json({ ok: true }));

export default ping;
