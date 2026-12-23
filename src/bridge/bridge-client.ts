// Cliente WebSocket que usa la extension. No importa "vscode" para poder probarlo aparte.
import WebSocket from "ws";

import { createNonce, createProof, isSameProof } from "./pairing.js";
import {
	authOkSchema,
	bridgePath,
	type BridgeRequest,
	helloSchema,
	maxHandshakeBytes,
	maxMessageBytes,
	parseMessage,
	portCount,
	protocolVersion,
	type RequestResult,
	requestSchema,
	type WindowState
} from "./protocol.js";

export type BridgeStatus = "connected" | "searching" | "unpaired" | "rejected";

export type BridgeClientOptions = {
	getBasePort: () => number;
	getPairingCode: () => Promise<string | undefined>;
	getState: () => WindowState;
	handleRequest: (body: BridgeRequest["body"], notifyConfirmation: () => void) => Promise<RequestResult>;
	onStatus: (status: BridgeStatus) => void;
	// Hay un plugin escuchando, pero falta el codigo.
	onUnpairedServer?: () => void;
	minRetryMs?: number;
	maxRetryMs?: number;
	handshakeTimeoutMs?: number;
};

type AttemptResult = "connected" | "absent" | "unpaired" | "rejected";

export class BridgeClient {
	private socket: WebSocket | undefined;
	private readonly attempts = new Set<WebSocket>();
	private retryTimer: NodeJS.Timeout | undefined;
	private retryMs: number;
	private generation = 0;
	private isDisposed = false;
	private lastState = "";

	constructor(private readonly options: BridgeClientOptions) {
		this.retryMs = options.minRetryMs ?? 1000;
	}

	get isConnected(): boolean {
		return this.socket !== undefined;
	}

	// Empieza de cero: al arrancar, al cambiar el codigo o al cambiar el puerto.
	reconnect(): void {
		this.generation++;
		clearTimeout(this.retryTimer);
		this.retryMs = this.options.minRetryMs ?? 1000;
		this.closeSockets();
		void this.search(this.generation);
	}

	// Adelanta el siguiente intento, por ejemplo al enfocar la ventana.
	retryNow(): void {
		if (!this.socket && this.attempts.size === 0) {
			this.reconnect();
		}
	}

	sendState(): void {
		if (!this.socket) {
			return;
		}
		const message = JSON.stringify({ type: "state", state: this.options.getState() });
		if (message !== this.lastState) {
			this.lastState = message;
			this.socket.send(message);
		}
	}

	dispose(): void {
		this.isDisposed = true;
		this.generation++;
		clearTimeout(this.retryTimer);
		this.closeSockets();
	}

	private closeSockets(): void {
		const sockets = [...this.attempts, ...(this.socket ? [this.socket] : [])];
		this.socket = undefined;
		this.attempts.clear();
		sockets.forEach((socket) => socket.terminate());
	}

	private async search(generation: number): Promise<void> {
		const code = await this.options.getPairingCode();
		if (generation !== this.generation) {
			return;
		}
		const basePort = this.options.getBasePort();
		const ports = Array.from({ length: portCount }, (_, index) => basePort + index);
		// En paralelo: en Windows, un puerto cerrado tarda en responder.
		const results = await Promise.all(ports.map((port) => this.tryPort(port, code, generation)));
		if (generation !== this.generation || this.socket) {
			return;
		}
		const wasRejected = results.includes("rejected");
		const wasUnpaired = results.includes("unpaired");
		this.options.onStatus(wasRejected ? "rejected" : code ? "searching" : "unpaired");
		if (wasUnpaired) {
			this.options.onUnpairedServer?.();
		}
		this.scheduleRetry(generation, wasRejected || wasUnpaired);
	}

	private scheduleRetry(generation: number, wasRefused: boolean): void {
		if (this.isDisposed) {
			return;
		}
		const maxRetryMs = this.options.maxRetryMs ?? 15_000;
		const delay = wasRefused ? maxRetryMs : this.retryMs;
		this.retryMs = Math.min(this.retryMs * 2, maxRetryMs);
		this.retryTimer = setTimeout(() => void this.search(generation), delay);
	}

	private tryPort(port: number, code: string | undefined, generation: number): Promise<AttemptResult> {
		return new Promise((resolve) => {
			const socket = new WebSocket(`ws://127.0.0.1:${port}${bridgePath}`, {
				perMessageDeflate: false,
				maxPayload: maxMessageBytes,
				followRedirects: false
			});
			const clientNonce = createNonce();
			let serverNonce: string | undefined;
			let result: AttemptResult = "absent";
			let isReady = false;
			this.attempts.add(socket);
			const timer = setTimeout(() => socket.terminate(), this.options.handshakeTimeoutMs ?? 3000);

			socket.on("error", () => socket.terminate());
			socket.on("close", () => {
				clearTimeout(timer);
				this.attempts.delete(socket);
				resolve(result);
				if (this.socket === socket) {
					this.socket = undefined;
					if (generation === this.generation) {
						this.options.onStatus("searching");
						this.retryMs = this.options.minRetryMs ?? 1000;
						this.scheduleRetry(generation, false);
					}
				}
			});
			socket.on("message", (data) => {
				const text = data.toString();
				if (isReady) {
					void this.handleMessage(socket, text);
					return;
				}
				if (text.length > maxHandshakeBytes) {
					socket.terminate();
				} else if (serverNonce === undefined) {
					const hello = parseMessage(helloSchema, text);
					if (!hello) {
						socket.terminate();
						return;
					}
					serverNonce = hello.serverNonce;
					if (!code) {
						result = "unpaired";
						socket.send(JSON.stringify({ type: "unpaired" }));
						return;
					}
					result = "rejected";
					const proof = createProof(code, "client", port, serverNonce, clientNonce);
					socket.send(JSON.stringify({ type: "auth", protocolVersion, clientNonce, proof }));
				} else {
					// El servidor tambien tiene que demostrar que conoce el codigo.
					const reply = parseMessage(authOkSchema, text);
					const isGenuine = reply && code && isSameProof(createProof(code, "server", port, serverNonce, clientNonce), reply.proof);
					if (!isGenuine || this.socket || generation !== this.generation) {
						socket.terminate();
						return;
					}
					clearTimeout(timer);
					isReady = true;
					this.attempts.delete(socket);
					this.socket = socket;
					this.lastState = "";
					this.options.onStatus("connected");
					this.sendState();
					resolve("connected");
				}
			});
		});
	}

	private async handleMessage(socket: WebSocket, text: string): Promise<void> {
		const request = parseMessage(requestSchema, text);
		if (!request) {
			socket.terminate();
			return;
		}
		const reply = (message: object): void => {
			if (socket.readyState === WebSocket.OPEN) {
				socket.send(JSON.stringify(message));
			}
		};
		let result: RequestResult;
		try {
			result = await this.options.handleRequest(request.body, () => reply({ type: "event", id: request.id, event: "awaitingConfirmation" }));
		} catch {
			result = { error: "failed" };
		}
		reply({ type: "response", id: request.id, ...result });
	}
}
