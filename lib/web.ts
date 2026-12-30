import type { InferenceSession, Tensor, env } from "onnxruntime-web/wasm";

import { createMaia } from "./engine";
import { fetchMaiaModel } from "./fetch-model";
import { createOnnxRunner } from "./onnx";
import { maiaSessionOptions } from "./session-options";
import type { Maia, MaiaRunner } from "./types";

export { fetchMaiaModel } from "./fetch-model";
export type { FetchMaiaModelOptions } from "./fetch-model";

export type WebMaiaRuntime = {
	Tensor: typeof Tensor;
	InferenceSession: typeof InferenceSession;
	env: typeof env;
};

export type WebMaiaRunnerOptions = {
	// Model URL (cached in Cache Storage unless cache: false) or raw model bytes.
	model: string | URL | Uint8Array;
	disableQuantQdq?: boolean;
	// WASM threads; 1 works on any static host without COOP/COEP headers. Default 1.
	numThreads?: number;
	executionProviders?: InferenceSession.SessionOptions["executionProviders"];
	sessionOptions?: InferenceSession.SessionOptions;
	cache?: boolean;
	cacheName?: string;
	// Custom ORT loader, e.g. () => import("onnxruntime-web") when using the WebGPU EP.
	runtime?: () => Promise<WebMaiaRuntime>;
};

export type WebMaiaOptions = WebMaiaRunnerOptions & {
	cacheSize?: number;
};

const defaultRuntime = (): Promise<WebMaiaRuntime> => import("onnxruntime-web/wasm");

export function createWebRunner(options: WebMaiaRunnerOptions): MaiaRunner {
	let runnerPromise: Promise<MaiaRunner> | undefined;
	let disposed = false;

	function getRunner(): Promise<MaiaRunner> {
		if (disposed) return Promise.reject(new Error("Maia runner is disposed"));

		runnerPromise ??= openWebRunner(options).catch((error: unknown) => {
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

async function openWebRunner(options: WebMaiaRunnerOptions): Promise<MaiaRunner> {
	const ort = await (options.runtime ?? defaultRuntime)();
	ort.env.wasm.numThreads = options.numThreads ?? 1;

	const bytes = await modelBytes(options);
	const defaults: InferenceSession.SessionOptions = {
		executionProviders: options.executionProviders ?? ["wasm"],
	};
	const sessionOptions = maiaSessionOptions<InferenceSession.SessionOptions>({
		disableQuantQdq: options.disableQuantQdq ?? true,
		defaults,
		sessionOptions: options.sessionOptions,
	});
	const session = await ort.InferenceSession.create(bytes, sessionOptions);

	return createOnnxRunner({ ort, session, releaseSession: true });
}

function modelBytes(options: WebMaiaRunnerOptions): Promise<Uint8Array> {
	if (options.model instanceof Uint8Array) return Promise.resolve(options.model);

	return fetchMaiaModel({
		url: String(options.model),
		cache: options.cache ?? true,
		cacheName: options.cacheName,
	});
}

export function createWebMaia(options: WebMaiaOptions): Maia {
	return createMaia({
		runner: createWebRunner(options),
		cacheSize: options.cacheSize,
	});
}
