import { action } from "@elgato/streamdeck";

import type { RequestBody } from "../bridge/protocol.js";
import { type CommandSettings, getCommandId, parseArgs, usesCustomCommand } from "../core/command-settings.js";
import type { IconName } from "../ui/icon-shapes.js";
import { type KeyView, wrapText } from "../ui/key-view.js";
import { BridgeAction, type TargetSettings } from "./bridge-action.js";

type CommandActionSettings = TargetSettings & CommandSettings;

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.command" })
export class CommandAction extends BridgeAction<CommandActionSettings> {
	protected override get showsOk(): boolean {
		return true;
	}

	protected override getIcon(): IconName {
		return "command";
	}

	protected override getView(settings: CommandActionSettings): KeyView {
		const commandId = getCommandId(settings);
		const text = settings.label?.trim() || commandId?.split(".").at(-1) || "Elige comando";
		return { icon: "command", tone: commandId ? "normal" : "idle", text: wrapText(text) };
	}

	protected override getRequest(settings: CommandActionSettings): RequestBody | undefined {
		const command = getCommandId(settings);
		const args = usesCustomCommand(settings) ? parseArgs(settings.args) : undefined;
		return command && args !== null ? { action: "executeCommand", command, args } : undefined;
	}
}

const shortcuts = {
	saveAll: { command: "workbench.action.files.saveAll", text: "Guardar\ntodo" },
	formatDocument: { command: "editor.action.formatDocument", text: "Formatear" },
	commandPalette: { command: "workbench.action.showCommands", text: "Paleta" },
	quickOpen: { command: "workbench.action.quickOpen", text: "Abrir\narchivo" },
	zenMode: { command: "workbench.action.toggleZenMode", text: "Modo zen" },
	sidebar: { command: "workbench.action.toggleSidebarVisibility", text: "Barra\nlateral" },
	secondarySidebar: { command: "workbench.action.toggleAuxiliaryBar", text: "Barra\nsecundaria" },
	panel: { command: "workbench.action.togglePanel", text: "Panel" },
	search: { command: "workbench.action.quickOpenWithModes", text: "Buscar en\nVS Code" },
	findInFiles: { command: "workbench.action.findInFiles", text: "Buscar\ntexto" },
	goToSymbol: { command: "workbench.action.gotoSymbol", text: "Ir a\nsímbolo" },
	newFile: { command: "workbench.action.files.newUntitledFile", text: "Archivo\nnuevo" },
	newWindow: { command: "workbench.action.newWindow", text: "Ventana\nnueva" },
	closeEditor: { command: "workbench.action.closeActiveEditor", text: "Cerrar\npestaña" },
	reopenEditor: { command: "workbench.action.reopenClosedEditor", text: "Reabrir\npestaña" },
	splitEditor: { command: "workbench.action.splitEditor", text: "Dividir\neditor" },
	explorer: { command: "workbench.view.explorer", text: "Explorador" },
	quickChat: { command: "workbench.action.quickchat.toggle", text: "Chat\nrápido" },
	settings: { command: "workbench.action.openSettings", text: "Ajustes" }
} satisfies Partial<Record<IconName, { command: string; text: string }>>;

type ShortcutName = keyof typeof shortcuts;
type ShortcutSettings = TargetSettings & { shortcut?: string };

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.shortcut" })
export class ShortcutAction extends BridgeAction<ShortcutSettings> {
	protected override getIcon(settings: ShortcutSettings): IconName {
		return getShortcutName(settings);
	}

	protected override getView(settings: ShortcutSettings): KeyView {
		const name = getShortcutName(settings);
		return { icon: name, tone: "normal", text: shortcuts[name].text };
	}

	protected override getRequest(settings: ShortcutSettings): RequestBody {
		return { action: "executeCommand", command: shortcuts[getShortcutName(settings)].command };
	}
}

function getShortcutName(settings: ShortcutSettings): ShortcutName {
	return settings.shortcut && Object.hasOwn(shortcuts, settings.shortcut) ? (settings.shortcut as ShortcutName) : "saveAll";
}
