import { action } from "@elgato/streamdeck";

import { type AssistantName, assistantNames, assistantPlaces, type RequestBody } from "../bridge/protocol.js";
import { normalizeWebAddress } from "../core/web-address.js";
import type { IconName } from "../ui/icon-shapes.js";
import { type KeyView, wrapText } from "../ui/key-view.js";
import { BridgeAction, type TargetSettings } from "./bridge-action.js";

type AssistantSettings = TargetSettings & { assistant?: string; place?: string };

const assistantTexts: Record<AssistantName, string> = { claude: "Claude", chatgpt: "ChatGPT", copilot: "Copilot", gemini: "Gemini" };

function getAssistant(settings: AssistantSettings): AssistantName {
	return assistantNames.find((name) => name === settings.assistant) ?? "claude";
}

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.assistant" })
export class AssistantAction extends BridgeAction<AssistantSettings> {
	protected override getIcon(): IconName {
		return "assistant";
	}

	protected override getView(settings: AssistantSettings): KeyView {
		const suffix = { panel: "\nlateral", web: "\nweb" }[settings.place ?? ""] ?? "";
		return { icon: "assistant", tone: "normal", text: assistantTexts[getAssistant(settings)] + suffix };
	}

	protected override getRequest(settings: AssistantSettings): RequestBody {
		const place = assistantPlaces.find((name) => name === settings.place) ?? "new";
		return { action: "openAssistant", assistant: getAssistant(settings), place };
	}
}

type WebSettings = TargetSettings & { url?: string; place?: string; label?: string };

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.web" })
export class WebAction extends BridgeAction<WebSettings> {
	protected override getIcon(): IconName {
		return "web";
	}

	protected override getView(settings: WebSettings): KeyView {
		const address = normalizeWebAddress(settings.url);
		const text = settings.label?.trim() || (address && new URL(address).host.replace(/^www\./, ""));
		return { icon: "web", tone: address ? "normal" : "idle", text: wrapText(text || "Escribe página") };
	}

	protected override getRequest(settings: WebSettings): RequestBody | undefined {
		const url = normalizeWebAddress(settings.url);
		return url ? { action: "openUrl", url, isInEditor: settings.place === "editor" } : undefined;
	}
}

type FolderSettings = TargetSettings & { mode?: string };

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.folder" })
export class FolderAction extends BridgeAction<FolderSettings> {
	protected override getIcon(): IconName {
		return "folder";
	}

	protected override getView(settings: FolderSettings): KeyView {
		return { icon: "folder", tone: "normal", text: settings.mode === "file" ? "Carpeta\ndel archivo" : "Carpeta\nproyecto" };
	}

	protected override getRequest(settings: FolderSettings): RequestBody {
		return { action: "openFileManager", target: settings.mode === "file" ? "file" : "project" };
	}
}
