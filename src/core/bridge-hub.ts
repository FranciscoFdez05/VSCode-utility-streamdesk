// Une el servidor, el registro de ventanas y la configuracion, y avisa a las acciones de los cambios.
import { BridgeServer } from "../bridge/bridge-server.js";
import type { RequestBody, RequestResult } from "../bridge/protocol.js";
import type { ConfigStore } from "./config-store.js";
import { focusedTarget, type RegisteredWindow, WindowRegistry } from "./window-registry.js";

const portRetryMs = 10_000;
// La extension reintenta cada 15 segundos: pasado este margen sin intentos, ya no hay nadie sin emparejar.
const rejectionMemoryMs = 40_000;

export type Unavailability = "offline" | "unpaired" | "portBusy" | "windowClosed";
export type Target = { window: RegisteredWindow } | { problem: Unavailability };

export class BridgeHub {
	readonly registry = new WindowRegistry();
	private readonly server: BridgeServer;
	private readonly listeners = new Set<() => void>();
	private isPortBusy = false;
	private wasRejected = false;
	private rejectionTimer: NodeJS.Timeout | undefined;
	private portTimer: NodeJS.Timeout | undefined;

	constructor(readonly config: ConfigStore) {
		this.server = new BridgeServer({
			getPairingCode: () => config.pairingCode,
			onState: (id, state) => {
				this.wasRejected = false;
				this.registry.update(id, state);
				if (state.folderUri && state.isFocused) {
					config.addRecentFolder({ uri: state.folderUri, name: state.name });
				}
				this.notify();
			},
			onDisconnect: (id) => {
				this.registry.remove(id);
				this.notify();
			},
			onRejected: () => {
				clearTimeout(this.rejectionTimer);
				this.wasRejected = true;
				this.rejectionTimer = setTimeout(() => {
					this.wasRejected = false;
					this.notify();
				}, rejectionMemoryMs);
				this.notify();
			}
		});
	}

	get port(): number | undefined {
		return this.server.port;
	}

	onChange(listener: () => void): void {
		this.listeners.add(listener);
	}

	async start(): Promise<void> {
		clearTimeout(this.portTimer);
		await this.server.stop();
		this.isPortBusy = (await this.server.start(this.config.basePort)) === undefined;
		if (this.isPortBusy) {
			this.portTimer = setTimeout(() => void this.start(), portRetryMs);
		}
		this.notify();
	}

	async changePort(port: number): Promise<void> {
		this.config.setBasePort(port);
		await this.start();
	}

	regeneratePairingCode(): void {
		this.config.regeneratePairingCode();
		this.server.disconnectAll();
	}

	resolve(target: string | undefined): Target {
		const window = this.registry.resolve(target);
		if (window) {
			return { window };
		}
		if (this.isPortBusy) {
			return { problem: "portBusy" };
		}
		if (this.registry.resolve(focusedTarget)) {
			return { problem: "windowClosed" };
		}
		return { problem: this.wasRejected ? "unpaired" : "offline" };
	}

	async request(windowId: string, body: RequestBody, onAwaitingConfirmation?: () => void): Promise<RequestResult> {
		return this.server.request(windowId, body, onAwaitingConfirmation);
	}

	private notify(): void {
		this.listeners.forEach((listener) => listener());
	}
}
