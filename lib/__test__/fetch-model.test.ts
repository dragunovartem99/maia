import { describe, expect, it, vi } from "vitest";

import { fetchMaiaModel } from "../fetch-model";

function fakeCacheStorage(initial?: Uint8Array) {
	const store = new Map<string, Uint8Array>(
		initial ? [["https://example.com/maia.onnx", initial]] : []
	);
	const put = vi.fn<(url: string, res: Response) => Promise<void>>(async (url, res) => {
		store.set(url, new Uint8Array(await res.arrayBuffer()));
	});

	const bucket = {
		match: (url: string) => {
			const bytes = store.get(url);
			return Promise.resolve(bytes ? new Response(new Uint8Array(bytes)) : undefined);
		},
		put,
	};

	return {
		storage: { open: () => Promise.resolve(bucket) } as unknown as CacheStorage,
		put,
		store,
	};
}

describe("fetchMaiaModel", () => {
	it("caches downloaded bytes in Cache Storage and serves subsequent loads from cache", async () => {
		const cache = fakeCacheStorage();
		const fetcher = vi.fn<typeof fetch>(() =>
			Promise.resolve(new Response(new Uint8Array([4, 5, 6])))
		);

		const first = await fetchMaiaModel({
			url: "https://example.com/maia.onnx",
			fetcher,
			storage: cache.storage,
		});
		const second = await fetchMaiaModel({
			url: "https://example.com/maia.onnx",
			fetcher,
			storage: cache.storage,
		});

		expect(Array.from(first)).toEqual([4, 5, 6]);
		expect(Array.from(second)).toEqual([4, 5, 6]);
		expect(fetcher).toHaveBeenCalledTimes(1);
		expect(cache.put).toHaveBeenCalledTimes(1);
	});

	it("uses pre-cached bytes without fetching and skips Cache Storage when cache is false", async () => {
		const cache = fakeCacheStorage(new Uint8Array([1, 2]));
		const fetcher = vi.fn<typeof fetch>(() =>
			Promise.resolve(new Response(new Uint8Array([9])))
		);

		const hit = await fetchMaiaModel({
			url: "https://example.com/maia.onnx",
			fetcher,
			storage: cache.storage,
		});
		expect(Array.from(hit)).toEqual([1, 2]);

		const fresh = await fetchMaiaModel({
			url: "https://example.com/maia.onnx",
			fetcher,
			storage: cache.storage,
			cache: false,
		});
		expect(Array.from(fresh)).toEqual([9]);
	});

	it("survives Cache Storage failures and throws on HTTP errors", async () => {
		const brokenStorage = {
			open: () => Promise.reject(new Error("private mode")),
		} as unknown as CacheStorage;
		const ok = await fetchMaiaModel({
			url: "https://example.com/maia.onnx",
			fetcher: () => Promise.resolve(new Response(new Uint8Array([7]))),
			storage: brokenStorage,
		});
		expect(Array.from(ok)).toEqual([7]);

		await expect(
			fetchMaiaModel({
				url: "https://example.com/maia.onnx",
				fetcher: () => Promise.resolve(new Response(null, { status: 404 })),
			})
		).rejects.toThrow("404");
	});
});
