// Instala el plugin ya compilado en Elgato Stream Deck o en OpenDeck, y explica el paso de VS Code.
// Uso: instalar.cmd o instalar.sh, o node scripts/install.mjs [elgato|opendeck]
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";

import { listOpenDeckFolders } from "./opendeck-folder.mjs";

const pluginId = "com.franciscofdez05.vscode-utility-streamdesk";
const pluginFolder = `${pluginId}.sdPlugin`;
const rootFolder = path.join(import.meta.dirname, "..");
const isWindows = process.platform === "win32";

function installInElgato() {
	if (!isWindows) {
		throw new Error("El software de Elgato no existe para este sistema. Usa OpenDeck.");
	}
	const installedPath = path.join(process.env.APPDATA ?? "", "Elgato", "StreamDeck", "Plugins", pluginFolder);
	// Con la carpeta enlazada, el paquete sobrescribiria el propio codigo del proyecto.
	if (lstatSync(installedPath, { throwIfNoEntry: false })?.isSymbolicLink()) {
		const cliPath = path.join(rootFolder, "node_modules", "@elgato", "cli", "bin", "streamdeck.mjs");
		execFileSync(process.execPath, [cliPath, "restart", pluginId], { cwd: rootFolder, stdio: "ignore" });
		return "El plugin ya estaba enlazado con esta carpeta. Lo he actualizado y reiniciado.";
	}
	try {
		execFileSync("explorer.exe", [path.resolve(rootFolder, "dist", `${pluginId}.streamDeckPlugin`)]);
	} catch {
		// El Explorador termina con codigo 1 aunque funcione.
	}
	return "Confirma la instalación en la ventana de Stream Deck.";
}

function installInOpenDeck() {
	const openDeckPath = listOpenDeckFolders(process.platform, process.env, os.homedir()).find((folder) => existsSync(folder));
	if (!openDeckPath) {
		throw new Error("No encuentro OpenDeck. Instálalo, ábrelo una vez y repite este paso.");
	}
	const targetPath = path.join(openDeckPath, "plugins", pluginFolder);
	const sourcePath = path.join(rootFolder, pluginFolder);
	try {
		rmSync(targetPath, { recursive: true, force: true });
		cpSync(sourcePath, targetPath, {
			recursive: true,
			filter: (source) => path.relative(sourcePath, source) !== "logs"
		});
	} catch (error) {
		// Windows no deja borrar la carpeta mientras el plugin esta en marcha.
		throw new Error(`Cierra OpenDeck desde la bandeja y repite este paso (${error.code ?? error.message}).`, { cause: error });
	}
	return "Plugin copiado. Cierra OpenDeck desde la bandeja y vuelve a abrirlo.";
}

// La extension se instala desde VS Code: su comando "code" es un .cmd y no se puede lanzar sin una consola.
function explainExtension() {
	console.log(`
Falta la extensión de VS Code:
  1. En VS Code, abre la paleta (Ctrl+Mayús+P) y elige "Extensions: Install from VSIX...".
  2. Elige este archivo:
     ${path.resolve(rootFolder, "dist", "vscode-utility-streamdesk.vsix")}
  3. Arrastra la acción Conexión a una tecla y pulsa "Mostrar y copiar" en sus ajustes.
  4. En la paleta de VS Code, ejecuta "Stream Deck: Emparejar" y pega el código.`);
}

const installers = { elgato: installInElgato, opendeck: installInOpenDeck };

async function askProgram() {
	if (!isWindows) {
		return "opendeck";
	}
	const prompt = createInterface({ input: process.stdin, output: process.stdout });
	const answer = await prompt.question("¿Dónde quieres instalarlo?\n  1. Elgato Stream Deck\n  2. OpenDeck\nEscribe 1 o 2: ");
	prompt.close();
	return { 1: "elgato", 2: "opendeck" }[answer.trim()];
}

try {
	const install = installers[process.argv[2] ?? (await askProgram())];
	if (!install) {
		throw new Error("Opción no válida. Escribe 1 o 2.");
	}
	console.log(`\n${install()}`);
	explainExtension();
} catch (error) {
	console.error(`\nNo se ha podido instalar: ${error.message}`);
	process.exitCode = 1;
}
