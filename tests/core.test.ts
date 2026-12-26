import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { getCommandId, parseArgs } from "../src/core/command-settings.js";
import { ConfigStore, getConfigFolder } from "../src/core/config-store.js";
import { runPowerShell } from "../src/core/system.js";
import { createNewWindowArgs, createVsCodeArgs, findVsCode } from "../src/core/vscode-launcher.js";
import { normalizeWebAddress } from "../src/core/web-address.js";
import { WindowRegistry } from "../src/core/window-registry.js";
import { twoLines, wrapText } from "../src/ui/key-view.js";
import { Approvals } from "../vscode-extension/src/approvals.js";
import { decideCommand } from "../vscode-extension/src/command-policy.js";
import { createLocationScript, openFolder } from "../vscode-extension/src/system.js";
import { createState, waitUntil } from "./helpers.js";

describe("registro de ventanas", () => {
	const createRegistry = (): WindowRegistry => {
		const registry = new WindowRegistry();
		registry.update("a", createState({ name: "a", folderUri: "file:///a", isFocused: true }));
		registry.update("b", createState({ name: "b", folderUri: "file:///b", isFocused: false }));
		return registry;
	};

	it("elige la enfocada y recuerda la ultima cuando ninguna lo esta", () => {
		const registry = createRegistry();
		expect(registry.resolve(undefined)?.id).toBe("a");
		registry.update("b", createState({ folderUri: "file:///b", isFocused: true }));
		registry.update("a", createState({ folderUri: "file:///a", isFocused: false }));
		expect(registry.resolve("focused")?.id).toBe("b");
		registry.update("b", createState({ folderUri: "file:///b", isFocused: false }));
		expect(registry.resolve(undefined)?.id).toBe("b");
	});

	it("respeta la ventana fijada y no usa otra si esta cerrada", () => {
		const registry = createRegistry();
		expect(registry.resolve("file:///b")?.id).toBe("b");
		registry.remove("b");
		expect(registry.resolve("file:///b")).toBeUndefined();
		expect(registry.resolve(undefined)?.id).toBe("a");
	});

	it("pasa a la siguiente ventana y salta las que no tienen carpeta", () => {
		const registry = createRegistry();
		registry.update("c", createState({ folderUri: undefined, isFocused: false }));
		expect(registry.next()?.id).toBe("b");
		registry.update("c", createState({ folderUri: undefined, isFocused: true }));
		expect(registry.next()?.id).toBe("a");
		registry.remove("a");
		registry.remove("b");
		expect(registry.next()).toBeUndefined();
	});
});

describe("lista de comandos permitidos", () => {
	const context = { allowedCommands: ["a.b"], isTrusted: true, isApproved: false };

	it("permite los de la lista y pregunta por los demas", () => {
		expect(decideCommand("a.b", undefined, context)).toBe("allow");
		expect(decideCommand("x.y", undefined, context)).toBe("ask");
		expect(decideCommand("x.y", undefined, { ...context, isApproved: true })).toBe("allow");
	});

	it("los argumentos necesitan permiso propio aunque el comando este en la lista", () => {
		expect(decideCommand("a.b", [], context)).toBe("allow");
		expect(decideCommand("a.b", [{ shellPath: "x" }], context)).toBe("ask");
	});

	it("en una carpeta no confiable solo vale la lista, ni siquiera lo aprobado", () => {
		const untrusted = { ...context, isTrusted: false, isApproved: true };
		expect(decideCommand("a.b", undefined, untrusted)).toBe("allow");
		expect(decideCommand("x.y", undefined, untrusted)).toBe("refuse");
		expect(decideCommand("a.b", [1], untrusted)).toBe("refuse");
	});

	it("un permiso vale solo para el mismo contenido y carpeta, y no guarda el texto", async () => {
		let stored: readonly string[] = [];
		const approvals = new Approvals({
			get: () => stored,
			set: async (values) => {
				stored = values;
			}
		});
		const subject = { kind: "terminal", workspace: "file:///a", content: "npm test" } as const;
		await approvals.add(subject);
		expect(approvals.has(subject)).toBe(true);
		expect(approvals.has({ ...subject, workspace: "file:///b" })).toBe(false);
		expect(approvals.has({ ...subject, content: "npm test2" })).toBe(false);
		expect(approvals.has({ ...subject, kind: "task" })).toBe(false);
		expect(stored.join()).not.toContain("npm");
		await approvals.clear();
		expect(approvals.has(subject)).toBe(false);
	});
});

