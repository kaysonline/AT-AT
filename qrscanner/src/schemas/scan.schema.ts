import { z } from "zod";

const requiredString = (name: string) =>
	z.string({ error: `${name} is required` }).trim().min(1, `${name} is required`);

export const scanBodySchema = z.object(
	{
		studentId: requiredString("studentId"),
		scannedBy: requiredString("scannedBy"),
		late: z.boolean({ error: "late must be a boolean" }).default(false),
	},
	{ error: "Body must be a JSON object" },
);

export type ScanBody = z.infer<typeof scanBodySchema>;
