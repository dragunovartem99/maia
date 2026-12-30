export function maiaSessionOptions<T extends { extra?: Record<string, unknown> }>({
	disableQuantQdq,
	defaults,
	sessionOptions,
}: {
	disableQuantQdq: boolean;
	defaults: T;
	sessionOptions?: T;
}): T {
	const defaultExtra = defaults.extra ?? {};
	const userExtra = sessionOptions?.extra ?? {};

	return {
		...defaults,
		...sessionOptions,
		extra: {
			...defaultExtra,
			...userExtra,
			session: {
				disable_quant_qdq: disableQuantQdq ? "1" : "0",
				...asRecord(defaultExtra.session),
				...asRecord(userExtra.session),
			},
		},
	};
}

function asRecord(value: unknown): Record<string, unknown> {
	return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
