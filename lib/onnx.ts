import type { MaiaRunner, MaiaRunnerOutput } from "./types";

export type OnnxTensorLike = {
	readonly data: unknown;
	dispose?(): void;
};

export type OnnxOrtLike = {
	Tensor: new (type: "float32", data: Float32Array, dims: readonly number[]) => OnnxTensorLike;
};

export type OnnxSessionLike = {
	run(feeds: Record<string, OnnxTensorLike>): Promise<Record<string, OnnxTensorLike | undefined>>;
	release?(): Promise<void>;
};

export type OnnxRunnerOptions = {
	ort: OnnxOrtLike;
	session: OnnxSessionLike;
	// Model tensor names; defaults match Maia-3 ONNX exports.
	inputNames?: { tokens?: string; eloSelf?: string; eloOppo?: string };
	moveOutput?: string;
	valueOutput?: string;
	// Call session.release() in runner.dispose(); off by default since the caller passed session in.
	releaseSession?: boolean;
};

type ResolvedOnnxOptions = OnnxRunnerOptions & {
	inputNames: NonNullable<OnnxRunnerOptions["inputNames"]>;
};

function toFloat32(data: unknown): Float32Array {
	if (!data || typeof data !== "object" || !("length" in data)) {
		throw new TypeError("ONNX output tensor data is not an array");
	}

	return Float32Array.from(data as ArrayLike<number>);
}

async function runOnnx(
	options: ResolvedOnnxOptions,
	input: { tokens: Float32Array; eloSelf: number; eloOppo: number }
): Promise<MaiaRunnerOutput> {
	const {
		ort,
		session,
		inputNames,
		moveOutput = "logits_move",
		valueOutput = "logits_value",
	} = options;
	const tokensTensor = new ort.Tensor("float32", input.tokens, [1, 64, 12]);
	const selfTensor = new ort.Tensor("float32", Float32Array.of(input.eloSelf), [1]);
	const oppoTensor = new ort.Tensor("float32", Float32Array.of(input.eloOppo), [1]);
	let output: Record<string, OnnxTensorLike | undefined> = {};

	try {
		output = await session.run({
			[inputNames.tokens ?? "tokens"]: tokensTensor,
			[inputNames.eloSelf ?? "elo_self"]: selfTensor,
			[inputNames.eloOppo ?? "elo_oppo"]: oppoTensor,
		});

		const moveTensor = output[moveOutput];
		if (!moveTensor) {
			throw new Error(
				`ONNX model did not return "${moveOutput}" (outputs: ${Object.keys(output).join(", ")})`
			);
		}

		const valueTensor = output[valueOutput];

		return {
			moveLogits: toFloat32(moveTensor.data),
			...(valueTensor ? { valueLogits: toFloat32(valueTensor.data) } : {}),
		};
	} finally {
		for (const tensor of Object.values(output)) tensor?.dispose?.();
		for (const tensor of [tokensTensor, selfTensor, oppoTensor]) tensor.dispose?.();
	}
}

export function createOnnxRunner(options: OnnxRunnerOptions): MaiaRunner {
	const resolved: ResolvedOnnxOptions = {
		...options,
		inputNames: options.inputNames ?? {},
	};
	let released = false;

	return {
		run: (input) => runOnnx(resolved, input),

		async dispose() {
			if (!options.releaseSession || released) return;
			released = true;
			await options.session.release?.();
		},
	};
}
