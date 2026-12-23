import { connect } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WebSocket, { WebSocketServer } from "ws";

import { BridgeClient, type BridgeClientOptions } from "../src/bridge/bridge-client.js";
import { BridgeServer } from "../src/bridge/bridge-server.js";
import { createNonce, createPairingCode, createProof } from "../src/bridge/pairing.js";
import { closeCodes, protocolVersion, type WindowState } from "../src/bridge/protocol.js";
import { createState, findBasePort, waitUntil } from "./helpers.js";

const code = createPairingCode();
let basePort: number;
let server: BridgeServer;
let states: Map<string, WindowState>;
let onRejected: ReturnType<typeof vi.fn<() => void>>;
const cleanups: (() => void | Promise<void>)[] = [];

beforeEach(async () => {
	basePort = await findBasePort();
	states = new Map();
	onRejected = vi.fn<() => void>();
	server = new BridgeServer({
		getPairingCode: () => code,
		onState: (id, state) => states.set(id, state),
		onDisconnect: (id) => states.delete(id),
		onRejected,
		handshakeTimeoutMs: 200,
		requestTimeoutMs: 200,
		confirmationTimeoutMs: 600
	});
	cleanups.push(() => server.stop());
});

afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) {
		await cleanup();
	}
});

type RawResult = { closeCode?: number; status?: number; messages: { type: string; serverNonce?: string }[] };

// Cliente sin la logica de la extension, para mandar lo que un atacante mandaria.
async function connectRaw(reply?: (hello: { serverNonce: string }) => string, options: WebSocket.ClientOptions = {}, path = "/bridge"): Promise<RawResult> {
	const socket = new WebSocket(`ws://127.0.0.1:${server.port}${path}`, options);
	const result: RawResult = { messages: [] };
	return new Promise((resolve) => {
		socket.on("unexpected-response", (_request, response) => {
			result.status = response.statusCode;
			resolve(result);
		});
		socket.on("error", () => undefined);
		socket.on("message", (data) => {
			const message = JSON.parse(data.toString()) as { type: string; serverNonce: string };
			result.messages.push(message);
			if (message.type === "hello" && reply) {
				socket.send(reply(message));
			}
		});
		socket.on("close", (closeCode) => {
			result.closeCode = closeCode;
			resolve(result);
		});
	});
}

function createClient(options: Partial<BridgeClientOptions> = {}): { client: BridgeClient; statuses: string[] } {
	const statuses: string[] = [];
	const client = new BridgeClient({
		getBasePort: () => basePort,
		getPairingCode: async () => code,
		getState: () => createState(),
		handleRequest: async () => ({}),
		onStatus: (status) => statuses.push(status),
		minRetryMs: 20,
		maxRetryMs: 50,
		handshakeTimeoutMs: 300,
		...options
	});
	cleanups.push(() => client.dispose());
	client.reconnect();
	return { client, statuses };
}

