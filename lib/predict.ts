import { MAIA_ELO_DEFAULT } from "./elo";
import { legalMaiaMoves } from "./moves";
import { maiaPolicyFromLogits, maiaWdlFromLogits, maiaWinProbability } from "./policy";
import { boardTokensFromPosition, parsePosition } from "./position";
import type { MaiaCandidate, MaiaPredictOptions, MaiaRunner, MaiaWdl } from "./types";

export type CorePrediction = {
	moves: MaiaCandidate[];
	wdl?: MaiaWdl;
	winProbability?: number;
};

export type ResolvedQuery = {
	fen: string;
	eloSelf: number;
	eloOppo: number;
	signal?: AbortSignal;
};

function finiteOrFallback(value: number | undefined, fallback: number): number {
	const resolved = value ?? fallback;
	if (!Number.isFinite(resolved)) {
		throw new TypeError(`Maia Elo must be a finite number, got ${String(resolved)}`);
	}

	return resolved;
}

export function resolveQuery(options: MaiaPredictOptions): ResolvedQuery {
	const fallback = options.elo ?? MAIA_ELO_DEFAULT;

	return {
		fen: options.fen,
		eloSelf: finiteOrFallback(options.eloSelf, fallback),
		eloOppo: finiteOrFallback(options.eloOppo, fallback),
		...(options.signal ? { signal: options.signal } : {}),
	};
}

export function throwIfAborted(signal: AbortSignal | undefined): void {
	if (signal?.aborted) throw new DOMException("Maia request aborted", "AbortError");
}

export async function runPosition({
	runner,
	query,
}: {
	runner: MaiaRunner;
	query: ResolvedQuery;
}): Promise<CorePrediction> {
	throwIfAborted(query.signal);
	const position = parsePosition(query.fen);
	const moves = legalMaiaMoves(position);
	if (moves.length === 0) return { moves: [] };

	const output = await runner.run({
		tokens: boardTokensFromPosition(position),
		eloSelf: query.eloSelf,
		eloOppo: query.eloOppo,
	});

	const candidates = maiaPolicyFromLogits({ moves, logits: output.moveLogits });
	const value = output.valueLogits;
	const wdl = value !== undefined && value.length >= 3 ? maiaWdlFromLogits(value) : undefined;

	return {
		moves: candidates,
		...(wdl ? { wdl, winProbability: maiaWinProbability(wdl) } : {}),
	};
}
