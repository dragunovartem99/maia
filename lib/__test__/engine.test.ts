import { describe, expect, it } from "vitest";

import { MAIA_ELO_DEFAULT, STARTPOS_FEN } from "../elo";
import { createMaia } from "../engine";
import { createFakeRunner } from "./fakeRunner";

describe("createMaia predict and move", () => {
	it("resolves elo shorthand, explicit overrides and default Elo", async () => {
		const fake = createFakeRunner({ delayMs: 0 });
		const maia = createMaia({ runner: fake.runner });

		expect((await maia.predict({ fen: STARTPOS_FEN, elo: 1800 })).eloSelf).toBe(1800);
		const explicit = await maia.predict({
			fen: STARTPOS_FEN,
			elo: 1800,
			eloSelf: 2100,
			eloOppo: 1400,
		});
		expect([explicit.eloSelf, explicit.eloOppo]).toEqual([2100, 1400]);
		const fallback = await maia.predict({ fen: STARTPOS_FEN, top: 1 });
		expect(fallback.eloSelf).toBe(MAIA_ELO_DEFAULT);
		expect(fake.calls.at(-1)).toMatchObject({
			eloSelf: MAIA_ELO_DEFAULT,
			eloOppo: MAIA_ELO_DEFAULT,
		});
	});

	it("sorts moves, applies top limit and omits WDL when value logits are absent", async () => {
		const fake = createFakeRunner({ delayMs: 0 });
		const maia = createMaia({ runner: fake.runner });

		const pred = await maia.predict({ fen: STARTPOS_FEN, elo: 1500, top: 3 });
		expect(pred.moves).toHaveLength(3);
		expect(pred.moves[0]?.prob).toBeGreaterThan(pred.moves[1]?.prob ?? 0);
		expect(pred.moves.some((m) => m.uci === "e2e4")).toBe(true);
		expect(pred.wdl).toBeUndefined();
		expect(pred.winProbability).toBeUndefined();
		expect(pred.elapsedMs).toBeGreaterThanOrEqual(0);

		expect((await maia.predict({ fen: STARTPOS_FEN, top: 0 })).moves).toEqual([]);
	});

	it("exposes WDL and winProbability from value logits and samples moves from cache", async () => {
		const fake = createFakeRunner({ delayMs: 0, withValue: true });
		const maia = createMaia({ runner: fake.runner });

		const pred = await maia.predict({ fen: STARTPOS_FEN, elo: 1500 });
		expect(pred.wdl?.win).toBeGreaterThan(pred.wdl?.draw ?? 1);
		expect(pred.winProbability).toBeCloseTo(
			(pred.wdl?.win ?? 0) + (pred.wdl?.draw ?? 0) * 0.5,
			12
		);

		const best = await maia.move({ fen: STARTPOS_FEN, elo: 1500, temperature: 0 });
		expect(best?.uci).toBe("e2e4");
		expect(best?.from).toBe("e2");
		expect(best?.to).toBe("e4");
		// predict and move shared the cached base policy
		expect(fake.calls).toHaveLength(1);
	});

	it("handles terminal positions without calling the model", async () => {
		const fake = createFakeRunner({ delayMs: 0 });
		const maia = createMaia({ runner: fake.runner });
		const mate = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";

		expect((await maia.predict({ fen: mate })).moves).toEqual([]);
		expect(await maia.move({ fen: mate })).toBeUndefined();
		expect(fake.calls).toHaveLength(0);
	});

	it("rejects non-finite Elo and invalid FEN with clear errors", async () => {
		const fake = createFakeRunner({ delayMs: 0 });
		const maia = createMaia({ runner: fake.runner });

		await expect(maia.predict({ fen: STARTPOS_FEN, elo: Number.NaN })).rejects.toThrow(
			TypeError
		);
		await expect(maia.predict({ fen: "broken" })).rejects.toThrow(/broken/u);
	});
});