describe("servidor", () => {
	it("escucha solo en 127.0.0.1 y salta los puertos ocupados", async () => {
		await server.start(basePort);
		const second = new BridgeServer({ getPairingCode: () => code, onState: vi.fn(), onDisconnect: vi.fn(), onRejected: vi.fn() });
		cleanups.push(() => second.stop());
		expect(await second.start(basePort)).toBe(basePort + 1);
		const isReachable = await new Promise<boolean>((resolve) => {
			const socket = connect({ host: "127.0.0.2", port: basePort });
			socket.on("connect", () => {
				socket.destroy();
				resolve(true);
			});
			socket.on("error", () => resolve(false));
		});
		expect(isReachable).toBe(false);
	});

	it("rechaza cualquier Origin, un Host ajeno y otras rutas", async () => {
		await server.start(basePort);
		expect((await connectRaw(undefined, { origin: "http://127.0.0.1" })).status).toBe(403);
		expect((await connectRaw(undefined, { origin: "null" })).status).toBe(403);
		expect((await connectRaw(undefined, { headers: { host: "evil.example" } })).status).toBe(403);
		expect((await connectRaw(undefined, {}, "/")).status).toBe(404);
	});

	it.each([
		["estado sin autenticarse", () => JSON.stringify({ type: "state", state: createState() }), closeCodes.badMessage],
		["texto que no es JSON", () => "hola", closeCodes.badMessage],
		["mensaje grande", () => JSON.stringify({ type: "unpaired", padding: "x".repeat(1000) }), closeCodes.badMessage],
		["prueba inventada", () => JSON.stringify({ type: "auth", protocolVersion, clientNonce: createNonce(), proof: "A".repeat(43) }), closeCodes.unauthorized]
	])("cierra ante: %s", async (_name, reply, expected) => {
		await server.start(basePort);
		const result = await connectRaw(reply);
		expect(result.closeCode).toBe(expected);
		expect(result.messages.map((message) => message.type)).toEqual(["hello"]);
		expect(states.size).toBe(0);
	});

	it("rechaza una prueba hecha con otro codigo o para otro puerto", async () => {
		await server.start(basePort);
		const clientNonce = createNonce();
		for (const [wrongCode, port] of [
			[createPairingCode(), basePort],
			[code, basePort + 1]
		] as const) {
			const result = await connectRaw(({ serverNonce }) =>
				JSON.stringify({ type: "auth", protocolVersion, clientNonce, proof: createProof(wrongCode, "client", port, serverNonce, clientNonce) })
			);
			expect(result.closeCode).toBe(closeCodes.unauthorized);
		}
		expect(onRejected).toHaveBeenCalledTimes(2);
	});

	it("cierra a quien no se identifica a tiempo y limita los intentos", async () => {
		await server.start(basePort);
		expect((await connectRaw()).closeCode).toBe(closeCodes.timeout);
		for (let count = 0; count < 10; count++) {
			await connectRaw(() => "basura");
		}
		expect((await connectRaw(() => "basura")).status).toBe(429);
	});

	it("cierra a un cliente autenticado que manda mensajes invalidos o enormes", async () => {
		await server.start(basePort);
		for (const bad of [JSON.stringify({ type: "state", state: { name: 1 } }), "x".repeat(70_000)]) {
			const socket = new WebSocket(`ws://127.0.0.1:${basePort}/bridge`);
			const closeCode = await new Promise<number>((resolve) => {
				const clientNonce = createNonce();
				socket.on("message", (data) => {
					const message = JSON.parse(data.toString()) as { type: string; serverNonce: string };
					socket.send(
						message.type === "hello"
							? JSON.stringify({ type: "auth", protocolVersion, clientNonce, proof: createProof(code, "client", basePort, message.serverNonce, clientNonce) })
							: bad
					);
				});
				socket.on("error", () => undefined);
				socket.on("close", resolve);
			});
			// 1009: demasiado grande. 1006: el corte llega antes que el aviso.
			expect([closeCodes.badMessage, 1009, 1006]).toContain(closeCode);
		}
	});
});

