import type { MaiaPromotion, MaiaSquare } from "./types";

export type MaiaSquareMove = {
	from: number;
	to: number;
	promotion?: MaiaPromotion;
};

export const MAIA_MOVE_COUNT = 4352;
export const MAIA_TOKENS_LENGTH = 64 * 12;

export const MAIA_PROMOTIONS: readonly MaiaPromotion[] = ["q", "r", "b", "n"];

// Square indices follow a1 = 0 .. h8 = 63 in White's orientation, before Maia's vertical flip.
export function maiaSquareToIndex(square: MaiaSquare): number {
	if (!/^[a-h][1-8]$/u.test(square)) {
		throw new TypeError(`Invalid chess square: ${JSON.stringify(square)}`);
	}

	return (square.codePointAt(0) ?? 97) - 97 + (Number(square[1]) - 1) * 8;
}

export function maiaIndexToSquare(index: number): MaiaSquare {
	if (!Number.isInteger(index) || index < 0 || index > 63) {
		throw new RangeError(`Square index must be an integer from 0 to 63, got ${index}`);
	}

	const file = String.fromCodePoint(97 + (index & 7));
	const rank = String(Math.floor(index / 8) + 1);

	return `${file}${rank}` as MaiaSquare;
}

// Index in logits_move: from * 64 + to, then promotions from 4096 in (q, r, b, n) order.
// Coordinates are in Maia's internal board orientation (White to move, already flipped).
export function maiaMoveIndex({ from, to, promotion }: MaiaSquareMove): number {
	if (promotion === undefined) return from * 64 + to;

	const promoIndex = MAIA_PROMOTIONS.indexOf(promotion);
	if (promoIndex === -1) throw new RangeError(`Invalid promotion: ${String(promotion)}`);

	return 4096 + ((from & 7) * 8 + (to & 7)) * 4 + promoIndex;
}

// Inverse of maiaMoveIndex over 0..4351; promotions decode to canonical rank 7 -> rank 8 squares.
export function maiaMoveFromIndex(index: number): MaiaSquareMove {
	if (!Number.isInteger(index) || index < 0 || index >= MAIA_MOVE_COUNT) {
		throw new RangeError(`Maia move index must be an integer from 0 to 4351, got ${index}`);
	}

	if (index < 4096) {
		return { from: Math.floor(index / 64), to: index % 64 };
	}

	const offset = index - 4096;
	const promotion = MAIA_PROMOTIONS[offset % 4];

	return {
		from: 48 + Math.floor(offset / 32),
		to: 56 + Math.floor((offset % 32) / 4),
		...(promotion ? { promotion } : {}),
	};
}
