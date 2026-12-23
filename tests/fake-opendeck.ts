import { type ChildProcess, execFile } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { type WebSocket, WebSocketServer } from "ws";

export const pluginId = "com.franciscofdez05.vscode-utility-streamdesk";
export const pluginFolder = path.resolve(import.meta.dirname, "..", `${pluginId}.sdPlugin`);

export type HostMessage = {
	event: string;
	context?: string;
	payload?: Record<string, unknown>;
	uuid?: string;
};

// Imita lo que hace OpenDeck 2.14.3: argumentos de arranque, carpeta de trabajo, version anunciada
// y eventos sin campo "id". El identificador incluye ".sdPlugin", como en OpenDeck.
export class FakeOpenDeck {
	readonly messages: HostMessage[] = [];
	output = "";
	private readonly waiters = new Set<() => void>();
	private socket: WebSocket | undefined;

	private constructor(
		private readonly server: WebSocketServer,
		private readonly installFolder: string,
		private readonly platform: string
	) {}

	private child: ChildProcess | undefined;

	static async start(platform: "windows" | "linux", config: { pairingCode: string; basePort: number }): Promise<FakeOpenDeck> {
		const installFolder = mkdtempSync(path.join(tmpdir(), "fake-opendeck-"));
		cpSync(pluginFolder, path.join(installFolder, `${pluginId}.sdPlugin`), { recursive: true });
		// La configuracion va en una carpeta temporal: los tests no tocan la del usuario.
		const configFolder = path.join(installFolder, "config", "vscode-utility-streamdesk");
		mkdirSync(configFolder, { recursive: true });
		writeFileSync(path.join(configFolder, "config.json"), JSON.stringify({ ...config, recentFolders: [] }));
		const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
		await new Promise<void>((resolve) => server.once("listening", resolve));
		const host = new FakeOpenDeck(server, installFolder, platform);
		host.launch();
		return host;
	}

	private launch(): void {
		this.server.on("connection", (socket) => {
			this.socket = socket;
			socket.on("message", (data) => {
				this.messages.push(JSON.parse(data.toString()) as HostMessage);
				this.waiters.forEach((notify) => notify());
			});
		});
		const cwd = path.join(this.installFolder, `${pluginId}.sdPlugin`);
		const info = {
			application: { font: "ui-sans-serif", language: "es", platform: this.platform, platformVersion: "1", version: "7.1.0" },
			plugin: { uuid: `${pluginId}.sdPlugin`, version: "0.1.0.0" },
			devicePixelRatio: 0,
			colors: {},
			devices: [{ id: "sd-test", name: "Test", size: { rows: 3, columns: 5 }, type: 0 }]
		};
		const port = String((this.server.address() as AddressInfo).port);
		const manifest = JSON.parse(readFileSync(path.join(cwd, "manifest.json"), "utf8")) as { CodePath: string };
		this.child = execFile(
			process.env.PLUGIN_NODE_PATH ?? process.execPath,
			[manifest.CodePath, "-port", port, "-pluginUUID", `${pluginId}.sdPlugin`, "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)],
			{ cwd, env: { ...process.env, APPDATA: path.join(this.installFolder, "config"), XDG_CONFIG_HOME: path.join(this.installFolder, "config") } },
			(_error, stdout, stderr) => {
				this.output = stdout + stderr;
			}
		);
	}

	// Cada accion usa su nombre como contexto, asi cada test puede distinguir sus mensajes.
	send(event: string, actionName: string, settings: Record<string, unknown> = {}, payload: Record<string, unknown> = {}): void {
		const controller = actionName === "dial" ? "Encoder" : "Keypad";
		const fullPayload = event === "sendToPlugin" ? payload : { settings, coordinates: { row: 0, column: 0 }, controller, state: 0, isInMultiAction: false, ...payload };
		this.socket?.send(JSON.stringify({ event, action: `${pluginId}.${actionName}`, context: actionName, device: "sd-test", payload: fullPayload }));
	}

	// Espera un mensaje del plugin que cumpla la condicion, incluidos los ya recibidos.
	async waitFor(predicate: (message: HostMessage) => boolean, timeoutMs = 5000): Promise<HostMessage> {
		return new Promise((resolve, reject) => {
			const finish = (): boolean => {
				const found = this.messages.find(predicate);
				if (found) {
					clearTimeout(timer);
					this.waiters.delete(finish);
					resolve(found);
				}
				return !!found;
			};
			const timer = setTimeout(() => {
				this.waiters.delete(finish);
				reject(new Error(`Mensaje no recibido. Recibidos: ${JSON.stringify(this.messages)} Salida: ${this.output}`));
			}, timeoutMs);
			if (!finish()) {
				this.waiters.add(finish);
			}
		});
	}

	async stop(): Promise<void> {
		const child = this.child;
		if (child && child.exitCode === null) {
			const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
			child.kill();
			await exited;
		}
		await new Promise<void>((resolve) => this.server.close(() => resolve()));
		rmSync(this.installFolder, { recursive: true, force: true, maxRetries: 5 });
	}
}
