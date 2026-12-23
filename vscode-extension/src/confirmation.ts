import * as vscode from "vscode";

import type { ErrorCode } from "../../src/bridge/protocol.js";
import type { Approvals, ApprovalSubject } from "./approvals.js";

export type ConfirmationAnswer = "once" | "always" | undefined;
export type ConfirmationPrompt = (message: string, detail: string, canRemember: boolean) => Promise<ConfirmationAnswer>;

const maxDetailLength = 1200;

export async function showConfirmation(message: string, detail: string, canRemember: boolean): Promise<ConfirmationAnswer> {
	const once: vscode.MessageItem = { title: canRemember ? "Permitir una vez" : "Permitir" };
	const always: vscode.MessageItem = { title: "Permitir siempre" };
	const deny: vscode.MessageItem = { title: "Denegar", isCloseAffordance: true };
	const answer = await vscode.window.showWarningMessage(
		message,
		{ modal: true, detail: detail.slice(0, maxDetailLength) },
		...(canRemember ? [once, always, deny] : [once, deny])
	);
	return answer === once ? "once" : answer === always ? "always" : undefined;
}

// Muestra una sola confirmacion a la vez, para que nadie pueda enterrarte en ventanas.
export class Confirmations {
	private isOpen = false;

	constructor(
		private readonly approvals: Approvals,
		private readonly prompt: ConfirmationPrompt
	) {}

	async ask(message: string, detail: string, notify: () => void, subject?: ApprovalSubject): Promise<ErrorCode | undefined> {
		if (subject && this.approvals.has(subject)) {
			return undefined;
		}
		if (this.isOpen) {
			return "busy";
		}
		this.isOpen = true;
		try {
			notify();
			const answer = await this.prompt(message, detail, subject !== undefined);
			if (answer === "always" && subject) {
				await this.approvals.add(subject);
			}
			return answer ? undefined : "denied";
		} finally {
			this.isOpen = false;
		}
	}
}
