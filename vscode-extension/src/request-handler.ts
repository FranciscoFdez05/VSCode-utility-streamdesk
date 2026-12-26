import path from "node:path";
import * as vscode from "vscode";

import type { AssistantName, AssistantPlace, DebugOperation, ErrorCode, GitOperation, RequestBody, RequestResult } from "../../src/bridge/protocol.js";
import type { Approvals, ApprovalSubject } from "./approvals.js";
import { assistants, getAssistantArguments } from "./assistants.js";
import { decideCommand } from "./command-policy.js";
import type { Confirmations } from "./confirmation.js";
import { countChanges, type GitService } from "./git.js";
import { openAdminTerminal, openFolder } from "./system.js";
import { createTaskKey, describeTaskExecution, findTask, listTasks, type TaskTracker } from "./tasks.js";
import { getProjectFolder, getWindowUri } from "./window-state.js";

export const configurationSection = "vscodeUtilityStreamdesk";

const terminalName = "Stream Deck";
// Los selectores no terminan hasta que eliges algo: pasado este tiempo, el comando se da por lanzado.
const dispatchMs = 1500;
// Si una pagina tarda mas en abrirse, es que VS Code esta preguntando si te fias de ella.
const questionMs = 1000;

type Notify = () => void;

export class RequestHandler {
	constructor(
		private readonly approvals: Approvals,
		private readonly confirmations: Confirmations,
		private readonly git: GitService,
		private readonly tasks: TaskTracker,
		private readonly log: vscode.LogOutputChannel
	) {}

	async handle(body: RequestBody, notify: Notify): Promise<RequestResult> {
		let result: RequestResult;
		try {
			result = await this.run(body, notify);
		} catch {
			result = { error: "failed" };
		}
		// El registro no incluye argumentos, textos de terminal, nombres de tareas ni rutas.
		const detail = body.action === "executeCommand" ? ` ${body.command}` : "operation" in body ? ` ${body.operation}` : "";
		this.log.info(`${body.action}${detail}: ${result.error ?? "ok"}`);
		return result;
	}

