import type { MaiaRunner, MaiaRunnerOutput } from "../types";
import { MAIA_MOVE_COUNT } from "../vocab";

export function createFakeRunner(options: { delayMs?: number; withValue?: boolean } = {}) {
	const calls: { eloSelf: number; eloOppo: number; tokensLength: number }[] = [];
	let active = 0;
	let maxActive = 0;
	let released = 0;
	let readyCalls = 0;
	const { delayMs = 2, withValue = false } = options;

	const runner: MaiaRunner = {
		ready() {
			readyCalls++;
			return Promise.resolve();
		},

		async run(input) {
			calls.push({
				eloSelf: input.eloSelf,
				eloOppo: input.eloOppo,
				tokensLength: input.tokens.length,
			});
			active++;
			maxActive = Math.max(maxActive, active);

			if (delayMs > 0) {
				await new Promise<void>((resolve) => {
					setTimeout(resolve, delayMs);
				});
			}

			active--;
			const moveLogits = new Float32Array(MAIA_MOVE_COUNT);
			// Make index 796 (e2e4 from White) stand out without hurting other positions' determinism.
			moveLogits[12 * 64 + 28] = 10;
			moveLogits[6 * 64 + 21] = 5;

			const out: MaiaRunnerOutput = { moveLogits };
			if (withValue) out.valueLogits = Float32Array.of(-2, 0, 4);

			return out;
		},

		dispose() {
			released++;
		},
	};

	return {
		runner,
		calls,
		maxActive: () => maxActive,
		released: () => released,
		readyCalls: () => readyCalls,
	};
}
