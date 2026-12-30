import { describe, expect, it } from "vitest";

import {
	maiaPolicyFromLogits,
	maiaWdlFromLogits,
	maiaWinProbability,
	sampleMaiaMove,
	softmax,
} from "../policy";
import type { MaiaLegalMove } from "../types";

const MOVES: MaiaLegalMove[] = [
	{ from: "e2", to: "e4", uci: "e2e4", san: "e4", index: 0 },
	{ from: "d2", to: "d4", uci: "d2d4", san: "d4", index: 1 },
	{ from: "g1", to: "f3", uci: "g1f3", san: "Nf3", index: 2 },
];

describe("softmax and policy", () => {
	it("is numerically stable and sums to 1", () => {
		const probs = softmax([1000, 1001, 999]);
		expect(probs.reduce((sum, p) => sum + p, 0)).toBeCloseTo(1, 10);
		expect(probs[1]).toBeGreaterThan(probs[0] ?? 0);
		expect(softmax([])).toEqual([]);
	});

	it("maps logits onto candidates and sorts by probability descending", () => {
		const policy = maiaPolicyFromLogits({ moves: MOVES, logits: [1, 4, 2] });
		expect(policy.map((c) => c.uci)).toEqual(["d2d4", "g1f3", "e2e4"]);
		expect(policy[0]?.logit).toBe(4);
		expect(policy.reduce((sum, c) => sum + c.prob, 0)).toBeCloseTo(1, 10);
	});
});

describe("sampleMaiaMove", () => {
	const scored = maiaPolicyFromLogits({ moves: MOVES, logits: [0, 5, -5] });

	it("returns undefined when there are no candidates", () => {
		expect(sampleMaiaMove({ candidates: [] })).toBeUndefined();
	});

	it("picks argmax when temperature <= 0", () => {
		expect(sampleMaiaMove({ candidates: scored, temperature: 0 })?.uci).toBe("d2d4");
	});

	it("always keeps at least the best move for tiny topP and ignores blunder tail", () => {
		const picked = sampleMaiaMove({
			candidates: scored,
			temperature: 1,
			topP: 0.5,
			random: () => 0.999999,
		});
		expect(picked?.uci).toBe("d2d4");
	});

	it("samples from nucleus when topP keeps multiple moves", () => {
		const flat = maiaPolicyFromLogits({ moves: MOVES, logits: [3, 3, -10] });
		const picked = sampleMaiaMove({
			candidates: flat,
			temperature: 1,
			topP: 0.9,
			random: () => 0.99,
		});
		expect(["e2e4", "d2d4"]).toContain(picked?.uci);
	});
});

describe("value head WDL", () => {
	it("maps [loss, draw, win] logits into WDL for side to move", () => {
		const wdl = maiaWdlFromLogits([3, 2, 1]);
		expect(wdl.loss).toBeGreaterThan(wdl.draw);
		expect(wdl.draw).toBeGreaterThan(wdl.win);
		expect(wdl.win + wdl.draw + wdl.loss).toBeCloseTo(1, 10);
		expect(maiaWinProbability(wdl)).toBeCloseTo(wdl.win + 0.5 * wdl.draw, 12);
	});
});
