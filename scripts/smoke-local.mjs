// Local smoke test against a real Maia-3 ONNX model (weights are not bundled in this repo).
// Usage: npm run smoke -- /path/to/maia3_int8_f32.onnx
import assert from "node:assert/strict";

import { STARTPOS_FEN } from "../dist/index.js";
import { createNodeMaia } from "../dist/node.js";

const modelPath = process.argv[2] ?? process.env.MAIA_MODEL_PATH;
if (!modelPath) {
	throw new Error("Pass an ONNX model path: npm run smoke -- /path/to/maia3.onnx");
}

const maia = createNodeMaia({ model: modelPath });
await maia.ready();

const start = performance.now();
const pred = await maia.predict({ fen: STARTPOS_FEN, elo: 1500 });
const firstMs = performance.now() - start;

const probSum = pred.moves.reduce((sum, m) => sum + m.prob, 0);
assert.equal(pred.moves.length, 20, "starting position has 20 legal moves");
assert.ok(Math.abs(probSum - 1) < 1e-6, "probabilities sum to 1");
assert.ok(
	["e2e4", "d2d4", "g1f3", "c2c4"].includes(pred.moves[0]?.uci ?? ""),
	"human-like top move"
);

if (pred.wdl) {
	const wdlSum = pred.wdl.win + pred.wdl.draw + pred.wdl.loss;
	assert.ok(Math.abs(wdlSum - 1) < 1e-6, "WDL sums to 1");
}

const argmax = await maia.move({ fen: STARTPOS_FEN, elo: 1500, temperature: 0 });
assert.equal(argmax?.uci, pred.moves[0]?.uci, "temperature 0 matches top policy move");

const castleFen = "r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1";
const castle = await maia.predict({ fen: castleFen, elo: 1800 });
assert.ok(
	castle.moves.some((m) => m.uci === "e8g8" && m.san === "O-O"),
	"black castling supported"
);

console.log(`Maia model OK (${modelPath})`);
console.log(
	`  startpos top 3: ${pred.moves
		.slice(0, 3)
		.map((m) => `${m.san} ${(m.prob * 100).toFixed(1)}%`)
		.join(", ")}`
);
if (pred.wdl) console.log(`  win probability (White): ${(pred.winProbability * 100).toFixed(1)}%`);
console.log(`  cold-start inference: ${firstMs.toFixed(0)} ms (includes model load)`);

await maia.dispose();