	private async run(body: RequestBody, notify: Notify): Promise<RequestResult> {
		switch (body.action) {
			case "executeCommand":
				return { error: await this.executeCommand(body.command, body.args, body.repeat ?? 1, notify) };
			case "listTasks":
				return vscode.workspace.isTrusted ? { tasks: await listTasks() } : { error: "untrusted" };
			case "runTask":
				return { error: await this.runTask(body.taskKey, notify) };
			case "debug":
				return { error: await this.debug(body.operation, notify) };
			case "runTerminalCommand":
				return { error: await this.runTerminalCommand(body.text, notify) };
			case "git":
				return { error: await this.runGit(body.operation, notify) };
			case "openFolder":
				await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.parse(body.uri, true), { forceNewWindow: true });
				return {};
			case "revealWindow":
				return { error: await this.revealWindow() };
			case "openTerminal":
				return { error: await this.openTerminal(body.isAdmin, notify) };
			case "openFileManager":
				return { error: await this.openFileManager(body.target) };
			case "openAssistant":
				return { error: await this.openAssistant(body.assistant, body.place, notify) };
			case "openUrl":
				return { error: await this.openUrl(body.url, body.isInEditor, notify) };
		}
	}

	private getSetting<T>(name: string, fallback: T): T {
		return vscode.workspace.getConfiguration(configurationSection).get<T>(name, fallback);
	}

	private createSubject(kind: ApprovalSubject["kind"], content: unknown): ApprovalSubject {
		return { kind, workspace: getWindowUri()?.toString() ?? "", content };
	}

	private async executeCommand(command: string, args: unknown[] | undefined, repeat: number, notify: Notify): Promise<ErrorCode | undefined> {
		const subject = this.createSubject("command", [command, args ?? []]);
		const decision = decideCommand(command, args, {
			allowedCommands: this.getSetting<string[]>("allowedCommands", []),
			isTrusted: vscode.workspace.isTrusted,
			isApproved: this.approvals.has(subject)
		});
		if (decision === "refuse") {
			return "untrusted";
		}
		if (!(await vscode.commands.getCommands(false)).includes(command)) {
			return "notFound";
		}
		if (decision === "ask") {
			const detail = args?.length ? `${command}\n\nArgumentos:\n${JSON.stringify(args)}` : command;
			const error = await this.confirmations.ask("El Stream Deck quiere ejecutar un comando que no está en tu lista permitida.", detail, notify, subject);
			if (error) {
				return error;
			}
		}
		for (let count = 0; count < repeat; count++) {
			await this.dispatch(command, args ?? []);
		}
		return undefined;
	}

	private async dispatch(command: string, args: unknown[]): Promise<void> {
		const execution = Promise.resolve(vscode.commands.executeCommand(command, ...args));
		let timer: NodeJS.Timeout | undefined;
		const dispatched = new Promise<void>((resolve) => {
			timer = setTimeout(resolve, dispatchMs);
		});
		// Si falla despues de darlo por lanzado, queda en el registro.
		execution.catch(() => this.log.warn(`${command}: ha terminado con error`));
		try {
			await Promise.race([execution, dispatched]);
		} finally {
			clearTimeout(timer);
		}
	}

	private async runTask(taskKey: string, notify: Notify): Promise<ErrorCode | undefined> {
		if (!vscode.workspace.isTrusted) {
			return "untrusted";
		}
		const task = await findTask(taskKey);
		if (!task) {
			return "notFound";
		}
		if (this.tasks.isRunning(createTaskKey(task))) {
			return "alreadyRunning";
		}
		const { definition, command } = describeTaskExecution(task);
		const detail = `${task.source}: ${task.name}${command ? `\n\n${command}` : ""}`;
		const error = await this.confirmations.ask("El Stream Deck quiere ejecutar una tarea.", detail, notify, this.createSubject("task", [taskKey, definition, command]));
		if (!error) {
			await vscode.tasks.executeTask(task);
		}
		return error;
	}

	private async debug(operation: DebugOperation, notify: Notify): Promise<ErrorCode | undefined> {
		if (!vscode.workspace.isTrusted) {
			return "untrusted";
		}
		if (operation !== "start" && !vscode.debug.activeDebugSession) {
			return "noSession";
		}
		return this.executeCommand(`workbench.action.debug.${operation}`, undefined, 1, notify);
	}

	private async runTerminalCommand(text: string, notify: Notify): Promise<ErrorCode | undefined> {
		if (!vscode.workspace.isTrusted) {
			return "untrusted";
		}
		const error = await this.confirmations.ask("El Stream Deck quiere ejecutar esto en un terminal.", text, notify, this.createSubject("terminal", text));
		if (error) {
			return error;
		}
		const existing = vscode.window.terminals.find((terminal) => terminal.name === terminalName && terminal.exitStatus === undefined);
		const terminal = existing ?? vscode.window.createTerminal({ name: terminalName, cwd: getProjectFolder() });
		terminal.show(true);
		terminal.sendText(text, true);
		return undefined;
	}

	// Siempre en la carpeta del proyecto. Sin carpeta abierta, en la del usuario.
	private async openTerminal(isAdmin: boolean, notify: Notify): Promise<ErrorCode | undefined> {
		const folder = getProjectFolder();
		if (!isAdmin) {
			vscode.window.createTerminal({ cwd: folder }).show();
			return undefined;
		}
		if (!vscode.workspace.isTrusted) {
			return "untrusted";
		}
		if (process.platform !== "win32") {
			// Fuera de Windows no hay una forma comun de abrir un terminal elevado: sudo pide la clave en el integrado.
			vscode.window.createTerminal({ name: "sudo", cwd: folder, shellPath: "sudo", shellArgs: ["-s"] }).show();
			return undefined;
		}
		notify();
		return (await openAdminTerminal(folder?.scheme === "file" ? folder.fsPath : undefined)) ? undefined : "denied";
	}

	private async openFileManager(target: "project" | "file"): Promise<ErrorCode | undefined> {
		const uri = target === "file" ? vscode.window.activeTextEditor?.document.uri : getProjectFolder();
		if (uri?.scheme !== "file") {
			return "noFolder";
		}
		await openFolder(target === "file" ? path.dirname(uri.fsPath) : uri.fsPath, this.getSetting("fileManager", "").trim());
		return undefined;
	}

	private async openAssistant(assistant: AssistantName, place: AssistantPlace, notify: Notify): Promise<ErrorCode | undefined> {
		const target = assistants[assistant][place];
		if (place === "web") {
			return this.openInBrowser(target, notify);
		}
		try {
			await this.dispatch(target, getAssistantArguments(assistant, place));
			return undefined;
		} catch (error) {
			// Es lo que responde VS Code cuando ninguna extension ofrece el comando.
			if (error instanceof Error && error.message.includes("not found")) {
				return "notInstalled";
			}
			throw error;
		}
	}

	private async openUrl(url: string, isInEditor: boolean, notify: Notify): Promise<ErrorCode | undefined> {
		if (!isInEditor) {
			return this.openInBrowser(url, notify);
		}
		const error = await this.confirmations.ask("El Stream Deck quiere abrir una página dentro de VS Code.", url, notify, this.createSubject("url", url));
		if (!error) {
			await this.dispatch("simpleBrowser.show", [url]);
		}
		return error;
	}

	// VS Code ya pregunta por las paginas que no estan entre sus dominios de confianza.
	private async openInBrowser(url: string, notify: Notify): Promise<ErrorCode | undefined> {
		const timer = setTimeout(notify, questionMs);
		try {
			return (await vscode.env.openExternal(vscode.Uri.parse(url, true))) ? undefined : "denied";
		} finally {
			clearTimeout(timer);
		}
	}

	private async runGit(operation: GitOperation, notify: Notify): Promise<ErrorCode | undefined> {
		if (!vscode.workspace.isTrusted) {
			return "untrusted";
		}
		const repository = this.git.getCurrentRepository();
		if (!repository) {
			return "noRepository";
		}
		const needsConfirmation = this.getSetting<string[]>("confirmGitOperations", ["commit", "push"]).includes(operation);
		const place = `${repository.rootUri.path.split("/").at(-1)}, rama ${repository.state.HEAD?.name ?? "sin nombre"}`;
		if (operation !== "commit") {
			const error = needsConfirmation ? await this.confirmations.ask(`El Stream Deck quiere hacer ${operation}.`, place, notify) : undefined;
			if (!error) {
				await this.dispatch(`git.${operation}`, []);
			}
			return error;
		}

		const changes = countChanges(repository);
		if (changes === 0) {
			return "nothingToCommit";
		}
		if (!repository.inputBox.value.trim()) {
			notify();
		}
		const message = repository.inputBox.value.trim() || (await vscode.window.showInputBox({ title: "Stream Deck: mensaje del commit", prompt: place, ignoreFocusOut: true }))?.trim();
		if (!message) {
			return "denied";
		}
		const stagedCount = repository.state.indexChanges.length;
		const scope = stagedCount > 0 ? `Archivos preparados: ${stagedCount}` : `No hay archivos preparados: se incluirán los ${changes} cambios.`;
		const error = needsConfirmation ? await this.confirmations.ask("El Stream Deck quiere hacer commit.", `${place}\n\n${message}\n\n${scope}`, notify) : undefined;
		if (error) {
			return error;
		}
		await repository.commit(message, { all: stagedCount === 0 });
		repository.inputBox.value = "";
		return undefined;
	}

	// VS Code enfoca la ventana que ya tiene abierta la carpeta en vez de abrir otra.
	private async revealWindow(): Promise<ErrorCode | undefined> {
		const uri = getWindowUri();
		if (!uri) {
			return "notFound";
		}
		await vscode.commands.executeCommand("vscode.openFolder", uri, { forceNewWindow: true });
		return undefined;
	}
}
