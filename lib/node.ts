import { readFile } from "node:fs/promises";

import type { InferenceSession } from "onnxruntime-node";

import { createMaia } from "./engine";
import { createOnnxRunner } from "./onnx";
import { maiaSessionOptions } from "./session-options";
import type { Maia, MaiaRunner } from "./types";

export type NodeMaiaRunnerOptions = {
	// Path to the ONNX model file on disk or already loaded model bytes.
	model: string | Uint8Array;
	// Fold int8 DequantizeLinear nodes once at load (much faster for Maia3 int8 models). Default true.
	disableQuantQdq?: boolean;
	intraOpNumThreads?: number;
	sessionOptions?: InferenceSession.SessionOptions;
};

export type NodeMaiaOptions = NodeMaiaRunnerOptions & {
	cacheSize?: number;
};

export function createNodeRunner(options: NodeMaiaRunnerOptions): MaiaRunner {
	let runnerPromise: Promise<MaiaRunner> | undefined;
	let disposed = false;

	function getRunner(): Promise<MaiaRunner> {
		if (disposed) return Promise.reject(new Error("Maia runner is disposed"));

		runnerPromise ??= openRunner(options).catch((error: unknown) => {
			runnerPromise = undefined;
			throw error;
		});

		return runnerPromise;
	}

	return {
		async ready() {
			await getRunner();
		},

		async run(input) {
			const runner = await getRunner();
			return runner.run(input);
		},

		async dispose() {
			if (disposed) return;
			disposed = true;

			const pending = runnerPromise;
			runnerPromise = undefined;
			const runner = await pending?.catch(() => undefined);
			await runner?.dispose?.();
		},
	};
}

async function openRunner(options: NodeMaiaRunnerOptions): Promise<MaiaRunner> {
	const ort = await import("onnxruntime-node");
	const modelBytes =
		typeof options.model === "string"
			? new Uint8Array(await readFile(options.model))
			: options.model;
	const defaults: InferenceSession.SessionOptions = {
		executionProviders: ["cpu"],
		...(typeof options.intraOpNumThreads === "number"
			? { intraOpNumThreads: options.intraOpNumThreads }
			: {}),
	};
	const sessionOptions = maiaSessionOptions<InferenceSession.SessionOptions>({
		disableQuantQdq: options.disableQuantQdq ?? true,
		defaults,
		sessionOptions: options.sessionOptions,
	});

	const session = await ort.InferenceSession.create(modelBytes, sessionOptions);
	return createOnnxRunner({ ort, session, releaseSession: true });
}

export function createNodeMaia(options: NodeMaiaOptions): Maia {
	return createMaia({
		runner: createNodeRunner(options),
		cacheSize: options.cacheSize,
	});
}
