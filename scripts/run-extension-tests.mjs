// Prueba la extension en un VS Code descargado aparte, con perfil, extensiones y carpeta temporales.
// No toca el VS Code del usuario. Uso: npm run test:extension [version]
import { downloadAndUnzipVSCode } from "@vscode/test-electron";
import { execFile, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const extensionFolder = path.resolve(import.meta.dirname, "..", "vscode-extension");
const vscodeExecutablePath = await downloadAndUnzipVSCode(process.argv[2] ?? "stable");

const execute = promisify(execFile);
const suiteTimeoutMs = 150_000;

// Lanzado desde el terminal de VS Code, heredaria variables que cambian su arranque.
const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("VSCODE_") && name !== "ELECTRON_RUN_AS_NODE"));

// VS Code escribe muchos avisos propios: solo interesan las lineas de la suite.
function printResults(output) {
	const lines = output.split(/\r?\n/);
	const firstLine = lines.findIndex((line) => line.startsWith("SUITE"));
	console.log(lines.slice(Math.max(firstLine, 0)).filter((line) => /^(SUITE| {2}(ok|FALLO) |AssertionError|Error:| {4}at .*suite)/.test(line)).join("\n"));
}

async function runSuite(isTrusted, basePort) {
	const temporaryFolder = mkdtempSync(path.join(tmpdir(), "streamdesk-vscode-"));
	const workspaceFolder = path.join(temporaryFolder, "proyecto");
	const userFolder = path.join(temporaryFolder, "usuario");
	cpSync(path.join(extensionFolder, "test-workspace"), workspaceFolder, { recursive: true });
	const git = (...args) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: workspaceFolder, stdio: "ignore" });
	git("init", "--initial-branch", "principal");
	git("config", "user.name", "Prueba");
	git("config", "user.email", "prueba@example.com");
	git("config", "commit.gpgsign", "false");
	git("add", ".");
	git("commit", "--message", "Inicial");
	mkdirSync(path.join(userFolder, "User"), { recursive: true });
	const settings = {
		"vscodeUtilityStreamdesk.basePort": basePort,
		// Un proxy que no existe: la conexion local tiene que ignorarlo.
		"http.proxy": "http://127.0.0.1:9",
		"http.proxySupport": "override",
		"telemetry.telemetryLevel": "off",
		"update.mode": "none",
		"workbench.startupEditor": "none",
		"security.workspace.trust.startupPrompt": "never"
	};
	writeFileSync(path.join(userFolder, "User", "settings.json"), JSON.stringify(settings));
	try {
		// runTests() de @vscode/test-electron desactiva siempre Workspace Trust, por eso se lanza a mano.
		await execute(
			vscodeExecutablePath,
			[
				workspaceFolder,
				`--extensionDevelopmentPath=${extensionFolder}`,
				`--extensionTestsPath=${path.join(extensionFolder, "dist", "tests", "suite.js")}`,
				`--user-data-dir=${userFolder}`,
				`--extensions-dir=${path.join(temporaryFolder, "extensiones")}`,
				"--disable-extensions",
				"--skip-welcome",
				"--skip-release-notes",
				"--no-sandbox",
				...(isTrusted ? ["--disable-workspace-trust"] : [])
			],
			{ env: { ...environment, EXPECTED_TRUST: String(isTrusted) }, timeout: suiteTimeoutMs, maxBuffer: 50 * 1024 * 1024 }
		).then(({ stdout }) => printResults(stdout));
		return true;
	} catch (error) {
		printResults(error.stdout ?? "");
		console.error(`Ha fallado la suite ${isTrusted ? "confiable" : "no confiable"} (codigo ${error.code ?? error.signal})`);
		return false;
	} finally {
		rmSync(temporaryFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
	}
}

const basePort = 36_000 + Math.floor(Math.random() * 1000);
// Cada suite tiene perfil y puertos propios, asi que van a la vez.
const results = await Promise.all([runSuite(true, basePort), runSuite(false, basePort + 10)]);
process.exitCode = results.every(Boolean) ? 0 : 1;
