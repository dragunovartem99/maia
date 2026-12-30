import { describe, expect, it } from "vitest";

import { STARTPOS_FEN } from "../elo";
import { encodeMaiaTokens } from "../position";
import { MAIA_TOKENS_LENGTH } from "../vocab";

const STARTPOS_BLACK = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1";

describe("encodeMaiaTokens", () => {
	it("encodes 32 pieces into 64x12 one-hot channels", () => {
		const tokens = encodeMaiaTokens({ fen: STARTPOS_FEN });
		expect(tokens).toHaveLength(MAIA_TOKENS_LENGTH);

		expect(Array.from(tokens).filter((value) => value === 1)).toHaveLength(32);
	});

	it("encodes a1 rook and a2 pawn in expected channels", () => {
		const tokens = encodeMaiaTokens({ fen: STARTPOS_FEN });
		// a1 is square 0: rook channel = 3, own side channel 0
		expect(tokens[3]).toBe(1);
		// a2 is square 8: pawn channel = 0, own side
		expect(tokens[8 * 12 + 0]).toBe(1);
		// a7 is square 48: opponent pawn channel = 6 + 0
		expect(tokens[48 * 12 + 6]).toBe(1);
		// a8 is square 56: opponent rook channel = 6 + 3
		expect(tokens[56 * 12 + 9]).toBe(1);
	});

	it("flips board vertically and swaps colors for Black so symmetric startpos is identical", () => {
		const white = encodeMaiaTokens({ fen: STARTPOS_FEN });
		const black = encodeMaiaTokens({ fen: STARTPOS_BLACK });

		expect(Array.from(black)).toEqual(Array.from(white));
	});

	it("throws a descriptive error on invalid or illegal FEN", () => {
		expect(() => encodeMaiaTokens({ fen: "not-a-fen" })).toThrow(/Invalid FEN/u);
		expect(() => encodeMaiaTokens({ fen: "8/8/8/8/8/8/8/8 w - - 0 1" })).toThrow(/FEN/u);
	});
});
