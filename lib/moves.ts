import type { Chess } from "chessops/chess";
import { castlingSide } from "chessops/chess";
import { makeSan } from "chessops/san";
import type { Role, Square } from "chessops/types";
import { kingCastlesTo, makeSquare } from "chessops/util";

import { parsePosition } from "./position";
import type { MaiaLegalMove, MaiaPromotion } from "./types";
import { maiaMoveIndex } from "./vocab";

const PROMOTIONS: readonly { role: Role; letter: MaiaPromotion }[] = [
	{ role: "queen", letter: "q" },
	{ role: "rook", letter: "r" },
	{ role: "bishop", letter: "b" },
	{ role: "knight", letter: "n" },
];

type PushInput = {
	position: Chess;
	from: Square;
	to: Square;
	flip: number;
	out: MaiaLegalMove[];
};

function pushPromotions({ position, from, to, flip, out }: PushInput): void {
	for (const { role, letter } of PROMOTIONS) {
		const fromName = makeSquare(from);
		const toName = makeSquare(to);

		out.push({
			from: fromName,
			to: toName,
			promotion: letter,
			uci: `${fromName}${toName}${letter}`,
			san: makeSan(position, { from, to, promotion: role }),
			index: maiaMoveIndex({ from: from ^ flip, to: to ^ flip, promotion: letter }),
		});
	}
}

function pushNormal({ position, from, to, flip, out }: PushInput): void {
	const side = castlingSide(position, { from, to });
	const landSquare = side === undefined ? to : kingCastlesTo(position.turn, side);
	const fromName = makeSquare(from);
	const toName = makeSquare(landSquare);

	out.push({
		from: fromName,
		to: toName,
		uci: `${fromName}${toName}`,
		san: makeSan(position, { from, to }),
		index: maiaMoveIndex({ from: from ^ flip, to: landSquare ^ flip }),
	});
}

export function legalMaiaMoves(position: Chess): MaiaLegalMove[] {
	const flip = position.turn === "black" ? 56 : 0;
	const lastRank = position.turn === "white" ? 7 : 0;
	const out: MaiaLegalMove[] = [];

	for (const [from, dests] of position.allDests()) {
		for (const to of dests) {
			const isPromotion = position.board.pawn.has(from) && to >> 3 === lastRank;
			if (isPromotion) {
				pushPromotions({ position, from, to, flip, out });
			} else {
				pushNormal({ position, from, to, flip, out });
			}
		}
	}

	return out;
}

export function listMaiaMoves({ fen }: { fen: string }): MaiaLegalMove[] {
	return legalMaiaMoves(parsePosition(fen));
}
