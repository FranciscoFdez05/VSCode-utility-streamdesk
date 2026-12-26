// Completa la direccion escrita en los ajustes. Devuelve undefined si no es una pagina web.
export function normalizeWebAddress(text: string | undefined): string | undefined {
	const address = text?.trim();
	if (!address) {
		return undefined;
	}
	const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(address);
	const candidate = address.includes("://") ? address : `${isLocal ? "http" : "https"}://${address}`;
	try {
		const url = new URL(candidate);
		return ["http:", "https:"].includes(url.protocol) ? url.href : undefined;
	} catch {
		return undefined;
	}
}
