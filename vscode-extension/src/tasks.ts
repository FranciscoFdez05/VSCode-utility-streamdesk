import * as vscode from "vscode";

import type { TaskItem, TaskStatus } from "../../src/bridge/protocol.js";

const maxTasks = 100;
const maxRuns = 50;

function getScopeName(task: vscode.Task): string {
	return typeof task.scope === "object" ? task.scope.name : task.scope === vscode.TaskScope.Global ? "global" : "";
}

// Identifica la tarea entre reinicios: origen, carpeta y nombre.
export function createTaskKey(task: vscode.Task): string {
	return JSON.stringify([task.source, getScopeName(task), task.name].map((part) => part.slice(0, 150)));
}

// Lo que se aprueba. Incluye el comando, para que un permiso no valga si la tarea cambia.
export function describeTaskExecution(task: vscode.Task): { definition: vscode.TaskDefinition; command: string } {
	const execution = task.execution;
	let command = "";
	if (execution instanceof vscode.ShellExecution) {
		const parts = [execution.command, ...(execution.args ?? [])].filter((part) => part !== undefined);
		command = execution.commandLine ?? parts.map((part) => (typeof part === "string" ? part : part.value)).join(" ");
	} else if (execution instanceof vscode.ProcessExecution) {
		command = [execution.process, ...execution.args].join(" ");
	}
	return { definition: task.definition, command };
}

export async function listTasks(): Promise<TaskItem[]> {
	const tasks = await vscode.tasks.fetchTasks();
	return tasks.slice(0, maxTasks).map((task) => {
		const scope = getScopeName(task);
		return { taskKey: createTaskKey(task), label: `${task.source}: ${task.name}${scope ? ` (${scope})` : ""}`.slice(0, 200) };
	});
}

export async function findTask(taskKey: string): Promise<vscode.Task | undefined> {
	return (await vscode.tasks.fetchTasks()).find((task) => createTaskKey(task) === taskKey);
}

export class TaskTracker implements vscode.Disposable {
	private readonly runs = new Map<string, TaskStatus>();
	private readonly disposable: vscode.Disposable;

	constructor(private readonly onChange: () => void) {
		this.disposable = vscode.Disposable.from(
			vscode.tasks.onDidStartTask(({ execution }) => this.setStatus(createTaskKey(execution.task), "running")),
			vscode.tasks.onDidEndTaskProcess(({ execution, exitCode }) =>
				// Sin codigo de salida, la tarea se ha detenido a mano.
				this.setStatus(createTaskKey(execution.task), exitCode === undefined ? undefined : exitCode === 0 ? "success" : "error")
			),
			vscode.tasks.onDidEndTask(({ execution }) => {
				// Las tareas sin proceso propio no dan codigo de salida: solo dejan de estar en curso.
				const taskKey = createTaskKey(execution.task);
				if (this.runs.get(taskKey) === "running") {
					this.setStatus(taskKey, undefined);
				}
			})
		);
	}

	isRunning(taskKey: string): boolean {
		return this.runs.get(taskKey) === "running";
	}

	list(): { taskKey: string; status: TaskStatus }[] {
		return [...this.runs].map(([taskKey, status]) => ({ taskKey, status })).slice(-maxRuns);
	}

	dispose(): void {
		this.disposable.dispose();
	}

	private setStatus(taskKey: string, status: TaskStatus | undefined): void {
		this.runs.delete(taskKey);
		if (status) {
			this.runs.set(taskKey, status);
		}
		this.onChange();
	}
}
