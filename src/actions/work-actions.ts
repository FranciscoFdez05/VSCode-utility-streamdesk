import { action } from "@elgato/streamdeck";

import { type DebugOperation, debugOperations, type GitOperation, gitOperations, type RequestBody, type WindowState } from "../bridge/protocol.js";
import type { IconName, Tone } from "../ui/icon-shapes.js";
import { type KeyView, twoLines, wrapText } from "../ui/key-view.js";
import { BridgeAction, type SelectItem, type TargetSettings } from "./bridge-action.js";

type TaskSettings = TargetSettings & { taskKey?: string };

// La clave de una tarea es una lista JSON: origen, carpeta y nombre.
export function getTaskName(taskKey: string): string {
	try {
		const parts: unknown = JSON.parse(taskKey);
		return Array.isArray(parts) && typeof parts[2] === "string" ? parts[2] : taskKey;
	} catch {
		return taskKey;
	}
}

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.task" })
export class TaskAction extends BridgeAction<TaskSettings> {
	protected override getIcon(): IconName {
		return "task";
	}

	protected override getView(settings: TaskSettings, state: WindowState): KeyView {
		if (!settings.taskKey) {
			return { icon: "task", tone: "idle", text: "Elige\ntarea" };
		}
		const text = wrapText(getTaskName(settings.taskKey));
		switch (state.taskRuns.find((run) => run.taskKey === settings.taskKey)?.status) {
			case "running":
				return { icon: "taskRunning", tone: "active", text };
			case "success":
				return { icon: "taskSuccess", tone: "success", text };
			case "error":
				return { icon: "taskError", tone: "error", text };
			default:
				return { icon: "task", tone: "normal", text };
		}
	}

	protected override getRequest(settings: TaskSettings): RequestBody | undefined {
		return settings.taskKey ? { action: "runTask", taskKey: settings.taskKey } : undefined;
	}

	protected override async getItems(event: string, settings: TaskSettings): Promise<SelectItem[] | undefined> {
		if (event !== "getTasks") {
			return undefined;
		}
		const window = this.getTargetWindow(settings);
		const result = window ? await this.hub.request(window.id, { action: "listTasks" }) : undefined;
		const items = (result?.tasks ?? []).map((task) => ({ value: task.taskKey, label: task.label }));
		if (settings.taskKey && !items.some((item) => item.value === settings.taskKey)) {
			items.push({ value: settings.taskKey, label: `${getTaskName(settings.taskKey)} (no está en esta ventana)` });
		}
		return items;
	}
}

const debugViews: Record<DebugOperation, { icon: IconName; text: string }> = {
	start: { icon: "debugStart", text: "Depurar" },
	stop: { icon: "debugStop", text: "Parar" },
	restart: { icon: "debugRestart", text: "Reiniciar" },
	continue: { icon: "debugContinue", text: "Continuar" },
	stepOver: { icon: "debugStepOver", text: "Paso\npor encima" },
	stepInto: { icon: "debugStepInto", text: "Paso\nadentro" },
	stepOut: { icon: "debugStepOut", text: "Paso\nafuera" }
};

type DebugSettings = TargetSettings & { operation?: string };

function getDebugOperation(settings: DebugSettings): DebugOperation {
	return debugOperations.find((operation) => operation === settings.operation) ?? "start";
}

function getDebugTone(operation: DebugOperation, debug: WindowState["debug"]): Tone {
	if (operation === "start") {
		return debug.isActive ? "active" : "success";
	}
	if (!debug.isActive) {
		return "idle";
	}
	if (operation === "stop") {
		return "error";
	}
	// Continuar y los pasos solo sirven con el programa detenido en un punto.
	return operation === "restart" || debug.isPaused ? "active" : "idle";
}

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.debug" })
export class DebugAction extends BridgeAction<DebugSettings> {
	protected override getIcon(settings: DebugSettings): IconName {
		return debugViews[getDebugOperation(settings)].icon;
	}

	protected override getView(settings: DebugSettings, state: WindowState): KeyView {
		const operation = getDebugOperation(settings);
		const { icon, text } = debugViews[operation];
		const isStarted = operation === "start" && state.debug.isActive;
		return { icon, tone: getDebugTone(operation, state.debug), text: isStarted ? (state.debug.isPaused ? "En pausa" : "Depurando") : text };
	}

	protected override getRequest(settings: DebugSettings): RequestBody {
		return { action: "debug", operation: getDebugOperation(settings) };
	}
}

type TerminalSettings = TargetSettings & { mode?: string; text?: string; label?: string };

