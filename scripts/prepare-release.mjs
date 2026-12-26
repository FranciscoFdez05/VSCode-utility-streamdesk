// Reune en dist/release los archivos de la release, con la version en el nombre, sus hashes y la descripcion.
// Uso: npm run pack && npm run release:files
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const rootFolder = path.resolve(import.meta.dirname, "..");
const distFolder = path.join(rootFolder, "dist");
const releaseFolder = path.join(distFolder, "release");
const { version } = JSON.parse(readFileSync(path.join(rootFolder, "package.json"), "utf8"));

const files = {
	"com.franciscofdez05.vscode-utility-streamdesk.streamDeckPlugin": `VSCode-utility-streamdesk-${version}.streamDeckPlugin`,
	"vscode-utility-streamdesk.vsix": `VSCode-utility-streamdesk-${version}.vsix`
};

// La descripcion es el apartado de esta version en el CHANGELOG.
const changelog = readFileSync(path.join(rootFolder, "vscode-extension", "CHANGELOG.md"), "utf8").replaceAll("\r\n", "\n");
const section = changelog.split(/^## /m).find((part) => part.startsWith(`${version}\n`));
const notes = section?.slice(version.length).trim();
if (!notes) {
	throw new Error(`Falta la version ${version} en vscode-extension/CHANGELOG.md`);
}

rmSync(releaseFolder, { recursive: true, force: true });
mkdirSync(releaseFolder, { recursive: true });
const hashes = Object.entries(files).map(([source, target]) => {
	copyFileSync(path.join(distFolder, source), path.join(releaseFolder, target));
	return `${createHash("sha256").update(readFileSync(path.join(releaseFolder, target))).digest("hex")}  ${target}\n`;
});
writeFileSync(path.join(releaseFolder, "SHA256SUMS"), hashes.join(""));
// Fuera de dist/release: no se publica como archivo.
writeFileSync(path.join(distFolder, "release-notes.md"), `${notes}\n`);
console.log(hashes.join(""));
