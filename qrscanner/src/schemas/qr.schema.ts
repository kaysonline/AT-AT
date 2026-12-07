import { z } from "zod";

export const qrQuerySchema = z.object({
	format: z.enum(["png", "svg"], { error: "format must be png or svg" }).default("png"),
	// pixels per QR module (PNG only); 10 gives ~330px for a typical student ID
	scale: z.coerce
		.number({ error: "scale must be a number" })
		.int("scale must be an integer")
		.min(2, "scale must be between 2 and 40")
		.max(40, "scale must be between 2 and 40")
		.default(10),
	// download=1 -> Content-Disposition: attachment (browser saves the file)
	download: z
		.enum(["0", "1", "true", "false"])
		.default("0")
		.transform((v) => v === "1" || v === "true"),
});
