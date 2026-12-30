import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";

export function parsePosition(fen: string): Chess {
	const setup = parseFen(fen);
	if (setup.isErr) {
		throw new Error(`Invalid FEN ${JSON.stringify(fen)}: ${setup.error.message}`, {
			cause: setup.error,
		});
	}

	const position = Chess.fromSetup(setup.value);
	if (position.isErr) {
		throw new Error(
			`Illegal position for FEN ${JSON.stringify(fen)}: ${position.error.message}`,
			{
				cause: position.error,
			}
		);
	}

	return position.value;
}

const ROLES = ["pawn", "knight", "bishop", "rook", "queen", "king"] as const;

// 64 squares x 12 channels, side-to-move's pieces in channels 0..5 and opponent's in 6..11.
// Black-to-move boards are flipped vertically so Maia always sees the mover as White.
export function boardTokensFromPosition(position: Chess): Float32Array {
	const { board, turn } = position;
	const flip = turn === "black" ? 56 : 0;
	const tokens = new Float32Array(64 * 12);

	for (const square of board.occupied) {
		const piece = board.get(square);
		if (!piece) continue;

		const channel = ROLES.indexOf(piece.role) + (piece.color === turn ? 0 : 6);
		tokens[(square ^ flip) * 12 + channel] = 1;
	}

	return tokens;
}

export function encodeMaiaTokens({ fen }: { fen: string }): Float32Array {
	return boardTokensFromPosition(parsePosition(fen));
}
