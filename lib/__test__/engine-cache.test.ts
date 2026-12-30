import { describe, expect, it, vi } from "vitest";

import { STARTPOS_FEN } from "../elo";
import { createMaia } from "../engine";
import type { MaiaRunnerInput, MaiaRunnerOutput } from "../types";
import { createFakeRunner } from "./fakeRunner";

const FENS = Array.from(
	{ length: 8 },
	(_, i) => `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - ${i} ${i + 1}`
);

describe("createMaia serialization and cache", () => {
	it("serializes concurrent runs on a single model session", async () => {
		const fake = createFakeRunner({ delayMs: 5 });
		const maia = createMaia({ runner: fake.runner });

		await Promise.all(FENS.map((fen) => maia.predict({ fen })));
		expect(fake.maxActive()).toBe(1);
	});

	it("caches per (fen, eloSelf, eloOppo), respects cacheSize: 0 and evicts LRU entries", async () => {
		const fake = createFakeRunner({ delayMs: 0 });
		const maia = createMaia({ runner: fake.runner, cacheSize: 2 });

		await maia.predict({ fen: FENS[0]!, elo: 1200 });
		await maia.predict({ fen: FENS[0]!, elo: 1200 });
		expect(fake.calls).toHaveLength(1);

		await maia.predict({ fen: FENS[0]!, eloSelf: 1200, eloOppo: 1800 });
		await maia.predict({ fen: FENS[1]!, elo: 1200 });
		// FENS[0] with 1200/1200 was LRU-evicted (3 entries inserted, capacity 2)
		await maia.predict({ fen: FENS[0]!, elo: 1200 });
		expect(fake.calls).toHaveLength(4);

		const noCache = createMaia({ runner: fake.runner, cacheSize: 0 });
		await noCache.predict({ fen: FENS[0]! });
		await noCache.predict({ fen: FENS[0]! });
		expect(fake.calls).toHaveLength(6);
	});

	it("does not cache failed runs and retries cleanly after an error", async () => {
		const base = createFakeRunner({ delayMs: 0 });
		const run = vi
			.fn<(input: MaiaRunnerInput) => Promise<MaiaRunnerOutput>>()
			.mockRejectedValueOnce(new Error("transient ONNX failure"))
			.mockImplementation((input) => base.runner.run(input));
		const maia = createMaia({ runner: { run } });

		await expect(maia.predict({ fen: STARTPOS_FEN })).rejects.toThrow("transient ONNX failure");
		expect((await maia.predict({ fen: STARTPOS_FEN })).moves.length).toBeGreaterThan(0);
	});
});

describe("createMaia lifecycle", () => {
	it("honours pre-aborted signals and rejects after dispose", async () => {
		const fake = createFakeRunner({ delayMs: 0 });
		const maia = createMaia({ runner: fake.runner });
		const controller = new AbortController();
		controller.abort();

		await expect(
			maia.predict({ fen: STARTPOS_FEN, signal: controller.signal })
		).rejects.toMatchObject({
			name: "AbortError",
		});
		expect(fake.calls).toHaveLength(0);

		const onReady = vi.fn<() => Promise<void>>(() => Promise.resolve());
		const withLifecycle = createMaia({ runner: { ...fake.runner, ready: onReady } });
		await withLifecycle.ready();
		expect(onReady).toHaveBeenCalledTimes(1);

		await maia.dispose();
		await maia.dispose();
		expect(fake.released()).toBe(1);
		await expect(maia.predict({ fen: STARTPOS_FEN })).rejects.toThrow(/disposed/u);
	});
});
