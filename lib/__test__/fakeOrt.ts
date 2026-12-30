import type { OnnxTensorLike } from "../onnx";

export class FakeTensor implements OnnxTensorLike {
	static instances: FakeTensor[] = [];

	static reset(): void {
		FakeTensor.instances = [];
	}

	readonly data: Float32Array;
	disposed = false;
	readonly dims: readonly number[];

	constructor(_type: string, data: Float32Array, dims: readonly number[]) {
		this.data = data;
		this.dims = dims;
		FakeTensor.instances.push(this);
	}

	dispose() {
		this.disposed = true;
	}
}
