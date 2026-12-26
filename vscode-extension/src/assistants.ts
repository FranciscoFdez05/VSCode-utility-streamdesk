import * as vscode from "vscode";

import type { AssistantName, AssistantPlace } from "../../src/bridge/protocol.js";

// Comando de cada extension, o su web. "new" abre una pestana en la zona del editor, junto a los demas chats.
// Gemini no tiene chat en pestana: abre su panel.
export const assistants: Record<AssistantName, Record<AssistantPlace, string>> = {
	claude: { panel: "claude-vscode.sidebar.open", new: "claude-vscode.editor.open", web: "https://claude.ai/new" },
	chatgpt: { panel: "chatgpt.openSidebar", new: "chatgpt.newCodexPanel", web: "https://chatgpt.com/" },
	copilot: { panel: "workbench.action.chat.open", new: "workbench.action.openChat", web: "https://github.com/copilot" },
	gemini: { panel: "cloudcode.gemini.chatView.focus", new: "cloudcode.gemini.chatView.focus", web: "https://gemini.google.com/app" }
};

// Sin chats abiertos, Claude parte la pantalla y abre el suyo en otra columna. Con la columna activa sale donde esta el codigo.
// Si ya hay un chat, elige el solo el grupo donde esta.
export function getAssistantArguments(assistant: AssistantName, place: AssistantPlace): unknown[] {
	if (assistant !== "claude" || place !== "new") {
		return [];
	}
	const tabs = vscode.window.tabGroups.all.flatMap((group) => group.tabs);
	const hasChat = tabs.some(({ input }) => input instanceof vscode.TabInputWebview && input.viewType.includes("claudeVSCodePanel"));
	return hasChat ? [] : [undefined, undefined, vscode.ViewColumn.Active];
}