function getTerminalView(settings: TerminalSettings): { icon: IconName; text: string } {
	switch (settings.mode) {
		case "new":
			return { icon: "terminal", text: "Terminal\nnuevo" };
		case "external":
			return { icon: "terminalExternal", text: "Terminal\nexterno" };
		case "admin":
			return { icon: "terminalAdmin", text: "Terminal\nadmin" };
		case "split":
			return { icon: "terminal", text: "Dividir\nterminal" };
		case "clear":
			return { icon: "terminal", text: "Limpiar\nterminal" };
		default:
			return { icon: "terminal", text: "Terminal" };
	}
}

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.terminal" })
export class TerminalAction extends BridgeAction<TerminalSettings> {
	protected override getIcon(settings: TerminalSettings): IconName {
		return getTerminalView(settings).icon;
	}

	protected override getWaitingText(settings: TerminalSettings): string {
		return settings.mode === "admin" ? "Confirma\nel permiso" : super.getWaitingText(settings);
	}

	protected override getView(settings: TerminalSettings): KeyView {
		if (settings.mode === "command") {
			const text = settings.label?.trim() || settings.text?.trim();
			return { icon: "terminal", tone: text ? "normal" : "idle", text: wrapText(text || "Escribe comando") };
		}
		return { ...getTerminalView(settings), tone: "normal" };
	}

	protected override getRequest(settings: TerminalSettings): RequestBody | undefined {
		switch (settings.mode) {
			case "command": {
				const text = settings.text?.trim();
				return text ? { action: "runTerminalCommand", text } : undefined;
			}
			case "new":
				return { action: "openTerminal", isAdmin: false };
			case "admin":
				return { action: "openTerminal", isAdmin: true };
			case "external":
				return { action: "executeCommand", command: "workbench.action.terminal.openNativeConsole" };
			case "split":
				return { action: "executeCommand", command: "workbench.action.terminal.split" };
			case "clear":
				return { action: "executeCommand", command: "workbench.action.terminal.clear" };
			default:
				return { action: "executeCommand", command: "workbench.action.terminal.toggleTerminal" };
		}
	}
}

type GitSettings = TargetSettings & { operation?: string };

const gitViews: Record<GitOperation, { icon: IconName; text: string }> = {
	commit: { icon: "gitCommit", text: "Commit" },
	push: { icon: "gitPush", text: "Push" },
	pull: { icon: "gitPull", text: "Pull" },
	sync: { icon: "gitSync", text: "Sincro" }
};

function getGitOperation(settings: GitSettings): GitOperation | undefined {
	return gitOperations.find((operation) => operation === settings.operation);
}

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.git" })
export class GitAction extends BridgeAction<GitSettings> {
	protected override getIcon(settings: GitSettings): IconName {
		const operation = getGitOperation(settings);
		return operation ? gitViews[operation].icon : "gitView";
	}

	protected override getView(settings: GitSettings, state: WindowState): KeyView {
		const operation = getGitOperation(settings);
		const icon = this.getIcon(settings);
		const git = state.git;
		if (!git) {
			return { icon, tone: "idle", text: "Sin\nrepo Git" };
		}
		if (!operation) {
			return { icon, tone: git.changes > 0 ? "warning" : "success", text: twoLines(git.branch, git.changes === 1 ? "1 cambio" : `${git.changes} cambios`) };
		}
		const pending = { commit: git.changes, push: git.ahead, pull: git.behind, sync: git.ahead + git.behind }[operation];
		return { icon, tone: pending > 0 ? "warning" : "normal", text: `${gitViews[operation].text} ${pending}\n${twoLines(git.branch, "").trim()}` };
	}

	protected override getRequest(settings: GitSettings): RequestBody {
		const operation = getGitOperation(settings);
		return operation ? { action: "git", operation } : { action: "executeCommand", command: "workbench.view.scm" };
	}
}

type StatusSettings = TargetSettings & { kind?: string };

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.status" })
export class StatusAction extends BridgeAction<StatusSettings> {
	protected override getIcon(settings: StatusSettings): IconName {
		return settings.kind === "unsaved" || settings.kind === "editor" ? settings.kind : "problems";
	}

	protected override getView(settings: StatusSettings, state: WindowState): KeyView {
		switch (settings.kind) {
			case "unsaved":
				return { icon: "unsaved", tone: state.unsavedCount > 0 ? "warning" : "success", text: state.unsavedCount > 0 ? `${state.unsavedCount} sin\nguardar` : "Todo\nguardado" };
			case "editor":
				return state.editor
					? { icon: "editor", tone: "normal", text: twoLines(state.editor.fileName, state.editor.languageId) }
					: { icon: "editor", tone: "idle", text: "Sin\narchivo" };
			default: {
				const { errors, warnings } = state.diagnostics;
				return { icon: "problems", tone: errors > 0 ? "error" : warnings > 0 ? "warning" : "success", text: `${errors} err\n${warnings} ${warnings === 1 ? "aviso" : "avisos"}` };
			}
		}
	}

	protected override getRequest(settings: StatusSettings): RequestBody {
		const commands: Record<string, string> = { unsaved: "workbench.action.files.saveAll", editor: "workbench.action.quickOpen" };
		return { action: "executeCommand", command: commands[settings.kind ?? ""] ?? "workbench.actions.view.problems" };
	}
}
