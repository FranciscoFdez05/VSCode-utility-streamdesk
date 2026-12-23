import { z } from "zod";

export type CommandSettings = { preset?: string; command?: string; args?: string; label?: string };

const customPreset = "custom";
const argsSchema = z.array(z.json()).max(20);

export function getCommandId(settings: CommandSettings): string | undefined {
	const command = usesCustomCommand(settings) ? settings.command : settings.preset;
	return command?.trim() || undefined;
}

export function usesCustomCommand(settings: CommandSettings): boolean {
	return !settings.preset || settings.preset === customPreset;
}

// Devuelve null si el texto no es una lista JSON valida.
export function parseArgs(text: string | undefined): z.infer<typeof argsSchema> | undefined | null {
	if (!text?.trim()) {
		return undefined;
	}
	try {
		const result = argsSchema.safeParse(JSON.parse(text));
		return result.success ? result.data : null;
	} catch {
		return null;
	}
}
