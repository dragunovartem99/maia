import { LruPromiseCache } from "./lru";
import { sampleMaiaMove } from "./policy";
import { resolveQuery, runPosition, throwIfAborted } from "./predict";
import type { CorePrediction, ResolvedQuery } from "./predict";
import type { Maia, MaiaEngineOptions, MaiaMoveOptions, MaiaPredictOptions } from "./types";

class MaiaEngine implements Maia {
	private readonly cache: LruPromiseCache<CorePrediction>;
	private queue: Promise<void> = Promise.resolve();
	private closed = false;

	constructor(private readonly options: MaiaEngineOptions) {
		this.cache = new LruPromiseCache(options.cacheSize ?? 256);
	}

	private compute(query: ResolvedQuery): Promise<CorePrediction> {
		if (this.closed) return Promise.reject(new Error("Maia engine is disposed"));

		throwIfAborted(query.signal);
		const key = `${query.eloSelf}|${query.eloOppo}|${query.fen}`;
		const hit = this.cache.get(key);
		if (hit) return hit;

		const task = this.queue.then(() => runPosition({ runner: this.options.runner, query }));
		this.queue = task.then(
			() => undefined,
			() => undefined
		);

		this.cache.set(key, task);
		return task;
	}

	ready(): Promise<void> {
		if (this.closed) return Promise.reject(new Error("Maia engine is disposed"));

		return Promise.resolve(this.options.runner.ready?.());
	}

	async predict(options: MaiaPredictOptions) {
		const start = performance.now();
		const query = resolveQuery(options);
		const core = await this.compute(query);
		const limit = topLimit(options.top, core.moves.length);

		return {
			fen: query.fen,
			eloSelf: query.eloSelf,
			eloOppo: query.eloOppo,
			moves: core.moves.slice(0, limit),
			...(core.wdl ? { wdl: core.wdl, winProbability: core.winProbability } : {}),
			elapsedMs: Math.round((performance.now() - start) * 100) / 100,
		};
	}

	async move(options: MaiaMoveOptions) {
		const core = await this.compute(resolveQuery(options));

		return sampleMaiaMove({
			candidates: core.moves,
			temperature: options.temperature,
			topP: options.topP,
			random: options.random,
		});
	}

	async dispose(): Promise<void> {
		if (this.closed) return;
		this.closed = true;
		this.cache.clear();
		await this.queue;
		await this.options.runner.dispose?.();
	}
}

function topLimit(top: number | undefined, count: number): number {
	if (top === undefined || Number.isNaN(top)) return count;

	return Math.max(0, Math.min(count, Math.floor(top)));
}

export function createMaia({ runner, cacheSize }: MaiaEngineOptions): Maia {
	return new MaiaEngine({ runner, cacheSize });
}
