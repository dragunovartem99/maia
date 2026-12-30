export type FetchMaiaModelOptions = {
	url: string;
	// Cache Storage bucket name; defaults to "maia-models".
	cacheName?: string;
	cache?: boolean;
	storage?: CacheStorage | null;
	fetcher?: typeof fetch;
	signal?: AbortSignal;
};

// Fetches model weights with Cache Storage persistence. Cache failures (e.g. private mode)
// never fail the download itself.
export async function fetchMaiaModel(options: FetchMaiaModelOptions): Promise<Uint8Array> {
	const {
		url,
		cacheName = "maia-models",
		cache = true,
		storage = globalThis.caches,
		fetcher = globalThis.fetch,
		signal,
	} = options;

	const bucket =
		cache && storage ? await storage.open(cacheName).catch(() => undefined) : undefined;
	const cached = bucket ? await bucket.match(url).catch(() => undefined) : undefined;
	if (cached) return new Uint8Array(await cached.arrayBuffer());

	const response = await fetcher(url, { signal });
	if (!response.ok) throw new Error(`Failed to download Maia model (${response.status}): ${url}`);

	if (bucket) await bucket.put(url, response.clone()).catch(() => undefined);

	return new Uint8Array(await response.arrayBuffer());
}
