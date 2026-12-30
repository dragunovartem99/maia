export class LruPromiseCache<V> {
	private readonly entries = new Map<string, Promise<V>>();

	constructor(private readonly maxEntries: number) {}

	get(key: string): Promise<V> | undefined {
		const hit = this.entries.get(key);
		if (hit !== undefined) {
			this.entries.delete(key);
			this.entries.set(key, hit);
		}

		return hit;
	}

	set(key: string, value: Promise<V>): void {
		if (this.maxEntries <= 0) return;

		this.entries.set(key, value);
		while (this.entries.size > this.maxEntries) {
			const oldest = this.entries.keys().next().value;
			if (oldest === undefined) break;
			this.entries.delete(oldest);
		}

		void value.catch(() => {
			if (this.entries.get(key) === value) this.entries.delete(key);
		});
	}

	clear(): void {
		this.entries.clear();
	}
}