describe("cliente y servidor", () => {
	it("se conectan, envian el estado y atienden peticiones", async () => {
		await server.start(basePort);
		const handleRequest = vi.fn<BridgeClientOptions["handleRequest"]>(async () => ({ error: "denied" }));
		createClient({ handleRequest });
		await waitUntil(() => states.size === 1);
		const [windowId] = [...states.keys()];
		expect(await server.request(windowId!, { action: "revealWindow" })).toEqual({ error: "denied" });
		expect(handleRequest.mock.calls[0]?.[0]).toEqual({ action: "revealWindow" });
	});

	it("solo reenvia el estado cuando cambia", async () => {
		await server.start(basePort);
		let state = createState();
		const received: number[] = [];
		const { client } = createClient({ getState: () => state });
		await waitUntil(() => states.size === 1);
		const originalSet = states.set.bind(states);
		states.set = (id, value) => {
			received.push(value.unsavedCount);
			return originalSet(id, value);
		};
		client.sendState();
		state = createState({ unsavedCount: 3 });
		client.sendState();
		await waitUntil(() => received.length > 0);
		expect(received).toEqual([3]);
	});

	it("espera mas cuando hay una confirmacion abierta", async () => {
		await server.start(basePort);
		const onConfirmation = vi.fn();
		createClient({
			handleRequest: async (body, notify) => {
				if (body.action === "listTasks") {
					notify();
				}
				await new Promise((resolve) => setTimeout(resolve, 350));
				return {};
			}
		});
		await waitUntil(() => states.size === 1);
		const [windowId] = [...states.keys()];
		expect(await server.request(windowId!, { action: "revealWindow" })).toEqual({ error: "timeout" });
		expect((await server.request(windowId!, { action: "listTasks" }, onConfirmation)).error).toBeUndefined();
		expect(onConfirmation).toHaveBeenCalledOnce();
	});

	it("encuentra el plugin en otro puerto del rango y se reconecta si se reinicia", async () => {
		await server.start(basePort + 2);
		createClient();
		await waitUntil(() => states.size === 1);
		await server.stop();
		await waitUntil(() => states.size === 0);
		await server.start(basePort);
		await waitUntil(() => states.size === 1);
	});

	it("dice si falta el codigo o si no coincide", async () => {
		await server.start(basePort);
		const onUnpairedServer = vi.fn();
		const unpaired = createClient({ getPairingCode: async () => undefined, onUnpairedServer });
		const rejected = createClient({ getPairingCode: async () => createPairingCode() });
		await waitUntil(() => unpaired.statuses.includes("unpaired") && rejected.statuses.includes("rejected"));
		expect(onUnpairedServer).toHaveBeenCalled();
		expect(onRejected).toHaveBeenCalled();
		expect(states.size).toBe(0);
	});

	it("resuelve lo pendiente al perder la conexion", async () => {
		await server.start(basePort);
		const { client } = createClient({ handleRequest: async () => new Promise(() => undefined) });
		await waitUntil(() => states.size === 1);
		const pending = server.request([...states.keys()][0]!, { action: "revealWindow" });
		client.dispose();
		expect(await pending).toEqual({ error: "disconnected" });
	});
});

describe("plugin falso", () => {
	it("la extension no obedece a un servidor que no conoce el codigo, ni le revela nada util", async () => {
		const received: string[] = [];
		const handleRequest = vi.fn(async () => ({}));
		const fakeServer = new WebSocketServer({ host: "127.0.0.1", port: basePort });
		cleanups.push(async () => new Promise<void>((resolve) => fakeServer.close(() => resolve())));
		fakeServer.on("connection", (socket) => {
			socket.on("message", (data) => {
				received.push(data.toString());
				socket.send(JSON.stringify({ type: "authOk", proof: "A".repeat(43) }));
				socket.send(JSON.stringify({ type: "request", id: "1", body: { action: "revealWindow" } }));
			});
			socket.send(JSON.stringify({ type: "hello", protocolVersion, serverNonce: createNonce() }));
		});
		const { client, statuses } = createClient({ handleRequest });
		await waitUntil(() => statuses.includes("rejected"));
		expect(client.isConnected).toBe(false);
		expect(handleRequest).not.toHaveBeenCalled();
		expect(received.join()).not.toContain(code);
		expect(received.every((message) => (JSON.parse(message) as { type: string }).type === "auth")).toBe(true);
	});

	it("no puede reenviar la conversacion al plugin verdadero", async () => {
		await server.start(basePort + 1);
		const relay = new WebSocketServer({ host: "127.0.0.1", port: basePort + 10 });
		cleanups.push(async () => new Promise<void>((resolve) => relay.close(() => resolve())));
		relay.on("connection", (socket) => {
			const upstream = new WebSocket(`ws://127.0.0.1:${basePort + 1}/bridge`);
			upstream.on("message", (data) => socket.send(data.toString()));
			upstream.on("close", () => socket.close());
			upstream.on("error", () => undefined);
			socket.on("message", (data) => upstream.send(data.toString()));
			socket.on("close", () => upstream.close());
		});
		const { client, statuses } = createClient({ getBasePort: () => basePort + 10 });
		await waitUntil(() => statuses.includes("rejected"));
		expect(client.isConnected).toBe(false);
		expect(states.size).toBe(0);
	});
});
