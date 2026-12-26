// Lo que se abre fuera de VS Code: gestor de archivos y terminal de administrador. Sin "vscode", para probarlo aparte.
import { stat } from "node:fs/promises";

import { createPowerShellText, encodeForPowerShell, getPowerShellPath, launch, runPowerShell } from "../../src/core/system.js";

export function createLocationScript(folder: string): string {
	return `Set-Location -LiteralPath ${createPowerShellText(folder)}`;
}

// Windows pide permiso con su propia ventana. Devuelve false si no se concede.
export async function openAdminTerminal(folder: string | undefined): Promise<boolean> {
	const args = ["-NoExit", ...(folder ? ["-EncodedCommand", encodeForPowerShell(createLocationScript(folder))] : [])];
	const list = args.map((arg) => `'${arg}'`).join(",");
	try {
		await runPowerShell(`Start-Process -FilePath ${createPowerShellText(getPowerShellPath())} -Verb RunAs -ArgumentList ${list} -ErrorAction Stop`);
		return true;
	} catch {
		return false;
	}
}

// Sin programa propio, usa el que el sistema tenga asociado a las carpetas.
export async function openFolder(folder: string, program: string): Promise<void> {
	// Solo carpetas: abrir un archivo podria ejecutarlo.
	if (!(await stat(folder)).isDirectory()) {
		throw new Error("No es una carpeta");
	}
	if (program) {
		await launch(program, [folder]);
	} else if (process.platform === "win32") {
		await runPowerShell(`$ErrorActionPreference = 'Stop'; [void][Diagnostics.Process]::Start(${createPowerShellText(folder)})`);
	} else {
		await launch("xdg-open", [folder]);
	}
}
