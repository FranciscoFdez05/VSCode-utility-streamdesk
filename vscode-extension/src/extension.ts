import * as vscode from "vscode";

import { BridgeClient, type BridgeStatus } from "../../src/bridge/bridge-client.js";
import { normalizePairingCode } from "../../src/bridge/pairing.js";
import { defaultBasePort } from "../../src/bridge/protocol.js";
import { Approvals } from "./approvals.js";
import { type ConfirmationAnswer, Confirmations, showConfirmation } from "./confirmation.js";
import { GitService } from "./git.js";
import { configurationSection, RequestHandler } from "./request-handler.js";
import { TaskTracker } from "./tasks.js";
import { createWindowState, watchWindowState } from "./window-state.js";

const pairingCodeKey = "pairingCode";
const approvalsKey = "approvals";
const stateDelayMs = 100;

const statusTexts: Record<BridgeStatus, { icon: string; tooltip: string }> = {
	connected: { icon: "$(check)", tooltip: "Conectado al plugin de Stream Deck" },
	searching: { icon: "$(circle-slash)", tooltip: "No encuentro el plugin de Stream Deck. ¿Está abierto el programa?" },
	unpaired: { icon: "$(key)", tooltip: "Sin emparejar. Pulsa para escribir el código" },
	rejected: { icon: "$(warning)", tooltip: "El código no coincide con el del plugin. Pulsa para escribirlo otra vez" }
};

// Solo existe durante los tests, para responder sin ventanas a las confirmaciones.
export type TestApi = {
	setPairingCode: (code: string) => Promise<void>;
	setConfirmationAnswer: (answer: ConfirmationAnswer) => void;
	getPrompts: () => string[];
};

export async function activate(context: vscode.ExtensionContext): Promise<TestApi | undefined> {
	const isTest = context.extensionMode === vscode.ExtensionMode.Test;
	const log = vscode.window.createOutputChannel("Stream Deck", { log: true });
	const approvals = new Approvals({
		get: () => context.globalState.get<string[]>(approvalsKey, []),
		set: async (fingerprints) => context.globalState.update(approvalsKey, fingerprints)
	});
	const testPrompts: string[] = [];
	let testAnswer: ConfirmationAnswer;
	const confirmations = new Confirmations(
		approvals,
		isTest
			? async (_message, detail) => {
					testPrompts.push(detail);
					return testAnswer;
				}
			: showConfirmation
	);

	let stateTimer: NodeJS.Timeout | undefined;
	const scheduleState = (): void => {
		stateTimer ??= setTimeout(() => {
			stateTimer = undefined;
			client.sendState();
		}, stateDelayMs);
	};
	const git = new GitService(scheduleState);
	const tasks = new TaskTracker(scheduleState);
	const handler = new RequestHandler(approvals, confirmations, git, tasks, log);

	const statusItem = vscode.window.createStatusBarItem("vscodeUtilityStreamdesk.status", vscode.StatusBarAlignment.Right);
	statusItem.name = "Stream Deck";
	statusItem.show();

	let hasOfferedPairing = false;
	const offerPairing = async (): Promise<void> => {
		if (hasOfferedPairing || isTest || !vscode.window.state.focused) {
			return;
		}
		hasOfferedPairing = true;
		const answer = await vscode.window.showInformationMessage("Hay un plugin de Stream Deck abierto. ¿Quieres emparejarlo con VS Code?", "Emparejar");
		if (answer) {
			await vscode.commands.executeCommand("vscodeUtilityStreamdesk.pair");
		}
	};

	const getPairingCode = async (): Promise<string | undefined> => context.secrets.get(pairingCodeKey);
	const client = new BridgeClient({
		getBasePort: () => vscode.workspace.getConfiguration(configurationSection).get("basePort", defaultBasePort),
		getPairingCode,
		getState: () => createWindowState(git, tasks),
		handleRequest: async (body, notify) => handler.handle(body, notify),
		onStatus: (status) => {
			const { icon, tooltip } = statusTexts[status];
			statusItem.text = `${icon} Stream Deck`;
			statusItem.tooltip = tooltip;
			statusItem.command = `vscodeUtilityStreamdesk.${status === "unpaired" || status === "rejected" ? "pair" : "showLog"}`;
		},
		// El plugin responde pero aqui no hay codigo.
		onUnpairedServer: () => void offerPairing()
	});

	context.subscriptions.push(
		log,
		statusItem,
		git,
		tasks,
		client,
		watchWindowState(scheduleState),
		{ dispose: () => clearTimeout(stateTimer) },
		vscode.window.onDidChangeWindowState((state) => {
			if (state.focused) {
				client.retryNow();
			}
		}),
		// El codigo es comun a todas las ventanas: al emparejar una, se conectan las demas.
		context.secrets.onDidChange((event) => {
			if (event.key === pairingCodeKey) {
				client.reconnect();
			}
		}),
		vscode.workspace.onDidChangeConfiguration((event) => {
			if (event.affectsConfiguration(`${configurationSection}.basePort`)) {
				client.reconnect();
			}
		}),
		vscode.commands.registerCommand("vscodeUtilityStreamdesk.pair", async () => {
			const input = await vscode.window.showInputBox({
				title: "Stream Deck: emparejar",
				prompt: "Pega el código que muestra la acción Conexión en el programa del Stream Deck.",
				password: true,
				ignoreFocusOut: true,
				validateInput: (value) => (normalizePairingCode(value) ? undefined : "El código tiene 26 letras y números.")
			});
			const code = input && normalizePairingCode(input);
			if (code) {
				await context.secrets.store(pairingCodeKey, code);
			}
		}),
		vscode.commands.registerCommand("vscodeUtilityStreamdesk.unpair", async () => {
			await context.secrets.delete(pairingCodeKey);
			void vscode.window.showInformationMessage("Desemparejado. Para que el código anterior deje de valer, genera otro en la acción Conexión.");
		}),
		vscode.commands.registerCommand("vscodeUtilityStreamdesk.forgetApprovals", async () => {
			await approvals.clear();
			void vscode.window.showInformationMessage("He olvidado los permisos. La lista de comandos permitidos no cambia: está en los ajustes.");
		}),
		vscode.commands.registerCommand("vscodeUtilityStreamdesk.showLog", () => log.show())
	);

	client.reconnect();
	void git.start().catch(() => log.warn("No se ha podido leer la extension Git"));

	return isTest
		? {
				setPairingCode: async (code) => context.secrets.store(pairingCodeKey, code),
				setConfirmationAnswer: (answer) => {
					testAnswer = answer;
				},
				getPrompts: () => testPrompts
			}
		: undefined;
}