describe("configuracion del plugin", () => {
	const folder = mkdtempSync(path.join(tmpdir(), "streamdesk-config-"));
	afterEach(() => rmSync(folder, { recursive: true, force: true }));

	it("conserva codigo, puerto y recientes entre arranques", () => {
		const store = new ConfigStore(folder);
		store.setBasePort(40_000);
		store.addRecentFolder({ uri: "file:///a", name: "a" });
		store.addRecentFolder({ uri: "file:///b", name: "b" });
		store.addRecentFolder({ uri: "file:///a", name: "a" });
		const reopened = new ConfigStore(folder);
		expect(reopened.pairingCode).toBe(store.pairingCode);
		expect(reopened.basePort).toBe(40_000);
		expect(reopened.recentFolders.map((item) => item.name)).toEqual(["a", "b"]);
		reopened.regeneratePairingCode();
		expect(new ConfigStore(folder).pairingCode).not.toBe(store.pairingCode);
		expect(readFileSync(path.join(folder, "config.json"), "utf8")).toContain(reopened.pairingCode);
	});

	it.skipIf(process.platform === "win32")("solo la puede leer el usuario", () => {
		new ConfigStore(folder);
		expect(statSync(path.join(folder, "config.json")).mode & 0o777).toBe(0o600);
	});

	it("usa la carpeta de cada sistema", () => {
		expect(getConfigFolder("win32", { APPDATA: "roaming" }, "home")).toBe(path.join("roaming", "vscode-utility-streamdesk"));
		expect(getConfigFolder("linux", {}, "home")).toBe(path.join("home", ".config", "vscode-utility-streamdesk"));
	});
});

describe("carpetas y terminales del sistema", () => {
	const folder = mkdtempSync(path.join(tmpdir(), "streamdesk-carpeta-"));
	afterAll(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

	it.runIf(process.platform === "win32")("situa PowerShell en la carpeta aunque su nombre parezca codigo", async () => {
		const target = path.join(realpathSync.native(folder), "it's ’; exit 3 #[a] $(1) ñ");
		mkdirSync(target);
		const output = await runPowerShell(`${createLocationScript(target)}; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((Get-Location).Path))`);
		expect(Buffer.from(output, "base64").toString("utf8")).toBe(target);
	});

	it("pasa la carpeta al gestor configurado y no abre archivos", async () => {
		// Node ejecuta el index.js de la carpeta que recibe: hace de gestor de archivos.
		const marker = path.join(folder, "abierto");
		writeFileSync(path.join(folder, "index.js"), `require("fs").writeFileSync(${JSON.stringify(marker)}, "")`);
		await openFolder(folder, process.execPath);
		await waitUntil(() => existsSync(marker));
		await expect(openFolder(path.join(folder, "index.js"), process.execPath)).rejects.toThrow();
		await expect(openFolder(folder, "no-existe-este-programa")).rejects.toThrow();
	});
});

describe("abrir VS Code", () => {
	it("lo busca en la instalacion de usuario y despues en la del equipo", () => {
		const environment = { LOCALAPPDATA: "local", ["ProgramFiles"]: "programas" };
		const user = path.join("local", "Programs", "Microsoft VS Code", "Code.exe");
		const machine = path.join("programas", "Microsoft VS Code", "Code.exe");
		expect(findVsCode("win32", environment, () => true)).toBe(user);
		expect(findVsCode("win32", environment, (file) => file === machine)).toBe(machine);
		expect(findVsCode("win32", environment, () => false)).toBeUndefined();
		expect(findVsCode("linux", {})).toBe("code");
	});

	it("abre otra ventana solo si ya hay una", () => {
		expect(createNewWindowArgs(true)).toEqual(["--new-window"]);
		expect(createNewWindowArgs(false)).toEqual([]);
	});

	it("solo acepta direcciones de carpetas, sin argumentos colados", () => {
		expect(createVsCodeArgs(undefined)).toEqual([]);
		expect(createVsCodeArgs("file:///c%3A/a%20b")).toEqual(["--folder-uri", "file:///c%3A/a%20b"]);
		expect(createVsCodeArgs("file:///a/x.code-workspace")).toEqual(["--file-uri", "file:///a/x.code-workspace"]);
		expect(createVsCodeArgs("file:///a --install-extension x")).toBeUndefined();
		expect(createVsCodeArgs("--version")).toBeUndefined();
	});
});

describe("textos y ajustes de las teclas", () => {
	it.each([
		["github.com", "https://github.com/"],
		["localhost:3000", "http://localhost:3000/"],
		["http://a.b/c?d=1", "http://a.b/c?d=1"],
		["", undefined],
		["file:///c:/x", undefined],
		["javascript:alert(1)", undefined]
	])("completa la direccion %j", (text, expected) => {
		expect(normalizeWebAddress(text)).toBe(expected);
	});

	it.each([
		["corto", "corto"],
		["Sin VS Code", "Sin VS\nCode"],
		["VSCode-utility-streamdesk", "VSCode-\nutility-s…"],
		["abcdefghijklmno", "abcdefghij\nklmno"],
		["abcdefghijklmnopqrstuvwxyz", "abcdefghi…"]
	])("reparte %j", (text, expected) => {
		expect(wrapText(text)).toBe(expected);
		expect(wrapText(text).split("\n").every((line) => line.length <= 10)).toBe(true);
	});

	it("abrevia cada linea", () => {
		expect(twoLines("feature/muy-larga", "3 cambios")).toBe("feature/m…\n3 cambios");
	});

	it("interpreta el comando y sus argumentos", () => {
		expect(getCommandId({ preset: "custom", command: " a.b " })).toBe("a.b");
		expect(getCommandId({ preset: "c.d", command: "a.b" })).toBe("c.d");
		expect(getCommandId({})).toBeUndefined();
		expect(parseArgs("")).toBeUndefined();
		expect(parseArgs('[1, "a"]')).toEqual([1, "a"]);
		expect(parseArgs('{"a": 1}')).toBeNull();
		expect(parseArgs("[")).toBeNull();
	});
});
