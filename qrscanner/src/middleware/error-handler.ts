import type { ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { AppError } from "../errors";
import type { AppEnv } from "../types";

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
	if (err instanceof AppError) return c.json({ error: err.message }, err.status);
	// Hono's JSON validator throws a 400 HTTPException for malformed JSON bodies
	if (err instanceof HTTPException) {
		return c.json({ error: err.status === 400 ? "Invalid JSON" : err.message }, err.status);
	}
	console.error(err);
	return c.json({ error: "Internal server error" }, 500);
};
