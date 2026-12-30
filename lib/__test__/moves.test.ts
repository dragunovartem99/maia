import { describe, expect, it } from "vitest";

import { STARTPOS_FEN } from "../elo";
import { listMaiaMoves } from "../moves";
import { maiaMoveIndex } from "../vocab";

describe("listMaiaMoves", () => {
	it("lists 20 legal moves from the starting position with unique indices", () => {
		const moves = listMaiaMoves({ fen: STARTPOS_FEN });
		expect(moves).toHaveLength(20);
		expect(new Set(moves.map((m) => m.index)).size).toBe(20);

		const e2e4 = moves.find((m) => m.uci === "e2e4");
		expect(e2e4).toMatchObject({ from: "e2", to: "e4", san: "e4", index: 12 * 64 + 28 });
	});

	it("names castling by the king's destination square (e1g1, e1c1) with O-O SAN", () => {
		const moves = listMaiaMoves({ fen: "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1" });
		const kingSide = moves.find((m) => m.uci === "e1g1");
		const queenSide = moves.find((m) => m.uci === "e1c1");

		expect(kingSide).toMatchObject({ from: "e1", to: "g1", san: "O-O" });
		expect(queenSide).toMatchObject({ from: "e1", to: "c1", san: "O-O-O" });
		expect(moves.some((m) => m.uci === "e1h1" || m.uci === "e1a1")).toBe(false);
	});

	it("uses king-destination castling in flipped coordinates for Black", () => {
		const moves = listMaiaMoves({ fen: "r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1" });
		const kingSide = moves.find((m) => m.uci === "e8g8");

		expect(kingSide).toMatchObject({ from: "e8", to: "g8", san: "O-O" });
		// e8 ^ 56 = 4 (e1), g8 ^ 56 = 6 (g1) -> identical logit index to White's e1g1
		expect(kingSide?.index).toBe(4 * 64 + 6);
	});

	it("expands promotions into q, r, b, n moves with indices >= 4096", () => {
		const moves = listMaiaMoves({ fen: "7k/P7/8/8/8/8/8/K7 w - - 0 1" });
		const promos = moves.filter((m) => m.from === "a7" && m.to === "a8");

		expect(promos.map((m) => m.promotion)).toEqual(["q", "r", "b", "n"]);
		expect(promos.map((m) => m.uci)).toEqual(["a7a8q", "a7a8r", "a7a8b", "a7a8n"]);
		for (const p of promos) {
			expect(p.index).toBeGreaterThanOrEqual(4096);
			expect(p.san).toContain("=");
		}
		expect(promos[0]?.index).toBe(maiaMoveIndex({ from: 48, to: 56, promotion: "q" }));
	});

	it("returns empty array for checkmate and stalemate positions", () => {
		expect(listMaiaMoves({ fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1" })).toEqual([]);
		expect(listMaiaMoves({ fen: "7k/5K2/6Q1/8/8/8/8/8 b - - 0 1" })).toEqual([]);
	});
});
