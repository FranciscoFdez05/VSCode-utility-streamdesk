// Mensajes entre el plugin (servidor) y cada ventana de VS Code (cliente).
// Lo usan las dos piezas, asi que no puede importar ni el SDK de Elgato ni "vscode".
import { z } from "zod";

export const protocolVersion = 1;
export const defaultBasePort = 38917;
export const portCount = 5;
export const bridgePath = "/bridge";
export const maxMessageBytes = 64 * 1024;
// Antes de autenticarse solo se aceptan mensajes diminutos.
export const maxHandshakeBytes = 512;

export const closeCodes = { badMessage: 4400, unauthorized: 4401, timeout: 4408, tooMany: 4429 } as const;

const nonceSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);
const proofSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const requestIdSchema = z.string().min(1).max(64);
const shortText = z.string().max(200);
const uriSchema = z.string().max(2048);
// Una sola linea y sin caracteres de control: el texto acaba en un terminal.
const terminalTextSchema = z.string().min(1).max(1000).regex(/^[^\u0000-\u001f\u007f]+$/);

export const helloSchema = z.strictObject({
	type: z.literal("hello"),
	protocolVersion: z.number().int(),
	serverNonce: nonceSchema
});

export const clientHandshakeSchema = z.discriminatedUnion("type", [
	z.strictObject({ type: z.literal("auth"), protocolVersion: z.number().int(), clientNonce: nonceSchema, proof: proofSchema }),
	z.strictObject({ type: z.literal("unpaired") })
]);

export const authOkSchema = z.strictObject({ type: z.literal("authOk"), proof: proofSchema });

export const debugOperations = ["start", "stop", "restart", "continue", "stepOver", "stepInto", "stepOut"] as const;
export const gitOperations = ["commit", "push", "pull", "sync"] as const;
export const assistantNames = ["claude", "chatgpt", "copilot", "gemini"] as const;
export const assistantPlaces = ["panel", "new", "web"] as const;

export const requestBodySchema = z.discriminatedUnion("action", [
	z.strictObject({
		action: z.literal("executeCommand"),
		command: z.string().regex(/^[A-Za-z0-9_][\w.\-:/]{0,199}$/),
		args: z.array(z.json()).max(20).optional(),
		repeat: z.number().int().min(1).max(10).optional()
	}),
	z.strictObject({ action: z.literal("listTasks") }),
	z.strictObject({ action: z.literal("runTask"), taskKey: z.string().min(1).max(600) }),
	z.strictObject({ action: z.literal("debug"), operation: z.enum(debugOperations) }),
	z.strictObject({ action: z.literal("runTerminalCommand"), text: terminalTextSchema }),
	z.strictObject({ action: z.literal("git"), operation: z.enum(gitOperations) }),
	z.strictObject({ action: z.literal("openFolder"), uri: uriSchema.regex(/^(file|vscode-remote):\/\//) }),
	z.strictObject({ action: z.literal("revealWindow") }),
	z.strictObject({ action: z.literal("openTerminal"), isAdmin: z.boolean() }),
	z.strictObject({ action: z.literal("openFileManager"), target: z.enum(["project", "file"]) }),
	z.strictObject({ action: z.literal("openAssistant"), assistant: z.enum(assistantNames), place: z.enum(assistantPlaces) }),
	z.strictObject({ action: z.literal("openUrl"), url: uriSchema.regex(/^https?:\/\//), isInEditor: z.boolean() })
]);

export const requestSchema = z.strictObject({ type: z.literal("request"), id: requestIdSchema, body: requestBodySchema });

export const taskStatuses = ["running", "success", "error"] as const;

export const windowStateSchema = z.strictObject({
	appName: shortText,
	name: shortText,
	folderUri: uriSchema.optional(),
	remoteName: shortText.optional(),
	isFocused: z.boolean(),
	isTrusted: z.boolean(),
	debug: z.strictObject({ isActive: z.boolean(), isPaused: z.boolean() }),
	taskRuns: z.array(z.strictObject({ taskKey: z.string().max(600), status: z.enum(taskStatuses) })).max(50),
	git: z.strictObject({ branch: shortText, changes: z.number().int().min(0), ahead: z.number().int().min(0), behind: z.number().int().min(0) }).optional(),
	diagnostics: z.strictObject({ errors: z.number().int().min(0), warnings: z.number().int().min(0) }),
	unsavedCount: z.number().int().min(0),
	editor: z.strictObject({ fileName: shortText, languageId: shortText }).optional()
});

export const errorCodes = [
	"denied",
	"busy",
	"untrusted",
	"notFound",
	"notInstalled",
	"noFolder",
	"noSession",
	"noRepository",
	"nothingToCommit",
	"alreadyRunning",
	"invalid",
	"failed",
	"timeout",
	"disconnected"
] as const;

const taskItemSchema = z.strictObject({ taskKey: z.string().max(600), label: shortText });

export const responseSchema = z.strictObject({
	type: z.literal("response"),
	id: requestIdSchema,
	error: z.enum(errorCodes).optional(),
	tasks: z.array(taskItemSchema).max(100).optional()
});

export const clientMessageSchema = z.discriminatedUnion("type", [
	z.strictObject({ type: z.literal("state"), state: windowStateSchema }),
	z.strictObject({ type: z.literal("event"), id: requestIdSchema, event: z.literal("awaitingConfirmation") }),
	responseSchema
]);

export type DebugOperation = (typeof debugOperations)[number];
export type GitOperation = (typeof gitOperations)[number];
export type AssistantName = (typeof assistantNames)[number];
export type AssistantPlace = (typeof assistantPlaces)[number];
export type ErrorCode = (typeof errorCodes)[number];
export type TaskStatus = (typeof taskStatuses)[number];
export type RequestBody = z.infer<typeof requestBodySchema>;
export type BridgeRequest = z.infer<typeof requestSchema>;
export type BridgeResponse = z.infer<typeof responseSchema>;
export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type WindowState = z.infer<typeof windowStateSchema>;
export type TaskItem = z.infer<typeof taskItemSchema>;
export type RequestResult = { error?: ErrorCode; tasks?: TaskItem[] };

// Devuelve undefined si el texto no es JSON o no cumple el esquema.
export function parseMessage<T>(schema: z.ZodType<T>, text: string): T | undefined {
	try {
		const result = schema.safeParse(JSON.parse(text));
		return result.success ? result.data : undefined;
	} catch {
		return undefined;
	}
}
