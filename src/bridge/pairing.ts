// Codigo de emparejamiento y prueba HMAC. El codigo nunca se envia por el socket.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { protocolVersion } from "./protocol.js";

// Base32 de Crockford: sin I, L, O ni U, para que no se confundan al copiar a mano.
const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const codeLength = 26;

export type ProofRole = "client" | "server";

export function createPairingCode(): string {
	const bits = [...randomBytes(16)].map((byte) => byte.toString(2).padStart(8, "0")).join("").padEnd(codeLength * 5, "0");
	return Array.from({ length: codeLength }, (_, index) => alphabet[parseInt(bits.slice(index * 5, index * 5 + 5), 2)]).join("");
}

// Acepta minusculas, espacios y guiones. Devuelve undefined si no es un codigo completo.
export function normalizePairingCode(input: string): string | undefined {
	const code = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
	return code.length === codeLength && [...code].every((char) => alphabet.includes(char)) ? code : undefined;
}

export function formatPairingCode(code: string): string {
	return code.match(/.{1,5}/g)?.join("-") ?? code;
}

export function createNonce(): string {
	return randomBytes(16).toString("base64url");
}

// El puerto entra en la prueba: asi un proceso que ocupe otro puerto del rango
// no puede reenviar la conversacion al plugin verdadero.
export function createProof(code: string, role: ProofRole, port: number, serverNonce: string, clientNonce: string): string {
	return createHmac("sha256", code)
		.update(JSON.stringify([protocolVersion, role, port, serverNonce, clientNonce]))
		.digest("base64url");
}

export function isSameProof(expected: string, received: string): boolean {
	const expectedBytes = Buffer.from(expected);
	const receivedBytes = Buffer.from(received);
	return expectedBytes.length === receivedBytes.length && timingSafeEqual(expectedBytes, receivedBytes);
}
