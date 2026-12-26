// Se ejecuta dentro de un VS Code aislado. Aloja el servidor real del plugin y pulsa "teclas" contra la extension.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import * as vscode from "vscode";

import { BridgeServer } from "../../src/bridge/bridge-server.js";
import { createPairingCode } from "../../src/bridge/pairing.js";
import type { RequestBody, RequestResult, WindowState } from "../../src/bridge/protocol.js";
import type { TestApi } from "../src/extension.js";

const extensionId = "franciscofdez05.vscode-utility-streamdesk";

async function waitFor<T>(read: () => T | undefined | false, description: string, timeoutMs = 15_000): Promise<T> {
	const deadline = Date.now() + timeoutMs;
	for (;;) {
		const value = read();
		if (value) {
			return value;
		}
		assert.ok(Date.now() < deadline, `No se ha cumplido a tiempo: ${description}`);
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
}

export async function run(): Promise<void> {
	const windows = new Map<string, WindowState>();
	const code = createPairingCode();
	const server = new BridgeServer({
		getPairingCode: () => code,
		onState: (id, state) => windows.set(id, state),
		onDisconnect: (id) => windows.delete(id),
		onRejected: () => undefined
	});
	const getState = (): WindowState | undefined => [...windows.values()][0];
	const request = async (body: RequestBody): Promise<RequestResult> => server.request([...windows.keys()][0] ?? "", body);
	const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? "";
	const configuration = vscode.workspace.getConfiguration("vscodeUtilityStreamdesk");

	const extension = vscode.extensions.getExtension<TestApi>(extensionId);
	assert.ok(extension);
	const api = await extension.activate();
	const isTrusted = vscode.workspace.isTrusted;
	console.log(`SUITE ${isTrusted ? "confiable" : "no confiable"}, VS Code ${vscode.version}`);
	// Si el lanzador no consigue la confianza que pide, la suite no estaria probando nada.
	assert.equal(String(isTrusted), process.env.EXPECTED_TRUST);

	const tests: Record<string, () => Promise<void>> = {
		"se conecta al emparejar, con un proxy configurado": async () => {
			assert.ok(await server.start(configuration.get("basePort", 0)));
			await api.setPairingCode(code);
			const state = await waitFor(getState, "conexion");
			assert.equal(state.isTrusted, isTrusted);
			assert.equal(state.folderUri, vscode.workspace.workspaceFolders?.[0]?.uri.toString());
		},
		"existen todos los comandos permitidos por defecto": async () => {
			const existing = new Set(await vscode.commands.getCommands(false));
			// Los de Git aparecen cuando se activa su extension, que no lo hace sin confianza.
			const allowed = configuration.get<string[]>("allowedCommands", []).filter((command) => isTrusted || !command.startsWith("git."));
			assert.deepEqual(allowed.filter((command) => !existing.has(command)), []);
		},
		"ejecuta un comando permitido sin preguntar": async () => {
			assert.equal((await request({ action: "executeCommand", command: "workbench.action.togglePanel" })).error, undefined);
			assert.equal(api.getPrompts().length, 0);
		}
	};

	const trustedTests: Record<string, () => Promise<void>> = {
		"pide permiso fuera de la lista y respeta la respuesta": async () => {
			let runs = 0;
			const registration = vscode.commands.registerCommand("prueba.contar", () => runs++);
			const body: RequestBody = { action: "executeCommand", command: "prueba.contar" };
			api.setConfirmationAnswer(undefined);
			assert.equal((await request(body)).error, "denied");
			assert.equal(runs, 0);
			api.setConfirmationAnswer("once");
			assert.equal((await request(body)).error, undefined);
			api.setConfirmationAnswer(undefined);
			assert.equal((await request(body)).error, "denied");
			api.setConfirmationAnswer("always");
			await request(body);
			api.setConfirmationAnswer(undefined);
			assert.equal((await request(body)).error, undefined);
			assert.equal((await request({ ...body, args: [1] })).error, "denied");
			assert.equal(runs, 3);
			assert.equal((await request({ action: "executeCommand", command: "no.existe" })).error, "notFound");
			registration.dispose();
		},
		"cuenta archivos sin guardar y diagnosticos, y dice el archivo activo": async () => {
			const document = await vscode.workspace.openTextDocument(path.join(folder, "hola.js"));
			const editor = await vscode.window.showTextDocument(document);
			await waitFor(() => getState()?.editor?.fileName === "hola.js", "archivo activo");
			await editor.edit((edit) => edit.insert(new vscode.Position(0, 0), "// cambio\n"));
			await waitFor(() => getState()?.unsavedCount === 1, "archivo sin guardar");
			assert.equal((await request({ action: "executeCommand", command: "workbench.action.files.saveAll" })).error, undefined);
			await waitFor(() => getState()?.unsavedCount === 0, "archivo guardado");
			const collection = vscode.languages.createDiagnosticCollection("prueba");
			collection.set(document.uri, [
				new vscode.Diagnostic(new vscode.Range(0, 0, 0, 1), "e", vscode.DiagnosticSeverity.Error),
				new vscode.Diagnostic(new vscode.Range(0, 0, 0, 1), "a", vscode.DiagnosticSeverity.Warning)
			]);
			await waitFor(() => (getState()?.diagnostics.errors ?? 0) >= 1 && (getState()?.diagnostics.warnings ?? 0) >= 1, "diagnosticos");
			collection.dispose();
		},
		"lista y ejecuta tareas, con su resultado": async () => {
			api.setConfirmationAnswer("once");
			const { tasks = [] } = await request({ action: "listTasks" });
			for (const [name, status] of [
				["correcta", "success"],
				["fallida", "error"]
			] as const) {
				const task = tasks.find((item) => item.label.includes(name));
				assert.ok(task, `falta la tarea ${name}: ${JSON.stringify(tasks)}`);
				assert.equal((await request({ action: "runTask", taskKey: task.taskKey })).error, undefined);
				await waitFor(() => getState()?.taskRuns.some((run) => run.taskKey === task.taskKey && run.status === status), `resultado de ${name}`);
			}
			assert.ok(api.getPrompts().at(-1)?.includes("process.exit(3)"), "la confirmacion muestra el comando");
		},
		"escribe en el terminal solo con permiso": async () => {
			const body: RequestBody = { action: "runTerminalCommand", text: "echo prueba" };
			const before = vscode.window.terminals.length;
			api.setConfirmationAnswer(undefined);
			assert.equal((await request(body)).error, "denied");
			assert.equal(vscode.window.terminals.length, before);
			api.setConfirmationAnswer("once");
			assert.equal((await request(body)).error, undefined);
			assert.ok(vscode.window.terminals.some((terminal) => terminal.name === "Stream Deck"));
		},
		"abre el terminal nuevo en la carpeta del proyecto": async () => {
			const before = new Set(vscode.window.terminals);
			assert.equal((await request({ action: "openTerminal", isAdmin: false })).error, undefined);
			const terminal = await waitFor(() => vscode.window.terminals.find((item) => !before.has(item)), "terminal nuevo");
			const { cwd } = terminal.creationOptions as vscode.TerminalOptions;
			assert.equal(cwd instanceof vscode.Uri ? cwd.fsPath : cwd, folder);
			terminal.dispose();
		},
		"abre una pagina en una pestana solo con permiso": async () => {
			const body: RequestBody = { action: "openUrl", url: "http://127.0.0.1:9/", isInEditor: true };
			const countTabs = (): number => vscode.window.tabGroups.all.flatMap((group) => group.tabs).length;
			const before = countTabs();
			api.setConfirmationAnswer(undefined);
			assert.equal((await request(body)).error, "denied");
			assert.equal(countTabs(), before);
			api.setConfirmationAnswer("once");
			assert.equal((await request(body)).error, undefined);
			await waitFor(() => countTabs() > before, "pestana con la pagina");
		},
		"avisa si falta la extension de un asistente": async () => {
			assert.equal((await request({ action: "openAssistant", assistant: "claude", place: "panel" })).error, "notInstalled");
		},
		"abre el chat de Claude en la columna activa si no hay otro": async () => {
			const calls: unknown[][] = [];
			const registration = vscode.commands.registerCommand("claude-vscode.editor.open", (...args: unknown[]) => calls.push(args));
			const body: RequestBody = { action: "openAssistant", assistant: "claude", place: "new" };
			assert.equal((await request(body)).error, undefined);
			const panel = vscode.window.createWebviewPanel("claudeVSCodePanel", "Chat", vscode.ViewColumn.Active);
			await waitFor(() => vscode.window.tabGroups.all.some((group) => group.tabs.some((tab) => tab.label === "Chat")), "pestana del chat");
			assert.equal((await request(body)).error, undefined);
			panel.dispose();
			registration.dispose();
			assert.deepEqual(calls.map((args) => args[2]), [vscode.ViewColumn.Active, undefined]);
		},
		"muestra Git y hace commit con confirmacion": async () => {
			const git = await waitFor(() => getState()?.git, "repositorio");
			assert.equal(git.branch, "principal");
			const initial = git.changes;
			writeFileSync(path.join(folder, "nuevo.txt"), "x");
			await vscode.commands.executeCommand("git.refresh");
			await waitFor(() => (getState()?.git?.changes ?? 0) > initial, "cambio nuevo");
			const gitApi = vscode.extensions.getExtension("vscode.git")?.exports.getAPI(1);
			gitApi.repositories[0].inputBox.value = "Mensaje de prueba";
			api.setConfirmationAnswer(undefined);
			assert.equal((await request({ action: "git", operation: "commit" })).error, "denied");
			api.setConfirmationAnswer("once");
			assert.equal((await request({ action: "git", operation: "commit" })).error, undefined);
			assert.match(execFileSync("git", ["log", "-1", "--format=%s"], { cwd: folder, encoding: "utf8" }), /Mensaje de prueba/);
			await waitFor(() => getState()?.git?.changes === 0, "sin cambios");
			assert.equal((await request({ action: "git", operation: "commit" })).error, "nothingToCommit");
		},
		"depura: refleja la sesion y la pausa": async () => {
			assert.equal((await request({ action: "debug", operation: "stepOver" })).error, "noSession");
			const uri = vscode.Uri.file(path.join(folder, "hola.js"));
			vscode.debug.addBreakpoints([new vscode.SourceBreakpoint(new vscode.Location(uri, new vscode.Position(2, 0)))]);
			assert.ok(await vscode.debug.startDebugging(vscode.workspace.workspaceFolders?.[0], { type: "node", request: "launch", name: "prueba", program: uri.fsPath }));
			await waitFor(() => getState()?.debug.isPaused, "pausa en el punto", 25_000);
			assert.equal((await request({ action: "debug", operation: "stop" })).error, undefined);
			await waitFor(() => getState()?.debug.isActive === false, "fin de la sesion");
		},
		"enfocar la propia ventana no abre otra": async () => {
			assert.equal((await request({ action: "revealWindow" })).error, undefined);
			await new Promise((resolve) => setTimeout(resolve, 1500));
			assert.equal(windows.size, 1);
		},
		"un codigo nuevo deja fuera a la extension": async () => {
			await api.setPairingCode(createPairingCode());
			await waitFor(() => windows.size === 0, "desconexion");
			await new Promise((resolve) => setTimeout(resolve, 1000));
			assert.equal(windows.size, 0);
		}
	};

	const untrustedTests: Record<string, () => Promise<void>> = {
		"en una carpeta no confiable no ejecuta nada delicado": async () => {
			api.setConfirmationAnswer("always");
			const bodies: RequestBody[] = [
				{ action: "runTerminalCommand", text: "echo x" },
				{ action: "openTerminal", isAdmin: true },
				{ action: "runTask", taskKey: "x" },
				{ action: "listTasks" },
				{ action: "debug", operation: "start" },
				{ action: "git", operation: "commit" },
				{ action: "executeCommand", command: "workbench.action.reloadWindow" },
				{ action: "executeCommand", command: "workbench.action.terminal.new", args: [{}] }
			];
			for (const body of bodies) {
				assert.equal((await request(body)).error, "untrusted", JSON.stringify(body));
			}
			assert.equal(api.getPrompts().length, 0);
		}
	};

	let failures = 0;
	for (const [name, test] of Object.entries({ ...tests, ...(isTrusted ? trustedTests : untrustedTests) })) {
		try {
			await test();
			console.log(`  ok    ${name}`);
		} catch (error) {
			failures++;
			console.log(`  FALLO ${name}\n${error instanceof Error ? error.stack : String(error)}`);
		}
	}
	await server.stop();
	assert.equal(failures, 0, `${failures} pruebas fallidas (confiable: ${isTrusted})`);
}
