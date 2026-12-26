import type { Unavailability } from "../core/bridge-hub.js";
import type { ErrorCode } from "../bridge/protocol.js";
import { createKeySvg, type IconName, type Tone } from "./icon-shapes.js";

export type KeyView = { icon: IconName; tone: Tone; text: string };

const maxLineLength = 10;

export const unavailabilityTexts: Record<Unavailability, string> = {
	offline: "Sin\nVS Code",
	unpaired: "Sin\nemparejar",
	portBusy: "Puerto\nocupado",
	windowClosed: "Ventana\ncerrada"
};

export const errorTexts: Record<ErrorCode, string> = {
	denied: "Denegado",
	busy: "Responde\nen VS Code",
	untrusted: "Carpeta no\nconfiable",
	notFound: "No existe",
	notInstalled: "Falta la\nextension",
	noFolder: "Sin\ncarpeta",
	noSession: "Sin\ndepuracion",
	noRepository: "Sin\nrepo Git",
	nothingToCommit: "Sin\ncambios",
	alreadyRunning: "Ya esta\nen curso",
	invalid: "Ajustes\nerroneos",
	failed: "Error",
	timeout: "Sin\nrespuesta",
	disconnected: "Sin\nVS Code"
};

export function createKeyImage(icon: IconName, tone: Tone): string {
	return `data:image/svg+xml;base64,${Buffer.from(createKeySvg(icon, tone), "utf8").toString("base64")}`;
}

function shorten(text: string): string {
	return text.length > maxLineLength ? `${text.slice(0, maxLineLength - 1)}…` : text;
}

// Reparte un texto libre en dos lineas como maximo. Corta por palabras si caben; si no, abrevia.
export function wrapText(text: string): string {
	const clean = text.trim();
	if (clean.length <= maxLineLength) {
		return clean;
	}
	const breakIndex = clean.slice(0, maxLineLength + 1).search(/[\s\-_/:.][^\s\-_/:.]*$/);
	if (breakIndex <= 0) {
		return clean.length <= maxLineLength * 2 ? `${clean.slice(0, maxLineLength)}\n${clean.slice(maxLineLength)}` : shorten(clean);
	}
	const keepsSeparator = clean[breakIndex] !== " " && breakIndex + 1 <= maxLineLength;
	const splitIndex = keepsSeparator ? breakIndex + 1 : breakIndex;
	return `${clean.slice(0, splitIndex).trim()}\n${shorten(clean.slice(splitIndex).trim())}`;
}

export function twoLines(first: string, second: string): string {
	return `${shorten(first)}\n${shorten(second)}`;
}
