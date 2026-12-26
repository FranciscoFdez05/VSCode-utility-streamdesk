// Arranque de otros programas. Lo usan el plugin y la extension: no puede importar ni el SDK de Elgato ni "vscode".
import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

export function getPowerShellPath(): string {
	return path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
}

// VS Code define variables que cambian el arranque de otros programas, y las rutas de modulos
// de PowerShell 7 impiden cargar los de Windows PowerShell.
function createCleanEnvironment(): NodeJS.ProcessEnv {
	return Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(VSCODE_.*|ELECTRON_RUN_AS_NODE|PSModulePath)$/i.test(name)));
}

export function encodeForPowerShell(text: string): string {
	return Buffer.from(text, "utf16le").toString("base64");
}

// El texto viaja en base64: el nombre de una carpeta nunca se interpreta como codigo.
export function createPowerShellText(text: string): string {
	return `([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${encodeForPowerShell(text)}')))`;
}

export async function runPowerShell(script: string): Promise<string> {
	const { stdout } = await execute(
		getPowerShellPath(),
		["-NoProfile", "-NonInteractive", "-EncodedCommand", encodeForPowerShell(`$ProgressPreference = 'SilentlyContinue'; ${script}`)],
		{ env: createCleanEnvironment(), windowsHide: true }
	);
	return stdout;
}

export async function launch(program: string, args: string[]): Promise<void> {
	await new Promise<void>((resolve, reject) => {
		const child = spawn(program, args, { detached: true, stdio: "ignore", env: createCleanEnvironment() });
		child.once("error", reject);
		child.once("spawn", () => {
			child.unref();
			resolve();
		});
	});
}
