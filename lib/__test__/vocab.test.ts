import { describe, expect, it } from "vitest";

import type { MaiaSquare } from "../types";
import {
	MAIA_MOVE_COUNT,
	maiaIndexToSquare,
	maiaMoveFromIndex,
	maiaMoveIndex,
	maiaSquareToIndex,
} from "../vocab";

describe("square indices", () => {
	it("maps corners and converts back and forth for all 64 squares", () => {
		expect(maiaSquareToIndex("a1")).toBe(0);
		expect(maiaSquareToIndex("h1")).toBe(7);
		expect(maiaSquareToIndex("a8")).toBe(56);
		expect(maiaSquareToIndex("h8")).toBe(63);
		expect(maiaSquareToIndex("e4")).toBe(28);

		for (let i = 0; i < 64; i++) {
			expect(maiaSquareToIndex(maiaIndexToSquare(i))).toBe(i);
		}
	});

	it("rejects invalid squares and indices", () => {
		expect(() => maiaSquareToIndex("i1" as MaiaSquare)).toThrow(TypeError);
		expect(() => maiaSquareToIndex("e9" as MaiaSquare)).toThrow(TypeError);
		expect(() => maiaIndexToSquare(-1)).toThrow(RangeError);
		expect(() => maiaIndexToSquare(64)).toThrow(RangeError);
		expect(() => maiaIndexToSquare(1.5)).toThrow(RangeError);
	});
});

describe("move vocabulary (4352)", () => {
	it("encodes non-promotion moves as from * 64 + to", () => {
		expect(maiaMoveIndex({ from: 12, to: 28 })).toBe(12 * 64 + 28);
		expect(maiaMoveIndex({ from: 4, to: 6 })).toBe(262);
	});

	it("encodes promotions starting at 4096 in q, r, b, n order", () => {
		// from file a (0), to file b (1)
		expect(maiaMoveIndex({ from: 48, to: 57, promotion: "q" })).toBe(4096 + 4);
		expect(maiaMoveIndex({ from: 48, to: 57, promotion: "n" })).toBe(4096 + 7);
	});

	it("round-trips maiaMoveIndex(maiaMoveFromIndex(i)) === i for every one of 4352 indices", () => {
		for (let i = 0; i < MAIA_MOVE_COUNT; i++) {
			expect(maiaMoveIndex(maiaMoveFromIndex(i))).toBe(i);
		}
	});

	it("rejects out-of-range move indices", () => {
		expect(() => maiaMoveFromIndex(-1)).toThrow(RangeError);
		expect(() => maiaMoveFromIndex(4352)).toThrow(RangeError);
	});
});
