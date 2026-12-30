import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { STARTPOS_FEN } from "../elo";
import { createNodeMaia } from "../node";

const state = vi.hoisted(() => ({
	creates: 0,
	releases: 0,
	lastBytesSize: 0,
	lastOptions: undefined as Record<string, unknown> | undefined,
}));

vi.mock("onnxruntime-node", () => {
	class Tensor {
		constructor(
			readonly type: string,
			readonly data: Float32Array,
			readonly dims: readonly number[]
		) {}

		dispose(): void {}
	}

	return {
		Tensor,
		InferenceSession: {
			create(bytes: Uint8Array, options: Record<string, unknown>) {
				state.creates++;
				state.lastBytesSize = bytes.byteLength;
				state.lastOptions = options;

				return Promise.resolve({
					run() {
						const logits_move = new Tensor(
							"float32",
							new Float32Array(4352).fill(-5),
							[1, 4352]
						);
						logits_move.data[12 * 64 + 28] = 8;
						return Promise.resolve({ logits_move });
					},
					release() {
						state.releases++;
						return Promise.resolve();
					},
				});
			},
		},
	};
});

afterEach(() => {
	state.creates = 0;
	state.releases = 0;
	state.lastOptions = undefined;
});

describe("createNodeMaia", () => {
	it("lazily opens one session, merges QDQ/thread options and releases on dispose", async () => {
		const maia = createNodeMaia({
			model: new Uint8Array(128),
			intraOpNumThreads: 2,
			sessionOptions: {
				extra: { session: { disable_quant_qdq: "0" }, graphOptimizationLevel: "all" },
			},
		});
		expect(state.creates).toBe(0);

		await maia.ready();
		const pred = await maia.predict({ fen: STARTPOS_FEN, elo: 1500 });
		expect(state.creates).toBe(1);
		expect(state.lastBytesSize).toBe(128);
		expect(pred.moves[0]?.uci).toBe("e2e4");
		expect(state.lastOptions?.intraOpNumThreads).toBe(2);
		const extra = state.lastOptions?.extra as { session: Record<string, string> };
		expect(extra.session.disable_quant_qdq).toBe("0");

		await maia.dispose();
		expect(state.releases).toBe(1);
	});

	it("defaults disable_quant_qdq to '1' and reads model from a file path", async () => {
		const dir = await mkdtemp(join(tmpdir(), "maia-test-"));
		try {
			const file = join(dir, "model.onnx");
			await writeFile(file, Buffer.from([1, 2, 3, 4, 5]));

			const maia = createNodeMaia({ model: file });
			await maia.move({ fen: STARTPOS_FEN, temperature: 0 });
			expect(state.lastBytesSize).toBe(5);
			const extra = state.lastOptions?.extra as { session: Record<string, string> };
			expect(extra.session.disable_quant_qdq).toBe("1");
			expect("intraOpNumThreads" in (state.lastOptions ?? {})).toBe(false);
			await maia.dispose();
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
