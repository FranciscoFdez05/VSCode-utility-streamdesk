import { action } from "@elgato/streamdeck";

import type { RequestBody, WindowState } from "../bridge/protocol.js";
import type { RegisteredWindow } from "../core/window-registry.js";
import type { IconName } from "../ui/icon-shapes.js";
import { type KeyView, wrapText } from "../ui/key-view.js";
import { BridgeAction, type SelectItem, type TargetSettings } from "./bridge-action.js";

type WindowSettings = TargetSettings & { mode?: string; folderUri?: string };

// Salta a la siguiente ventana, abre una carpeta concreta o muestra el selector de recientes de VS Code.
@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.window" })
export class WindowAction extends BridgeAction<WindowSettings> {
	protected override getIcon(settings: WindowSettings): IconName {
		return settings.mode === "folder" || settings.mode === "picker" ? "window" : "windowNext";
	}

	protected override getView(settings: WindowSettings, state: WindowState): KeyView {
		if (settings.mode === "picker") {
			return { icon: "window", tone: "normal", text: "Abrir\nreciente" };
		}
		if (settings.mode === "folder") {
			const name = this.hub.config.recentFolders.find((folder) => folder.uri === settings.folderUri)?.name;
			const isOpen = this.hub.registry.list().some((window) => window.state.folderUri === settings.folderUri);
			return { icon: "window", tone: !settings.folderUri ? "idle" : isOpen ? "success" : "normal", text: wrapText(name ?? "Elige carpeta") };
		}
		return { icon: "windowNext", tone: "normal", text: wrapText(state.name) };
	}

	protected override getRequest(settings: WindowSettings): RequestBody | undefined {
		if (settings.mode === "picker") {
			return { action: "executeCommand", command: "workbench.action.openRecent" };
		}
		if (settings.mode === "folder") {
			return settings.folderUri ? { action: "openFolder", uri: settings.folderUri } : undefined;
		}
		return { action: "revealWindow" };
	}

	protected override getRequestWindowId(target: RegisteredWindow, settings: WindowSettings): string {
		return settings.mode === "folder" || settings.mode === "picker" ? target.id : (this.hub.registry.next()?.id ?? target.id);
	}

	protected override async getItems(event: string): Promise<SelectItem[] | undefined> {
		return event === "getFolders" ? this.hub.config.recentFolders.map((folder) => ({ value: folder.uri, label: folder.name })) : undefined;
	}
}
