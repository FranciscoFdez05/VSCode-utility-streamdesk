// Decide que hacer con un comando pedido desde el Stream Deck. Sin "vscode", para probarlo aparte.
export type CommandDecision = "allow" | "ask" | "refuse";

export type CommandContext = {
	allowedCommands: readonly string[];
	isTrusted: boolean;
	isApproved: boolean;
};

export function decideCommand(command: string, args: readonly unknown[] | undefined, context: CommandContext): CommandDecision {
	const hasArgs = args !== undefined && args.length > 0;
	const isAllowed = !hasArgs && context.allowedCommands.includes(command);
	if (isAllowed) {
		return "allow";
	}
	// En una carpeta no confiable solo valen los comandos de la lista, y sin argumentos.
	if (!context.isTrusted) {
		return "refuse";
	}
	return context.isApproved ? "allow" : "ask";
}
