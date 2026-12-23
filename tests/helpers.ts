import { createServer } from "node:net";

import type { WindowState } from "../src/bridge/protocol.js";

export function createState(overrides: Partial<WindowState> = {}): WindowState {
	return {
		appName: "Visual Studio Code",
		name: "proyecto",
		folderUri: "file:///c%3A/proyecto",
		isFocused: true,
		isTrusted: true,
		debug: { isActive: false, isPaused: false },
		taskRuns: [],
		diagnostics: { errors: 0, warnings: 0 },
		unsavedCount: 0,
		...overrides
	};
}

async function isFree(port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const server = createServer();
		server.once("error", () => resolve(false));
		server.listen({ host: "127.0.0.1", port, exclusive: true }, () => server.close(() => resolve(true)));
	});
}

// Puerto base con todo su rango libre. Al azar, para que los archivos de test no choquen entre si.
export async function findBasePort(): Promise<number> {
	for (;;) {
		const basePort = 20_000 + Math.floor(Math.random() * 15_000);
		const checks = await Promise.all([0, 1, 2, 3, 4].map((offset) => isFree(basePort + offset)));
		if (checks.every(Boolean)) {
			return basePort;
		}
	}
}

export async function waitUntil(condition: () => boolean, timeoutMs = 4000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (!condition()) {
		if (Date.now() > deadline) {
			throw new Error(`No se ha cumplido a tiempo: ${condition.toString()}`);
		}
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}
