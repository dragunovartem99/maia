import { describe, expect, it, vi } from "vitest";

import { createOnnxRunner } from "../onnx";
import { FakeTensor } from "./fakeOrt";

function inputs() {
	return { tokens: new Float32Array(768), eloSelf: 1700, eloOppo: 1200 };
}

describe("createOnnxRunner errors and resource disposal", () => {
	it("throws on missing move logits and still disposes all tensors", async () => {
		FakeTensor.reset();
		const runner = createOnnxRunner({
			ort: { Tensor: FakeTensor },
			session: {
				run: () =>
					Promise.resolve({ other: new FakeTensor("float32", new Float32Array(1), [1]) }),
			},
		});

		await expect(runner.run(inputs())).rejects.toThrow(/logits_move/u);
		expect(FakeTensor.instances).toHaveLength(4);
		expect(FakeTensor.instances.filter((t) => t.disposed)).toHaveLength(4);
	});

	it("disposes input tensors when session.run rejects", async () => {
		FakeTensor.reset();
		const runner = createOnnxRunner({
			ort: { Tensor: FakeTensor },
			session: {
				run: () => Promise.reject(new Error("backend crashed")),
			},
		});

		await expect(runner.run(inputs())).rejects.toThrow("backend crashed");
		expect(FakeTensor.instances).toHaveLength(3);
		expect(FakeTensor.instances.filter((t) => t.disposed)).toHaveLength(3);
	});

	it("releases the session only when releaseSession is true, once per runner", async () => {
		FakeTensor.reset();
		const release = vi.fn<() => Promise<void>>(() => Promise.resolve());
		const session = {
			run: () => Promise.resolve({}),
			release,
		};

		const shared = createOnnxRunner({ ort: { Tensor: FakeTensor }, session });
		await shared.dispose?.();
		expect(release).not.toHaveBeenCalled();

		const owned = createOnnxRunner({
			ort: { Tensor: FakeTensor },
			session,
			releaseSession: true,
		});
		await owned.dispose?.();
		await owned.dispose?.();
		expect(release).toHaveBeenCalledTimes(1);
	});
});
