export type MaiaFile = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h";
export type MaiaRank = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";
export type MaiaSquare = `${MaiaFile}${MaiaRank}`;
export type MaiaPromotion = "q" | "r" | "b" | "n";

export type MaiaMoveRef = {
	from: MaiaSquare;
	to: MaiaSquare;
	promotion?: MaiaPromotion;
};

// A legal move in Maia's output space before model probabilities are applied.
export type MaiaLegalMove = MaiaMoveRef & {
	uci: string;
	san: string;
	index: number;
};

export type MaiaCandidate = MaiaLegalMove & {
	// Raw model logit and softmax probability over legal moves at temperature 1.
	logit: number;
	prob: number;
};

// Position outcome distribution from the side to move's perspective.
export type MaiaWdl = {
	win: number;
	draw: number;
	loss: number;
};

export type MaiaRunnerInput = {
	tokens: Float32Array;
	eloSelf: number;
	eloOppo: number;
};

export type MaiaRunnerOutput = {
	moveLogits: ArrayLike<number>;
	valueLogits?: ArrayLike<number>;
};

// Any source of Maia logits: ONNX session, Web Worker, remote API or a test double.
export type MaiaRunner = {
	run(input: MaiaRunnerInput): Promise<MaiaRunnerOutput>;
	ready?(): Promise<void>;
	dispose?(): void | Promise<void>;
};

export type MaiaPredictOptions = {
	fen: string;
	// Shorthand for eloSelf = eloOppo; defaults to MAIA_ELO_DEFAULT when omitted.
	elo?: number;
	eloSelf?: number;
	eloOppo?: number;
	// Return at most this many most likely moves.
	top?: number;
	signal?: AbortSignal;
};

export type MaiaPrediction = {
	fen: string;
	eloSelf: number;
	eloOppo: number;
	moves: MaiaCandidate[];
	wdl?: MaiaWdl;
	// Expected score from side to move's perspective: win + 0.5 * draw.
	winProbability?: number;
	elapsedMs: number;
};

export type MaiaMoveOptions = MaiaPredictOptions & {
	// 0 or negative means argmax; default 1 (model's native temperature).
	temperature?: number;
	// Nucleus mass in (0, 1]; default 1 (no cutoff).
	topP?: number;
	random?: () => number;
};

export type MaiaEngineOptions = {
	runner: MaiaRunner;
	// Bounded LRU cache of predictions per (position, eloSelf, eloOppo). 0 disables it.
	cacheSize?: number;
};

export type Maia = {
	ready(): Promise<void>;
	predict(options: MaiaPredictOptions): Promise<MaiaPrediction>;
	move(options: MaiaMoveOptions): Promise<MaiaCandidate | undefined>;
	dispose(): Promise<void>;
};
