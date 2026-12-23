// Servidor WebSocket que aloja el plugin. Solo escucha en 127.0.0.1.
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { type WebSocket, WebSocketServer } from "ws";

import { createNonce, createProof, isSameProof } from "./pairing.js";
import {
	bridgePath,
	clientHandshakeSchema,
	clientMessageSchema,
	closeCodes,
	maxHandshakeBytes,
	maxMessageBytes,
	parseMessage,
	portCount,
	protocolVersion,
	type RequestBody,
	type RequestResult,
	type WindowState
} from "./protocol.js";

const host = "127.0.0.1";
const maxPendingConnections = 8;
const maxWindows = 32;
const maxFailures = 10;
const failureWindowMs = 60_000;

export type BridgeServerOptions = {
	getPairingCode: () => string;
	onState: (windowId: string, state: WindowState) => void;
	onDisconnect: (windowId: string) => void;
	// Alguien ha intentado conectar sin emparejar o con otro codigo.
	onRejected: () => void;
	handshakeTimeoutMs?: number;
	requestTimeoutMs?: number;
	confirmationTimeoutMs?: number;
};

type PendingRequest = {
	finish: (result: RequestResult) => void;
	extend: () => void;
};

type Connection = {
	socket: WebSocket;
	requests: Map<string, PendingRequest>;
};

export class BridgeServer {
	private httpServer: Server | undefined;
	private readonly socketServer = new WebSocketServer({ noServer: true, maxPayload: maxMessageBytes, perMessageDeflate: false });
	private readonly connections = new Map<string, Connection>();
	private readonly pendingSockets = new Set<WebSocket>();
	private failureTimes: number[] = [];
	private currentPort: number | undefined;

	constructor(private readonly options: BridgeServerOptions) {}

	get port(): number | undefined {
		return this.currentPort;
	}

	// Prueba los puertos del rango por orden. Devuelve undefined si todos estan ocupados.
	async start(basePort: number): Promise<number | undefined> {
		for (let port = basePort; port < basePort + portCount; port++) {
			const server = await listen(port);
			if (server) {
				this.httpServer = server;
				this.currentPort = port;
				server.on("upgrade", (request, socket, head) => {
					const status = this.checkUpgrade(request, port);
					if (status) {
						socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
						return;
					}
					this.socketServer.handleUpgrade(request, socket, head, (webSocket) => this.authenticate(webSocket, port));
				});
				return port;
			}
		}
		return undefined;
	}

	async stop(): Promise<void> {
		const server = this.httpServer;
		this.httpServer = undefined;
		this.currentPort = undefined;
		this.disconnectAll();
		if (server) {
			await new Promise<void>((resolve) => {
				server.close(() => resolve());
				server.closeAllConnections();
			});
		}
	}

	disconnectAll(): void {
		for (const socket of [...this.pendingSockets, ...[...this.connections.values()].map((connection) => connection.socket)]) {
			socket.terminate();
		}
	}

	async request(windowId: string, body: RequestBody, onAwaitingConfirmation?: () => void): Promise<RequestResult> {
		const connection = this.connections.get(windowId);
		if (!connection) {
			return { error: "disconnected" };
		}
		const id = randomUUID();
		return new Promise((resolve) => {
			const startTimer = (timeoutMs: number): NodeJS.Timeout => setTimeout(() => finish({ error: "timeout" }), timeoutMs);
			const finish = (result: RequestResult): void => {
				clearTimeout(timer);
				connection.requests.delete(id);
				resolve(result);
			};
			let timer = startTimer(this.options.requestTimeoutMs ?? 20_000);
			connection.requests.set(id, {
				finish,
				extend: () => {
					clearTimeout(timer);
					timer = startTimer(this.options.confirmationTimeoutMs ?? 130_000);
					onAwaitingConfirmation?.();
				}
			});
			connection.socket.send(JSON.stringify({ type: "request", id, body }));
		});
	}

	private checkUpgrade(request: IncomingMessage, port: number): string | undefined {
		// Los navegadores siempre envian Origin; la extension, nunca.
		if (request.headers.origin !== undefined || request.headers.host !== `${host}:${port}`) {
			return "403 Forbidden";
		}
		if (request.url !== bridgePath) {
			return "404 Not Found";
		}
		const now = Date.now();
		this.failureTimes = this.failureTimes.filter((time) => now - time < failureWindowMs);
		if (this.failureTimes.length >= maxFailures || this.pendingSockets.size >= maxPendingConnections || this.connections.size >= maxWindows) {
			return "429 Too Many Requests";
		}
		return undefined;
	}

	private authenticate(socket: WebSocket, port: number): void {
		const serverNonce = createNonce();
		this.pendingSockets.add(socket);
		const timer = setTimeout(() => socket.close(closeCodes.timeout), this.options.handshakeTimeoutMs ?? 3000);
		const leave = (): void => {
			clearTimeout(timer);
			this.pendingSockets.delete(socket);
		};
		socket.on("error", () => socket.terminate());
		socket.on("close", leave);
		socket.once("message", (data, isBinary) => {
			leave();
			const text = data.toString();
			// Se descarta por tamano antes de interpretar nada.
			const message = isBinary || text.length > maxHandshakeBytes ? undefined : parseMessage(clientHandshakeSchema, text);
			if (!message) {
				this.failureTimes.push(Date.now());
				socket.close(closeCodes.badMessage);
				return;
			}
			if (message.type === "unpaired") {
				socket.close(closeCodes.unauthorized);
				this.options.onRejected();
				return;
			}
			const code = this.options.getPairingCode();
			const expected = createProof(code, "client", port, serverNonce, message.clientNonce);
			if (message.protocolVersion !== protocolVersion || !isSameProof(expected, message.proof)) {
				this.failureTimes.push(Date.now());
				socket.close(closeCodes.unauthorized);
				this.options.onRejected();
				return;
			}
			this.accept(socket);
			socket.send(JSON.stringify({ type: "authOk", proof: createProof(code, "server", port, serverNonce, message.clientNonce) }));
		});
		socket.send(JSON.stringify({ type: "hello", protocolVersion, serverNonce }));
	}

	private accept(socket: WebSocket): void {
		const windowId = randomUUID();
		const connection: Connection = { socket, requests: new Map() };
		this.connections.set(windowId, connection);
		socket.on("message", (data, isBinary) => {
			const message = isBinary ? undefined : parseMessage(clientMessageSchema, data.toString());
			if (!message) {
				socket.close(closeCodes.badMessage);
			} else if (message.type === "state") {
				this.options.onState(windowId, message.state);
			} else if (message.type === "event") {
				connection.requests.get(message.id)?.extend();
			} else {
				connection.requests.get(message.id)?.finish({ error: message.error, tasks: message.tasks });
			}
		});
		socket.on("close", () => {
			this.connections.delete(windowId);
			for (const pending of [...connection.requests.values()]) {
				pending.finish({ error: "disconnected" });
			}
			this.options.onDisconnect(windowId);
		});
	}
}

async function listen(port: number): Promise<Server | undefined> {
	const server = createServer((_request, response) => {
		response.writeHead(404).end();
	});
	return new Promise((resolve) => {
		server.once("error", () => resolve(undefined));
		server.listen({ host, port, exclusive: true }, () => {
			server.removeAllListeners("error");
			server.on("error", () => undefined);
			resolve(server);
		});
	});
}
