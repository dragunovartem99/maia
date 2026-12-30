import type { MaiaCandidate, MaiaLegalMove, MaiaWdl } from "./types";

export function softmax(values: ArrayLike<number>): number[] {
	const count = values.length;
	if (count === 0) return [];

	let max = Number.NEGATIVE_INFINITY;
	for (let i = 0; i < count; i++) max = Math.max(max, values[i] ?? Number.NEGATIVE_INFINITY);

	const weights: number[] = [];
	let total = 0;
	for (let i = 0; i < count; i++) {
		const weight = Math.exp((values[i] ?? Number.NEGATIVE_INFINITY) - max);
		weights.push(weight);
		total += weight;
	}

	return weights.map((weight) => (total > 0 ? weight / total : 1 / count));
}

export function maiaPolicyFromLogits({
	moves,
	logits,
}: {
	moves: readonly MaiaLegalMove[];
	logits: ArrayLike<number>;
}): MaiaCandidate[] {
	const probs = softmax(moves.map((move) => logits[move.index] ?? 0));

	return moves
		.map((move, i) => ({
			...move,
			logit: logits[move.index] ?? 0,
			prob: probs[i] ?? 0,
		}))
		.toSorted((a, b) => b.prob - a.prob);
}

export type SampleMoveOptions = {
	candidates: readonly MaiaCandidate[];
	temperature?: number;
	topP?: number;
	random?: () => number;
};

export function sampleMaiaMove({
	candidates,
	temperature = 1,
	topP = 1,
	random = Math.random,
}: SampleMoveOptions): MaiaCandidate | undefined {
	if (candidates.length === 0) return undefined;

	if (temperature <= 0) return argmaxCandidate(candidates);

	const maxLogit = Math.max(...candidates.map((c) => c.logit));
	const weights = candidates.map((c) => Math.exp((c.logit - maxLogit) / temperature));

	return candidates[pickNucleusIndex({ weights, topP, random })] ?? candidates.at(-1);
}

function argmaxCandidate(candidates: readonly MaiaCandidate[]): MaiaCandidate {
	let best = candidates[0];
	for (const candidate of candidates) {
		if (best && candidate.logit > best.logit) best = candidate;
	}

	return best ?? candidates[0]!;
}

function pickNucleusIndex({
	weights,
	topP,
	random,
}: {
	weights: number[];
	topP: number;
	random: () => number;
}): number {
	let pool = weights.map((weight, index) => ({ weight, index }));

	if (topP < 1) {
		const sorted = pool.toSorted((a, b) => b.weight - a.weight);
		const kept: typeof pool = [];
		let cumulative = 0;
		const total = sorted.reduce((sum, entry) => sum + entry.weight, 0);

		for (const entry of sorted) {
			kept.push(entry);
			cumulative += entry.weight / total;
			if (cumulative >= topP) break;
		}

		pool = kept;
	}

	const poolTotal = pool.reduce((sum, entry) => sum + entry.weight, 0);
	let roll = random() * poolTotal;

	for (const entry of pool) {
		roll -= entry.weight;
		if (roll < 0) return entry.index;
	}

	return pool.at(-1)?.index ?? 0;
}

// Value head logits are [loss, draw, win] from the side-to-move's perspective.
export function maiaWdlFromLogits(logits: ArrayLike<number>): MaiaWdl {
	const [loss = 0, draw = 0, win = 0] = softmax(logits).slice(0, 3);

	return { win, draw, loss };
}

export function maiaWinProbability(wdl: MaiaWdl): number {
	return wdl.win + 0.5 * wdl.draw;
}
