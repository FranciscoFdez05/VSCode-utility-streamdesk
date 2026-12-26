import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BridgeClient, type BridgeClientOptions } from "../src/bridge/bridge-client.js";
import { createPairingCode, formatPairingCode } from "../src/bridge/pairing.js";
import type { WindowState } from "../src/bridge/protocol.js";
import { FakeOpenDeck, type HostMessage } from "./fake-opendeck.js";
import { createState, findBasePort, waitUntil } from "./helpers.js";

// Requiere haber ejecutado antes: npm run build
const code = createPairingCode();
const clients: BridgeClient[] = [];
let basePort: number;
let host: FakeOpenDeck;

type FakeWindow = { client: BridgeClient; setState: (state: WindowState) => void; handleRequest: ReturnType<typeof vi.fn<BridgeClientOptions["handleRequest"]>> };

// Bridge falsa: usa el cliente real, pero inventa el estado y las respuestas.
async function openWindow(initialState = createState(), pairingCode: string | undefined = code): Promise<FakeWindow> {
	let state = initialState;
	const handleRequest = vi.fn<BridgeClientOptions["handleRequest"]>(async () => ({}));
	const client = new BridgeClient({
		getBasePort: () => basePort,
		getPairingCode: async () => pairingCode,
		getState: () => state,
		handleRequest,
		onStatus: () => undefined,
		minRetryMs: 20,
		maxRetryMs: 100
	});
	clients.push(client);
	client.reconnect();
	return {
		client,
		handleRequest,
		setState: (next) => {
			state = next;
			client.sendState();
		}
	};
}

function hasTitle(actionName: string, title: string): (message: HostMessage) => boolean {
	return (message) => message.event === "setTitle" && message.context === actionName && message.payload?.title === title;
}

function hasAlert(actionName: string): (message: HostMessage) => boolean {
	return (message) => message.event === "showAlert" && message.context === actionName;
}

