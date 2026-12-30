import { describe, expect, it, vi } from "vitest";

import { createOnnxRunner } from "../onnx";
import type { OnnxTensorLike } from "../onnx";
import { FakeTensor } from "./fakeOrt";

type RunMock = (
	feeds: Record<string, OnnxTensorLike>
) => Promise<Record<string, OnnxTensorLike | undefined>>;

describe("createOnnxRunner", () => {
	it("passes expected feeds, copies logits and disposes every tensor", async () => {
		FakeTensor.reset();
		const moveData = Float32Array.of(0.1, 0.2, 0.3);
		const run = vi.fn<RunMock>(() =>
			Promise.resolve({
				logits_move: new FakeTensor("float32", moveData, [1, 4352]),
				logits_value: new FakeTensor("float32", Float32Array.of(-1, 0, 2), [1, 3]),
			})
		);
		const runner = createOnnxRunner({ ort: { Tensor: FakeTensor }, session: { run } });

		const out = await runner.run({
			tokens: new Float32Array(768),
			eloSelf: 1700,
			eloOppo: 1200,
		});
		moveData.fill(0);

		expect(out.moveLogits).toEqual(new Float32Array([0.1, 0.2, 0.3]));
		expect(out.valueLogits).toEqual(new Float32Array([-1, 0, 2]));
		expect(FakeTensor.instances.every((t) => t.disposed)).toBe(true);

		expect(FakeTensor.instances[0]?.dims).toEqual([1, 64, 12]);
		expect(FakeTensor.instances[1]?.data[0]).toBe(1700);
		expect(FakeTensor.instances[2]?.data[0]).toBe(1200);
	});

	it("supports custom tensor names and omits valueLogits when model has none", async () => {
		FakeTensor.reset();
		const run = vi.fn<RunMock>(() =>
			Promise.resolve({
				policy: new FakeTensor("float32", Float32Array.of(1, 2), [1, 4352]),
			})
		);
		const runner = createOnnxRunner({
			ort: { Tensor: FakeTensor },
			session: { run },
			inputNames: { tokens: "x", eloSelf: "s", eloOppo: "o" },
			moveOutput: "policy",
		});

		const out = await runner.run({ tokens: new Float32Array(768), eloSelf: 1, eloOppo: 2 });
		expect(out.valueLogits).toBeUndefined();
		expect(run.mock.calls[0]?.[0] ? Object.keys(run.mock.calls[0][0]) : []).toEqual([
			"x",
			"s",
			"o",
		]);
	});
});
