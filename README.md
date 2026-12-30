# @dragunovartem99/maia

Maia-3 human-like chess move prediction in TypeScript: legal-move policy, WDL evaluation and move sampling with a small, runtime-agnostic core and official-style ONNX Runtime adapters for Node and the browser.

- **Chess library agnostic**: takes FEN strings and returns standard UCI + SAN (`e2e4` / `e4`, `e1g1` / `O-O`). Works with `chess.js`, `chessops` or no chess library at all — chess rules are already built into the core.
- **Zero runtime dependencies in core**: the core bundle has no `chess.js`/`chessops`/`onnxruntime` runtime imports. `onnxruntime-node` and `onnxruntime-web` are optional peer dependencies, loaded lazily.
- **Universal `MaiaRunner` interface**: plug in an ONNX `InferenceSession`, a Web Worker, or your own HTTP backend — anything that can return logits.
- **Production-ready defaults**: serialized inference on a single model session, bounded LRU prediction cache, `AbortSignal` support, and proper disposal of ONNX tensors (no WASM heap leaks on repeated calls).
- **Policy + value head**: returns move probabilities and position WDL (`win`/`draw`/`loss` from the side to move's perspective) when the model provides `logits_value`.

## Installation

```bash
# Node.js (>= 22)
npm install @dragunovartem99/maia onnxruntime-node

# Browser / Web Worker / Vite / Webpack
npm install @dragunovartem99/maia onnxruntime-web
```

You can also install `@dragunovartem99/maia` alone and supply your own `MaiaRunner` (see [Custom runners](#custom-runners)).

## Model weights

Model weights are **not** bundled in the npm package. You need a Maia-3 ONNX model with the standard tensor signature:

- Inputs: `tokens` (`[B, 64, 12]`, float32), `elo_self` (`[B]`, float32), `elo_oppo` (`[B]`, float32)
- Outputs: `logits_move` (`[B, 4352]`, float32), optionally `logits_value` (`[B, 3]`, float32)

Official Maia-3 (Chessformer) checkpoints live at [CSSLab/maia3](https://github.com/CSSLab/maia3) and the [Maia-3 Hugging Face collection](https://huggingface.co/collections/MaiaChess/maia3). ONNX exports of Maia-3 are also published by community members on Hugging Face; pass any compatible `.onnx` export here.

> **License note**: this library's code is MIT. Maia-3 model weights are licensed separately (AGPL-3.0 for CSSLab's weights); check the license of the weights you distribute or serve.

## Quick start (Node)

```ts
import { createNodeMaia } from "@dragunovartem99/maia/node";

const maia = createNodeMaia({ model: "./models/maia3_int8_f32.onnx" });

// Full human move distribution at a given Lichess blitz Elo.
// `elo` is shorthand for eloSelf = eloOppo = elo.
const prediction = await maia.predict({
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    elo: 1500,
    top: 5, // optional: return only the 5 most likely moves
});

for (const move of prediction.moves) {
    console.log(`${move.uci} (${move.san}): ${(move.prob * 100).toFixed(1)}%`);
}

console.log(prediction.wdl); // { win, draw, loss } from side to move's perspective (if model has logits_value)

// Sample a move to play. temperature: 0 is deterministic argmax.
const move = await maia.move({
    fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
    elo: 1800,
    temperature: 0.5,
    topP: 0.9,
});

console.log(move?.uci, move?.san); // e.g. "e7e5" "e5"
await maia.dispose();
```

## Quick start (Browser)

`@dragunovartem99/maia/web` defaults to the WASM-only build of `onnxruntime-web` with `numThreads: 1`, so it works on static hosts (GitHub Pages, etc.) without COOP/COEP cross-origin-isolation headers.

```ts
import { createWebMaia, MAIA_SAMPLING } from "@dragunovartem99/maia/web";

const maia = createWebMaia({
    model: "https://your-cdn.example/maia3_int8_f32.onnx",
    // The ~23 MB model is kept in Cache Storage across visits by default.
});

await maia.ready(); // optional pre-download/preload before the first position

const move = await maia.move({
    fen,
    elo: 1500,
    ...MAIA_SAMPLING, // { temperature: 0.5, topP: 0.9 } — concentrated sparring preset
});
```

To run inference off the main thread, call `createWebMaia` inside a **Web Worker** and message-pass FEN strings in and results out — no changes to the library are needed. Note that `createWebMaia` is lazy: nothing is downloaded or initialized until `ready()`, `predict()` or `move()` is first called.

If your page is cross-origin isolated (COOP/COEP headers set) and you pass `numThreads: 4` or use `onnxruntime-web` with WebGPU (`runtime: () => import("onnxruntime-web")`, `executionProviders: ["webgpu", "wasm"]`), both options are supported.

## Using an existing ONNX InferenceSession

Already manage your own `InferenceSession` or worker lifecycle? Wrap it with `createOnnxRunner` — it works with both `onnxruntime-node` and `onnxruntime-web`, disposes input/output tensors for you, and copies logits out before disposal:

```ts
import { createMaia, createOnnxRunner } from "@dragunovartem99/maia";
import * as ort from "onnxruntime-node";

const session = await ort.InferenceSession.create("./maia3.onnx");
const runner = createOnnxRunner({ ort, session });
const maia = createMaia({ runner });

const best = await maia.move({ fen, elo: 1600, temperature: 0 });

// By default createOnnxRunner leaves session.release() to you; pass releaseSession: true
// if you want maia.dispose() to release the session too.
```

## Using with chess.js or chessops

FEN is the universal boundary; convert your board's position to FEN on the way in and play the returned UCI/SAN on the way out:

```ts
// chess.js
import { Chess } from "chess.js";
const chess = new Chess();
const prediction = await maia.predict({ fen: chess.fen(), elo: 1500 });
chess.move(prediction.moves[0]!.san); // or { from, to, promotion } with UCI squares

// chessops
import { normalizeMove } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { isNormal } from "chessops/types";
import { parseUci } from "chessops/util";

const fen = makeFen(position.toSetup());
const move = await maia.move({ fen, elo: 1500 });
const parsed = move ? parseUci(move.uci) : undefined;
if (parsed && isNormal(parsed)) {
    position.play(normalizeMove(position, parsed));
}
```

Returned `from`/`to`/`uci` are **always standard UCI** (castling is `e1g1`/`e1c1`/`e8g8`/`e8c8`, never the chessops rook-capture form `e1h1`). `san` includes disambiguation and `+`/`#` suffixes.

## API

### `createMaia({ runner, cacheSize = 256 })` -> `Maia`

Creates a stateful engine around any `MaiaRunner`.

- Concurrent `runner.run` calls are **serialized** (FIFO queue) so overlapping requests don't fight over one ONNX session.
- Results are cached by `(fen, eloSelf, eloOppo)` in a bounded LRU cache. `predict` and `move` share this cache: calling `move` after `predict` on the same position and Elo does not re-run the model. Pass `cacheSize: 0` to disable caching.
- Rejected runs are not cached.
- Terminal positions (checkmate/stalemate) resolve immediately with `moves: []` / `undefined` without calling the model.

Methods:

- `maia.ready(): Promise<void>` — warm up / download / initialize the underlying runner.
- `maia.predict(options): Promise<MaiaPrediction>` — sorted legal-move policy and optional WDL.
- `maia.move(options): Promise<MaiaCandidate | undefined>` — sample (or argmax) one legal move; `undefined` when there are no legal moves.
- `maia.dispose(): Promise<void>` — stop accepting work, wait for in-flight inference and release runner resources.

#### `MaiaPredictOptions`

| Field     | Type          | Default       | Description                                                                                     |
| --------- | ------------- | ------------- | ----------------------------------------------------------------------------------------------- |
| `fen`     | `string`      | required      | Position FEN. Standard chess, including custom positions with `FEN`/rank fields.                |
| `elo`     | `number`      | `1500`        | Shorthand when `eloSelf` and `eloOppo` are equal.                                               |
| `eloSelf` | `number`      | `elo ?? 1500` | Elo embedding for the side to move. Overrides `elo`.                                            |
| `eloOppo` | `number`      | `elo ?? 1500` | Elo embedding for the opponent. Overrides `elo`.                                                |
| `top`     | `number`      | all           | Return at most `top` most likely moves (probabilities are still computed over all legal moves). |
| `signal`  | `AbortSignal` | —             | Rejects with `AbortError` if aborted before inference starts.                                   |

`MaiaCandidate` fields:

- `uci` (`"e2e4"`, `"a7a8q"`, `"e1g1"`), `san` (`"e4"`, `"a8=Q+"`, `"O-O"`)
- `from`, `to` (`MaiaSquare`, e.g. `"e2"`, `"e4"`; `to` is the king's landing square on castling), optional `promotion` (`"q" | "r" | "b" | "n"`)
- `index` (0–4351 index in `logits_move`), `logit` (raw model logit), `prob` (softmax probability over all legal moves at temperature 1)

`MaiaPrediction` additionally has `fen`, `eloSelf`, `eloOppo`, `moves` (sorted by `prob` descending), optional `wdl` (`{ win, draw, loss }` summing to 1, from the side to move's perspective), optional `winProbability` (`win + 0.5 * draw`) and `elapsedMs`.

#### `MaiaMoveOptions` (extends `MaiaPredictOptions`)

| Field         | Type           | Default       | Description                                                                                                                          |
| ------------- | -------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `temperature` | `number`       | `1`           | `<= 0` means deterministic argmax; otherwise scales logits by `1 / temperature`.                                                     |
| `topP`        | `number`       | `1`           | Nucleus cutoff: restricts sampling to the highest-probability moves covering `topP` probability mass (always keeps at least 1 move). |
| `random`      | `() => number` | `Math.random` | Uniform random source in `[0, 1)` — inject a seeded PRNG for reproducible games.                                                     |

Tip: `MAIA_SAMPLING` exports `{ temperature: 0.5, topP: 0.9 }` — a concentrated sparring preset that keeps typical human moves at the chosen Elo while cutting rare blunders.

Maia-3 was trained on Lichess blitz ratings from **600 to 2600**. The engine passes Elo values to the model as given; use `clampMaiaElo(elo)` if you want to clamp into that trained range (`MAIA_ELO_MIN`, `MAIA_ELO_MAX`, `MAIA_ELO_DEFAULT` are exported too).

### Custom runners

A `MaiaRunner` is any object with a `run` method (plus optional `ready` and `dispose`). It receives encoded board tokens (`64 * 12` floats in side-to-move orientation) and both Elos, and returns move logits — plus value logits if available. This lets you back `maia.predict` / `maia.move` with a remote service, a worker, or any other inference engine:

```ts
import { createMaia } from "@dragunovartem99/maia";
import type { MaiaRunner } from "@dragunovartem99/maia";

const httpRunner: MaiaRunner = {
    async run({ tokens, eloSelf, eloOppo }) {
        const res = await fetch("https://your-server.example/logits", {
            method: "POST",
            body: JSON.stringify({ tokens: Array.from(tokens), eloSelf, eloOppo }),
        });
        const data = (await res.json()) as { moveLogits: number[]; valueLogits?: number[] };
        return { moveLogits: Float32Array.from(data.moveLogits), valueLogits: data.valueLogits };
    },
};

const maia = createMaia({ runner: httpRunner });
```

### Pure helpers

All pure building blocks are exported from `@dragunovartem99/maia` if you want to compose your own pipeline without `createMaia`:

- Encoding & legal moves: `encodeMaiaTokens({ fen })`, `listMaiaMoves({ fen })`
- Policy & sampling: `maiaPolicyFromLogits({ moves, logits })`, `sampleMaiaMove({ candidates, temperature, topP, random })`, `softmax(values)`
- Value head: `maiaWdlFromLogits(logits)`, `maiaWinProbability(wdl)`
- Move vocabulary & square helpers: `maiaSquareToIndex`, `maiaIndexToSquare`, `maiaMoveIndex`, `maiaMoveFromIndex`, `MAIA_MOVE_COUNT` (4352), `MAIA_TOKENS_LENGTH` (768), `STARTPOS_FEN`
- Adapters: `createOnnxRunner` (core), `createNodeRunner` / `createNodeMaia` (`/node`), `createWebRunner` / `createWebMaia` / `fetchMaiaModel` (`/web`)

`createNodeRunner` and `createWebRunner` accept the same options as `createNodeMaia` and `createWebMaia` respectively and return a `MaiaRunner` (with `releaseSession` handled on `dispose()`), in case you want to pass them to your own `createMaia` setup.

## Local model smoke test

Against a local `.onnx` model file (after `npm run build`):

```bash
npm run smoke -- /path/to/maia3_int8_f32.onnx
```

## Development

```bash
npm run test
npm run types:check
npm run lint:check
npm run build
```
