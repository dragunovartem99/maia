export const MAIA_ELO_MIN = 600;
export const MAIA_ELO_MAX = 2600;
export const MAIA_ELO_DEFAULT = 1500;

// Concentrated sparring preset: keeps typical human moves at the chosen Elo while cutting
// the low-probability blunder tail compared with full softmax sampling.
export const MAIA_SAMPLING = { temperature: 0.5, topP: 0.9 } as const;

export const STARTPOS_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// Maia-3 was trained on Lichess blitz ratings from 600 to 2600 (100-point bins plus tails).
export function clampMaiaElo(elo: number): number {
	if (!Number.isFinite(elo)) return MAIA_ELO_DEFAULT;

	return Math.min(MAIA_ELO_MAX, Math.max(MAIA_ELO_MIN, Math.round(elo)));
}
