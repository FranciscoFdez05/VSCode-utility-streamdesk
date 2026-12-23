import { describe, expect, it } from "vitest";

import { createNonce, createPairingCode, createProof, formatPairingCode, isSameProof, normalizePairingCode } from "../src/bridge/pairing.js";
import { parseMessage, requestSchema, windowStateSchema } from "../src/bridge/protocol.js";
import { createState } from "./helpers.js";

describe("codigo de emparejamiento", () => {
	it("sobrevive a mostrarse y volver a escribirse", () => {
		const code = createPairingCode();
		expect(code).toHaveLength(26);
		expect(normalizePairingCode(` ${formatPairingCode(code).toLowerCase()} `)).toBe(code);
		expect(createPairingCode()).not.toBe(code);
	});

	it("corrige las letras que se confunden y rechaza codigos incompletos", () => {
		expect(normalizePairingCode("O".repeat(13) + "l".repeat(13))).toBe("0".repeat(13) + "1".repeat(13));
		expect(normalizePairingCode("ABC")).toBeUndefined();
		expect(normalizePairingCode("U".repeat(26))).toBeUndefined();
	});

	it("la prueba cambia con el papel, el puerto y los numeros de un solo uso", () => {
		const code = createPairingCode();
		const [serverNonce, clientNonce] = [createNonce(), createNonce()];
		const proof = createProof(code, "client", 1, serverNonce, clientNonce);
		expect(isSameProof(proof, createProof(code, "client", 1, serverNonce, clientNonce))).toBe(true);
		for (const other of [
			createProof(code, "server", 1, serverNonce, clientNonce),
			createProof(code, "client", 2, serverNonce, clientNonce),
			createProof(code, "client", 1, createNonce(), clientNonce),
			createProof(createPairingCode(), "client", 1, serverNonce, clientNonce)
		]) {
			expect(isSameProof(proof, other)).toBe(false);
		}
	});
});

describe("esquemas", () => {
	const parseRequest = (body: object): unknown => parseMessage(requestSchema, JSON.stringify({ type: "request", id: "1", body }));

	it("acepta peticiones validas", () => {
		expect(parseRequest({ action: "executeCommand", command: "git.push", args: [{ a: [1] }] })).toBeDefined();
		expect(parseMessage(windowStateSchema, JSON.stringify(createState()))).toBeDefined();
	});

	it.each([
		["accion desconocida", { action: "eval", code: "1" }],
		["campo de mas", { action: "listTasks", extra: 1 }],
		["texto de terminal con salto de linea", { action: "runTerminalCommand", text: "npm test\nrm -rf x" }],
		["texto de terminal con escape", { action: "runTerminalCommand", text: "\u001b[2J" }],
		["carpeta con otro esquema", { action: "openFolder", uri: "https://example.com" }],
		["demasiadas repeticiones", { action: "executeCommand", command: "a.b", repeat: 1000 }]
	])("rechaza: %s", (_name, body) => {
		expect(parseRequest(body)).toBeUndefined();
	});

	it("rechaza texto que no es JSON", () => {
		expect(parseMessage(requestSchema, "{")).toBeUndefined();
	});
});
