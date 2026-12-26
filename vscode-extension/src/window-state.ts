import * as vscode from "vscode";

import type { WindowState } from "../../src/bridge/protocol.js";
import { countChanges, type GitService } from "./git.js";
import type { TaskTracker } from "./tasks.js";

const maxTextLength = 200;

// Carpeta o archivo .code-workspace que identifica la ventana y permite volver a enfocarla.
export function getWindowUri(): vscode.Uri | undefined {
	const workspaceFile = vscode.workspace.workspaceFile;
	const uri = workspaceFile ?? vscode.workspace.workspaceFolders?.[0]?.uri;
	return uri && ["file", "vscode-remote"].includes(uri.scheme) ? uri : undefined;
}

// Carpeta del proyecto en este equipo: la del archivo activo si hay varias.
export function getProjectFolder(): vscode.Uri | undefined {
	const document = vscode.window.activeTextEditor?.document;
	const folder = (document && vscode.workspace.getWorkspaceFolder(document.uri)) ?? vscode.workspace.workspaceFolders?.[0];
	return folder?.uri;
}

function countDiagnostics(): WindowState["diagnostics"] {
	let errors = 0;
	let warnings = 0;
	for (const [, diagnostics] of vscode.languages.getDiagnostics()) {
		for (const { severity } of diagnostics) {
			if (severity === vscode.DiagnosticSeverity.Error) {
				errors++;
			} else if (severity === vscode.DiagnosticSeverity.Warning) {
				warnings++;
			}
		}
	}
	return { errors, warnings };
}

function getFileName(uri: vscode.Uri): string {
	return uri.path.split("/").at(-1) || uri.path;
}

export function createWindowState(git: GitService, tasks: TaskTracker): WindowState {
	const repository = git.getCurrentRepository();
	const head = repository?.state.HEAD;
	const document = vscode.window.activeTextEditor?.document;
	const notebooks = vscode.workspace.notebookDocuments.filter((notebook) => notebook.isDirty);
	// Las celdas de un cuaderno tambien son documentos: se cuenta el cuaderno una vez.
	const texts = vscode.workspace.textDocuments.filter((text) => text.isDirty && text.uri.scheme !== "vscode-notebook-cell");
	return {
		appName: vscode.env.appName.slice(0, maxTextLength),
		name: (vscode.workspace.name ?? "Sin carpeta").slice(0, maxTextLength),
		folderUri: getWindowUri()?.toString(),
		remoteName: vscode.env.remoteName?.slice(0, maxTextLength),
		isFocused: vscode.window.state.focused,
		isTrusted: vscode.workspace.isTrusted,
		debug: {
			isActive: vscode.debug.activeDebugSession !== undefined,
			isPaused: vscode.debug.activeStackItem instanceof vscode.DebugStackFrame
		},
		taskRuns: tasks.list(),
		git: repository && {
			branch: (head?.name ?? head?.commit?.slice(0, 7) ?? "?").slice(0, maxTextLength),
			changes: countChanges(repository),
			ahead: head?.ahead ?? 0,
			behind: head?.behind ?? 0
		},
		diagnostics: countDiagnostics(),
		unsavedCount: texts.length + notebooks.length,
		editor: document && { fileName: getFileName(document.uri).slice(0, maxTextLength), languageId: document.languageId.slice(0, maxTextLength) }
	};
}

export function watchWindowState(onChange: () => void): vscode.Disposable {
	return vscode.Disposable.from(
		vscode.window.onDidChangeWindowState(onChange),
		vscode.window.onDidChangeActiveTextEditor(onChange),
		vscode.workspace.onDidChangeWorkspaceFolders(onChange),
		vscode.workspace.onDidGrantWorkspaceTrust(onChange),
		vscode.workspace.onDidChangeTextDocument(onChange),
		vscode.workspace.onDidSaveTextDocument(onChange),
		vscode.workspace.onDidOpenTextDocument(onChange),
		vscode.workspace.onDidCloseTextDocument(onChange),
		vscode.workspace.onDidChangeNotebookDocument(onChange),
		vscode.workspace.onDidSaveNotebookDocument(onChange),
		vscode.workspace.onDidCloseNotebookDocument(onChange),
		vscode.languages.onDidChangeDiagnostics(onChange),
		vscode.debug.onDidStartDebugSession(onChange),
		vscode.debug.onDidTerminateDebugSession(onChange),
		vscode.debug.onDidChangeActiveDebugSession(onChange),
		vscode.debug.onDidChangeActiveStackItem(onChange)
	);
}
