import { resolve } from "node:path";

import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

export default defineConfig({
	build: {
		lib: {
			entry: {
				index: resolve(import.meta.dirname, "lib/index.ts"),
				node: resolve(import.meta.dirname, "lib/node.ts"),
				web: resolve(import.meta.dirname, "lib/web.ts"),
			},
			fileName: (_format, entryName) => `${entryName}.js`,
			formats: ["es"],
		},
		rollupOptions: {
			external: [/^node:/u, "onnxruntime-node", "onnxruntime-web", "onnxruntime-web/wasm"],
		},
		copyPublicDir: false,
	},
	plugins: [dts({ bundleTypes: true, entryRoot: "lib" })],
});
