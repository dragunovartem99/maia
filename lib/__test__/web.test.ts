import { afterEach, describe, expect, it, vi } from "vitest";

import { STARTPOS_FEN } from "../elo";
import { createWebMaia } from "../web";
import type { WebMaiaRuntime } from "../web";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("createWebMaia", () => {
	it("loads model bytes from URL, sets numThreads and runs inference", async () => {
		const fetchMock = vi.fn<typeof fetch>(() =>
			Promise.resolve(new Response(new Uint8Array(16)))
		);
		vi.stubGlobal("fetch", fetchMock);
		vi.stubGlobal("caches", undefined);

		const createdDims: number[][] = [];
		const ort = {
			Tensor: class {
				readonly data: Float32Array;
				constructor(_type: string, data: Float32Array, dims: number[]) {
					this.data = data;
					createdDims.push(dims);
				}
				dispose(): void {}
			},
			env: { wasm: { numThreads: 0 } },
			InferenceSession: {
				create: () =>
					Promise.resolve({
						run: () => {
							const logits = new Float32Array(4352);
							logits[12 * 64 + 28] = 9;
							return Promise.resolve({ logits_move: { data: logits, dispose() {} } });
						},
						release: () => Promise.resolve(),
					}),
			},
		} as unknown as WebMaiaRuntime;

		const maia = createWebMaia({
			model: "https://example.com/model.onnx",
			numThreads: 4,
			runtime: () => Promise.resolve(ort),
		});
		const move = await maia.move({ fen: STARTPOS_FEN, temperature: 0 });

		expect(move?.uci).toBe("e2e4");
		expect(ort.env.wasm.numThreads).toBe(4);
		expect(createdDims).toContainEqual([1, 64, 12]);
		expect(fetchMock).toHaveBeenCalledWith("https://example.com/model.onnx", {
			signal: undefined,
		});
	});

	it("passes Uint8Array model bytes directly without fetching", async () => {
		const fetchMock = vi.fn<typeof fetch>(() =>
			Promise.resolve(new Response(new Uint8Array(16)))
		);
		vi.stubGlobal("fetch", fetchMock);

		const ort = {
			Tensor: class {
				readonly data: Float32Array;
				constructor(_type: string, data: Float32Array) {
					this.data = data;
				}
				dispose(): void {}
			},
			env: { wasm: { numThreads: 1 } },
			InferenceSession: {
				create: () =>
					Promise.resolve({
						run: () =>
							Promise.resolve({
								logits_move: { data: new Float32Array(4352), dispose() {} },
							}),
						release: () => Promise.resolve(),
					}),
			},
		} as unknown as WebMaiaRuntime;

		const maia = createWebMaia({
			model: new Uint8Array(8),
			runtime: () => Promise.resolve(ort),
		});
		await maia.ready();
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
