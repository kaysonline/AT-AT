import { z } from "zod";

const requiredString = (name: string) =>
	z.string({ error: `${name} is required` }).trim().min(1, `${name} is required`);

export const rosterQuerySchema = z.object({
	date: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
		.optional(),
});

// Teachers can set these three by hand; excused is only ever read
export const setStatusBodySchema = z.object(
	{
		status: z.enum(["present", "tardy", "absent"], { error: "status must be present, tardy or absent" }),
		updatedBy: requiredString("updatedBy"),
	},
	{ error: "Body must be a JSON object" },
);

export const markAbsentBodySchema = z.object(
	{ updatedBy: requiredString("updatedBy") },
	{ error: "Body must be a JSON object" },
);

export type SetStatusBody = z.infer<typeof setStatusBodySchema>;
export type MarkAbsentBody = z.infer<typeof markAbsentBodySchema>;
