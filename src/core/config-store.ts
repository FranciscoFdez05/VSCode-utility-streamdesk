// Guarda el codigo de emparejamiento, el puerto y las carpetas recientes en la carpeta del usuario.
// Vale para Elgato y para OpenDeck a la vez, asi que basta con emparejar una vez.
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

import { createPairingCode, normalizePairingCode } from "../bridge/pairing.js";
import { defaultBasePort, portCount } from "../bridge/protocol.js";

const maxRecentFolders = 20;

export const basePortSchema = z.number().int().min(1024).max(65535 - portCount);

const configSchema = z.object({
	pairingCode: z.string().refine((code) => normalizePairingCode(code) === code),
	basePort: basePortSchema,
	recentFolders: z.array(z.object({ uri: z.string().max(2048), name: z.string().max(200) })).max(maxRecentFolders)
});

export type RecentFolder = { uri: string; name: string };
type Config = z.infer<typeof configSchema>;

export function getConfigFolder(platform: NodeJS.Platform, environment: NodeJS.ProcessEnv, homeDirectory: string): string {
	const base =
		platform === "win32"
			? environment.APPDATA || path.join(homeDirectory, "AppData", "Roaming")
			: environment.XDG_CONFIG_HOME || path.join(homeDirectory, ".config");
	return path.join(base, "vscode-utility-streamdesk");
}

export class ConfigStore {
	private config: Config;
	private readonly filePath: string;

	constructor(private readonly folder = getConfigFolder(process.platform, process.env, os.homedir())) {
		this.filePath = path.join(folder, "config.json");
		const existing = this.read();
		this.config = existing ?? { pairingCode: createPairingCode(), basePort: defaultBasePort, recentFolders: [] };
		if (!existing) {
			this.save();
		}
	}

	get pairingCode(): string {
		return this.config.pairingCode;
	}

	get basePort(): number {
		return this.config.basePort;
	}

	get recentFolders(): readonly RecentFolder[] {
		return this.config.recentFolders;
	}

	regeneratePairingCode(): void {
		this.config.pairingCode = createPairingCode();
		this.save();
	}

	setBasePort(port: number): void {
		this.config.basePort = port;
		this.save();
	}

	addRecentFolder(folder: RecentFolder): void {
		const [first] = this.config.recentFolders;
		if (first?.uri === folder.uri && first.name === folder.name) {
			return;
		}
		this.config.recentFolders = [folder, ...this.config.recentFolders.filter((other) => other.uri !== folder.uri)].slice(0, maxRecentFolders);
		this.save();
	}

	private read(): Config | undefined {
		try {
			return configSchema.parse(JSON.parse(readFileSync(this.filePath, "utf8")));
		} catch {
			return undefined;
		}
	}

	// Escribe aparte y renombra, para no dejar el archivo a medias.
	private save(): void {
		mkdirSync(this.folder, { recursive: true, mode: 0o700 });
		const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
		writeFileSync(temporaryPath, JSON.stringify(this.config, null, "\t"), { mode: 0o600 });
		chmodSync(temporaryPath, 0o600);
		renameSync(temporaryPath, this.filePath);
	}
}
