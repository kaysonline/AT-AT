import { Hono } from "hono";
import { errorHandler } from "./middleware/error-handler";
import ping from "./routes/ping";
import scan from "./routes/scan";
import students from "./routes/students";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>();

app.onError(errorHandler);

app.route("/api/ping", ping);
app.route("/api/scan", scan);
app.route("/api/students", students);

export default app;
