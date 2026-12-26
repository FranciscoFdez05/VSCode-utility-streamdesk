import { action, type KeyDownEvent } from "@elgato/streamdeck";

import { createNewWindowArgs, createVsCodeArgs, findVsCode, launchVsCode } from "../core/vscode-launcher.js";
import type { IconName } from "../ui/icon-shapes.js";
import { errorTexts, type KeyView, wrapText } from "../ui/key-view.js";
import { BridgeAction, type SelectItem, type TargetSettings } from "./bridge-action.js";

type LaunchSettings = TargetSettings & { mode?: string; folderUri?: string; program?: string };

// La unica tecla que funciona con VS Code cerrado: lo abre, o abre otra ventana si ya lo esta.
@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.launch" })
export class LaunchAction extends BridgeAction<LaunchSettings> {
	protected override getIcon(): IconName {
		return "launch";
	}

	protected override getView(settings: LaunchSettings): KeyView {
		if (settings.mode === "focus") {
			return { icon: "launch", tone: "normal", text: "Ir a\nVS Code" };
		}
		if (settings.mode !== "folder") {
			return { icon: "launch", tone: "normal", text: "Abrir\nVS Code" };
		}
		const name = this.hub.config.recentFolders.find((folder) => folder.uri === settings.folderUri)?.name;
		return { icon: "launch", tone: settings.folderUri ? "normal" : "idle", text: wrapText(name ?? "Elige carpeta") };
	}

	protected override getOfflineView(settings: LaunchSettings): KeyView {
		return this.getView(settings);
	}

	protected override getRequest(): undefined {
		return undefined;
	}

	override async onKeyDown(ev: KeyDownEvent<LaunchSettings>): Promise<void> {
		const settings = ev.payload.settings;
		const key = this.getKey(ev);
		const args = this.getArgs(settings);
		if (!args) {
			await this.fail(key, errorTexts.invalid);
			return;
		}
		if (key.isBusy) {
			return;
		}
		key.isBusy = true;
		try {
			const program = settings.program?.trim() || findVsCode(process.platform, process.env);
			if (!program) {
				throw new Error("No se encuentra VS Code");
			}
			await launchVsCode(program, args);
			await ev.action.showOk();
		} catch {
			await this.fail(key, "Falta\nVS Code");
		} finally {
			key.isBusy = false;
		}
	}

	private getArgs(settings: LaunchSettings): string[] | undefined {
		if (settings.mode === "folder") {
			return settings.folderUri ? createVsCodeArgs(settings.folderUri) : undefined;
		}
		if (settings.mode === "focus") {
			// Pedir la carpeta de una ventana ya abierta la trae delante en vez de abrir otra.
			return createVsCodeArgs(this.getTargetWindow(settings)?.state.folderUri);
		}
		return createNewWindowArgs(this.hub.registry.list().length > 0);
	}

	protected override async getItems(event: string): Promise<SelectItem[] | undefined> {
		return event === "getFolders" ? this.listRecentFolders() : undefined;
	}
}
