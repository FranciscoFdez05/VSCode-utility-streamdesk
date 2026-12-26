// Abre VS Code desde el plugin, sin necesitar ninguna ventana conectada.
import { existsSync } from "node:fs";
import path from "node:path";

import { createPowerShellText, launch, runPowerShell } from "./system.js";

export function findVsCode(platform: NodeJS.Platform, environment: NodeJS.ProcessEnv, exists: (file: string) => boolean = existsSync): string | undefined {
	if (platform !== "win32") {
		return "code";
	}
	const { LOCALAPPDATA: local, ProgramFiles: programs, "ProgramFiles(x86)": programs86 } = environment;
	return [local && path.join(local, "Programs"), programs, programs86]
		.flatMap((folder) => (folder ? [path.join(folder, "Microsoft VS Code", "Code.exe")] : []))
		.find((file) => exists(file));
}

// Devuelve undefined si la direccion no es de una carpeta o un .code-workspace.
export function createVsCodeArgs(folderUri: string | undefined): string[] | undefined {
	if (!folderUri) {
		return [];
	}
	if (!/^(file|vscode-remote):\/\/[^\s"]+$/.test(folderUri)) {
		return undefined;
	}
	return [folderUri.endsWith(".code-workspace") ? "--file-uri" : "--folder-uri", folderUri];
}

// Con VS Code cerrado no se pide ventana nueva: asi recupera lo ultimo que habia abierto.
export function createNewWindowArgs(isOpen: boolean): string[] {
	return isOpen ? ["--new-window"] : [];
}

export async function launchVsCode(program: string, args: string[]): Promise<void> {
	if (process.platform !== "win32") {
		await launch(program, args);
		return;
	}
	if (!existsSync(program)) {
		throw new Error("No existe el programa");
	}
	// Lo abre el escritorio: como hijo del plugin, se podria cerrar al reiniciar Stream Deck.
	await runPowerShell(
		[
			"$ErrorActionPreference = 'Stop'",
			"$handle = 0",
			"$desktop = (New-Object -ComObject Shell.Application).Windows().FindWindowSW(0, '', 8, [ref]$handle, 1)",
			`$desktop.Document.Application.ShellExecute(${createPowerShellText(program)}, ${createPowerShellText(args.join(" "))}, '', 'open', 1)`
		].join("; ")
	);
}
