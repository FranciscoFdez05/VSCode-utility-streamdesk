// Genera los iconos estaticos del plugin y de la extension. Ejecutar con: npm run icons
import { Resvg } from "@resvg/resvg-js";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

// Node 22.18 o superior lee TypeScript directamente.
import { createKeySvg, iconShapes } from "../src/ui/icon-shapes.ts";

const rootFolder = path.resolve(import.meta.dirname, "..");
const imagesFolder = path.join(rootFolder, "com.franciscofdez05.vscode-utility-streamdesk.sdPlugin", "imgs");

function writeImage(folder, relativePath, content) {
	const target = path.join(folder, relativePath);
	mkdirSync(path.dirname(target), { recursive: true });
	writeFileSync(target, content);
}

function renderPng(svg, width) {
	return new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng();
}

// Marca del proyecto: dos corchetes angulares alrededor de una rejilla de teclas.
const markStrokes = `<g fill="none" stroke="#ffffff" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"><path d="M84 72 L36 128 L84 184"/><path d="M172 72 L220 128 L172 184"/></g>`;
const markKeys = `<g fill="#4ea1ff"><rect x="100" y="100" width="24" height="24" rx="6"/><rect x="132" y="100" width="24" height="24" rx="6"/><rect x="100" y="132" width="24" height="24" rx="6"/></g><rect x="132" y="132" width="24" height="24" rx="6" fill="#3fb950"/>`;
const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="48" fill="#1b1f24"/>${markStrokes}${markKeys}</svg>`;

// Los iconos de la lista de acciones son blancos y sin fondo, como pide la guia de Elgato.
function createListIcon(size, icon) {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">${iconShapes[icon]("#ffffff")}</svg>`;
}

const actionIcons = {
	connection: "connection",
	launch: "launch",
	command: "command",
	shortcut: "shortcut",
	task: "task",
	debug: "debugStart",
	terminal: "terminal",
	git: "gitView",
	status: "problems",
	window: "windowNext",
	assistant: "assistant",
	web: "web",
	folder: "folder",
	dial: "tabs"
};

rmSync(imagesFolder, { recursive: true, force: true });
writeImage(rootFolder, "assets/logo.svg", markSvg);
writeImage(rootFolder, "vscode-extension/icon.png", renderPng(markSvg, 256));
writeImage(imagesFolder, "plugin/icon.png", renderPng(markSvg, 256));
writeImage(imagesFolder, "plugin/icon@2x.png", renderPng(markSvg, 512));
writeImage(imagesFolder, "plugin/category.svg", createListIcon(28, "connection"));
for (const [actionName, icon] of Object.entries(actionIcons)) {
	writeImage(imagesFolder, `actions/${actionName}/icon.svg`, createListIcon(20, icon));
	writeImage(imagesFolder, `actions/${actionName}/key.svg`, createKeySvg(icon, "normal"));
}

// Imagen de los README: teclas de ejemplo con el mismo dibujo que usa el plugin.
const previewKeys = [
	["connection", "success", "mi-web"],
	["gitView", "warning", "main\n4 cambios"],
	["problems", "error", "2 err\n1 aviso"],
	["taskRunning", "active", "build"],
	["taskSuccess", "success", "test"],
	["debugContinue", "active", "Continuar"],
	["terminal", "normal", "npm start"],
	["unsaved", "warning", "3 sin\nguardar"],
	["commandPalette", "normal", "Paleta"],
	["windowNext", "normal", "mi-api"],
	["launch", "normal", "Abrir\nVS Code"],
	["assistant", "normal", "Claude"],
	["web", "normal", "github.com"],
	["folder", "normal", "Carpeta\nproyecto"],
	["terminalAdmin", "normal", "Terminal\nadmin"]
];
const [keySize, gap, columns] = [144, 24, 5];
const previewWidth = columns * keySize + (columns + 1) * gap;
const previewHeight = (previewKeys.length / columns) * (keySize + gap) + gap;
const previewBody = previewKeys.map(([icon, tone, text], index) => {
	const x = gap + (index % columns) * (keySize + gap);
	const y = gap + Math.floor(index / columns) * (keySize + gap);
	const lines = text.split("\n");
	const labels = lines.map((line, row) => `<text x="72" y="${132 - (lines.length - 1 - row) * 24}" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="21" fill="#ffffff">${line}</text>`);
	return `<svg x="${x}" y="${y}" width="${keySize}" height="${keySize}"><clipPath id="key${index}"><rect width="144" height="144" rx="20"/></clipPath><g clip-path="url(#key${index})">${createKeySvg(icon, tone)}${labels.join("")}</g></svg>`;
});
const previewSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${previewWidth}" height="${previewHeight}"><rect width="100%" height="100%" rx="28" fill="#0d1014"/>${previewBody.join("")}</svg>`;
writeImage(rootFolder, "assets/preview.png", renderPng(previewSvg, previewWidth));
