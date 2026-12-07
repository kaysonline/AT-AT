import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// The UI lives in ui/ and builds into ../public, which wrangler serves as static assets.
export default defineConfig({
	root: import.meta.dirname,
	plugins: [preact(), tailwindcss()],
	build: { outDir: "../public", emptyOutDir: true },
	server: {
		// `npm run dev` (wrangler) must be running for API calls
		proxy: { "/api": "http://localhost:8787" },
	},
});