describe.each(["windows", "linux"] as const)("plugin compilado, lanzado como OpenDeck en %s", (platform) => {
	beforeEach(async () => {
		basePort = await findBasePort();
		host = await FakeOpenDeck.start(platform, { pairingCode: code, basePort });
		await host.waitFor((message) => message.event === "registerPlugin");
	});

	afterEach(async () => {
		clients.splice(0).forEach((client) => client.dispose());
		await host.stop();
	});

	it("sin VS Code lo dice en todas las teclas y avisa al pulsar", async () => {
		const names = ["connection", "command", "shortcut", "task", "debug", "terminal", "git", "status", "window", "assistant", "web", "folder"];
		names.forEach((name) => host.send("willAppear", name));
		for (const name of names) {
			await host.waitFor(hasTitle(name, "Sin\nVS Code"));
			host.send("keyDown", name);
			await host.waitFor(hasAlert(name));
		}
	});

	it("abre VS Code sin ninguna ventana conectada", async () => {
		// Un programa que termina solo hace de VS Code.
		const program = process.platform === "win32" ? path.join(process.env.SystemRoot ?? "", "System32", "whoami.exe") : "true";
		host.send("willAppear", "launch", { program });
		await host.waitFor(hasTitle("launch", "Abrir\nVS Code"));
		host.send("keyDown", "launch", { program });
		await host.waitFor((message) => message.event === "showOk" && message.context === "launch");
		host.send("keyDown", "launch", { program: "no-existe-este-programa" });
		await host.waitFor(hasTitle("launch", "Falta\nVS Code"));
		await host.waitFor(hasAlert("launch"));
	});

	it("distingue una ventana sin emparejar", async () => {
		host.send("willAppear", "connection");
		await openWindow(createState(), createPairingCode());
		await host.waitFor(hasTitle("connection", "Sin\nemparejar"));
	});

	it("actualiza las teclas con cada cambio, sin repetir envios", async () => {
		host.send("willAppear", "status", { kind: "problems" });
		host.send("willAppear", "git", { operation: "view" });
		host.send("willAppear", "debug", { operation: "start" });
		host.send("willAppear", "task", { taskKey: '["npm","","build"]' });
		const window = await openWindow();
		await host.waitFor(hasTitle("status", "0 err\n0 avisos"));
		window.setState(
			createState({
				diagnostics: { errors: 2, warnings: 1 },
				git: { branch: "main", changes: 4, ahead: 0, behind: 0 },
				debug: { isActive: true, isPaused: true },
				taskRuns: [{ taskKey: '["npm","","build"]', status: "error" }]
			})
		);
		await host.waitFor(hasTitle("status", "2 err\n1 aviso"));
		await host.waitFor(hasTitle("git", "main\n4 cambios"));
		await host.waitFor(hasTitle("debug", "En pausa"));
		const images = (): HostMessage[] => host.messages.filter((message) => message.event === "setImage" && message.context === "task");
		await waitUntil(() => images().length === 3);
		window.setState(createState({ unsavedCount: 1, diagnostics: { errors: 9, warnings: 0 }, taskRuns: [{ taskKey: '["npm","","build"]', status: "error" }] }));
		await host.waitFor(hasTitle("status", "9 err\n0 avisos"));
		expect(images()).toHaveLength(3);
		window.client.dispose();
		await waitUntil(() => host.messages.filter(hasTitle("status", "Sin\nVS Code")).length === 2);
	});

	it("envia la peticion de cada accion a la ventana enfocada", async () => {
		const window = await openWindow();
		host.send("willAppear", "connection");
		await host.waitFor(hasTitle("connection", "proyecto"));
		const cases: [string, Record<string, unknown>, object][] = [
			["command", { preset: "custom", command: "a.b", args: "[1]" }, { action: "executeCommand", command: "a.b", args: [1] }],
			["shortcut", { shortcut: "zenMode" }, { action: "executeCommand", command: "workbench.action.toggleZenMode" }],
			["task", { taskKey: "x" }, { action: "runTask", taskKey: "x" }],
			["debug", { operation: "stepInto" }, { action: "debug", operation: "stepInto" }],
			["terminal", { mode: "command", text: "npm test" }, { action: "runTerminalCommand", text: "npm test" }],
			["git", { operation: "push" }, { action: "git", operation: "push" }],
			["window", { mode: "folder", folderUri: "file:///x" }, { action: "openFolder", uri: "file:///x" }],
			["shortcut", { shortcut: "search" }, { action: "executeCommand", command: "workbench.action.quickOpenWithModes" }],
			["terminal", { mode: "new" }, { action: "openTerminal", isAdmin: false }],
			["terminal", { mode: "admin" }, { action: "openTerminal", isAdmin: true }],
			["terminal", { mode: "external" }, { action: "executeCommand", command: "workbench.action.terminal.openNativeConsole" }],
			["assistant", {}, { action: "openAssistant", assistant: "claude", place: "new" }],
			["assistant", { place: "panel" }, { action: "openAssistant", assistant: "claude", place: "panel" }],
			["assistant", { assistant: "chatgpt", place: "new" }, { action: "openAssistant", assistant: "chatgpt", place: "new" }],
			["web", { url: "localhost:3000", place: "editor" }, { action: "openUrl", url: "http://localhost:3000/", isInEditor: true }],
			["folder", {}, { action: "openFileManager", target: "project" }]
		];
		for (const [name, settings, expected] of cases) {
			host.send("willAppear", name, settings);
			host.send("keyDown", name, settings);
			await waitUntil(() => window.handleRequest.mock.calls.length > 0);
			expect(window.handleRequest.mock.calls[0]?.[0]).toEqual(expected);
			window.handleRequest.mockClear();
		}
	});

	it("respeta la ventana fijada y salta a la siguiente", async () => {
		const first = await openWindow(createState({ name: "uno", folderUri: "file:///uno" }));
		host.send("willAppear", "connection");
		await host.waitFor(hasTitle("connection", "uno"));
		const second = await openWindow(createState({ name: "dos", folderUri: "file:///dos", isFocused: false }));
		const pinned = { shortcut: "panel", window: "file:///dos" };
		host.send("willAppear", "shortcut", pinned);
		await host.waitFor(hasTitle("shortcut", "Panel"));
		host.send("keyDown", "shortcut", pinned);
		await waitUntil(() => second.handleRequest.mock.calls.length === 1);
		host.send("willAppear", "window", { mode: "next" });
		host.send("keyDown", "window", { mode: "next" });
		await waitUntil(() => second.handleRequest.mock.calls.length === 2);
		expect(second.handleRequest.mock.calls[1]?.[0]).toEqual({ action: "revealWindow" });
		expect(first.handleRequest).not.toHaveBeenCalled();
		second.client.dispose();
		await host.waitFor(hasTitle("shortcut", "Ventana\ncerrada"));
	});

	it("muestra la confirmacion pendiente y el error", async () => {
		const window = await openWindow();
		window.handleRequest.mockImplementation(async (_body, notify) => {
			notify();
			await new Promise((resolve) => setTimeout(resolve, 100));
			return { error: "denied" };
		});
		const settings = { mode: "command", text: "npm test" };
		host.send("willAppear", "terminal", settings);
		await host.waitFor(hasTitle("terminal", "npm test"));
		host.send("keyDown", "terminal", settings);
		await host.waitFor(hasTitle("terminal", "Confirma\nen VS Code"));
		await host.waitFor(hasTitle("terminal", "Denegado"));
		await host.waitFor(hasAlert("terminal"));
	});

	it("da al Property Inspector el codigo, las ventanas y las tareas", async () => {
		const window = await openWindow();
		window.handleRequest.mockImplementation(async () => ({ tasks: [{ taskKey: "k", label: "npm: k" }] }));
		host.send("willAppear", "connection");
		await host.waitFor(hasTitle("connection", "proyecto"));
		host.send("propertyInspectorDidAppear", "connection");
		host.send("sendToPlugin", "connection", {}, { type: "getPairingCode" });
		const reply = await host.waitFor((message) => message.payload?.type === "pairingCode");
		expect(reply.payload?.code).toBe(formatPairingCode(code));
		host.send("willAppear", "task", {});
		host.send("propertyInspectorDidAppear", "task");
		host.send("sendToPlugin", "task", {}, { event: "getTasks" });
		const tasks = await host.waitFor((message) => message.payload?.event === "getTasks");
		expect(tasks.payload?.items).toEqual([{ value: "k", label: "npm: k" }]);
		host.send("sendToPlugin", "task", {}, { event: "getWindows" });
		const windows = await host.waitFor((message) => message.payload?.event === "getWindows");
		expect(windows.payload?.items).toHaveLength(2);
	});

	it("al generar otro codigo desconecta las ventanas", async () => {
		await openWindow();
		host.send("willAppear", "connection");
		await host.waitFor(hasTitle("connection", "proyecto"));
		host.send("propertyInspectorDidAppear", "connection");
		host.send("sendToPlugin", "connection", {}, { type: "regeneratePairingCode" });
		await host.waitFor(hasTitle("connection", "Sin\nemparejar"));
	});

	it("el dial repite el comando por cada paso y dibuja su panel", async () => {
		const window = await openWindow();
		host.send("willAppear", "dial", { mode: "zoom" });
		await host.waitFor((message) => message.event === "setFeedback" && message.payload?.value === "proyecto");
		host.send("dialRotate", "dial", { mode: "zoom" }, { ticks: -3, pressed: false });
		await waitUntil(() => window.handleRequest.mock.calls.length === 1);
		expect(window.handleRequest.mock.calls[0]?.[0]).toEqual({ action: "executeCommand", command: "workbench.action.zoomOut", repeat: 3 });
	});
});
