import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import url from "node:url";

const isWatching = !!process.env.ROLLUP_WATCH;
const pluginFolder = "com.franciscofdez05.vscode-utility-streamdesk.sdPlugin";

// Carpeta del paquete npm al que pertenece un modulo, o undefined si es codigo del proyecto.
function findPackageFolder(moduleId) {
	const file = moduleId.replace(/^\0/, "").replace(/\?.*$/, "");
	if (!file.includes("node_modules")) {
		return undefined;
	}
	let folder = path.dirname(file);
	// Algunos paquetes llevan dentro otros package.json sin nombre ni version.
	while (!existsSync(path.join(folder, "package.json")) || !JSON.parse(readFileSync(path.join(folder, "package.json"), "utf8")).version) {
		folder = path.dirname(folder);
	}
	return folder;
}

// Deja junto al programa la licencia del proyecto y las de las dependencias que van dentro.
function emitLicenses(extraFiles = []) {
	return {
		name: "emit-licenses",
		generateBundle(_options, bundle) {
			const moduleIds = Object.values(bundle).flatMap((item) => Object.keys(item.modules ?? {}));
			const folders = [...new Set(moduleIds.map(findPackageFolder).filter(Boolean))].sort();
			const notices = folders.map((folder) => {
				const { name, version, license } = JSON.parse(readFileSync(path.join(folder, "package.json"), "utf8"));
				const licenseFile = readdirSync(folder).find((file) => /^licen[sc]e/i.test(file));
				if (!licenseFile) {
					this.error(`${name} no trae el texto de su licencia`);
				}
				return `${name} ${version}\nSPDX-License-Identifier: ${license}\n\n${readFileSync(path.join(folder, licenseFile), "utf8").trim()}`;
			});
			notices.push(...extraFiles.map((file) => readFileSync(file, "utf8").trim()));
			const source = `${notices.join(`\n\n${"-".repeat(40)}\n\n`)}\n`.replaceAll("\r\n", "\n");
			this.emitFile({ type: "asset", fileName: "THIRD-PARTY-NOTICES.txt", source });
			this.emitFile({ type: "asset", fileName: "LICENSE", source: readFileSync("LICENSE", "utf8") });
		}
	};
}

const pluginConfig = {
	input: "src/plugin.ts",
	output: {
		file: `${pluginFolder}/bin/plugin.js`,
		format: "es",
		sourcemap: isWatching,
		sourcemapPathTransform: (relativeSourcePath, sourcemapPath) =>
			url.pathToFileURL(path.resolve(path.dirname(sourcemapPath), relativeSourcePath)).href
	},
	plugins: [
		{
			name: "watch-externals",
			buildStart() {
				this.addWatchFile(`${pluginFolder}/manifest.json`);
			}
		},
		typescript({ mapRoot: isWatching ? "./" : undefined, include: ["src/**/*.ts"], noEmitOnError: true }),
		nodeResolve({ browser: false, exportConditions: ["node"], preferBuiltins: true }),
		commonjs(),
		!isWatching && terser(),
		emitLicenses([`${pluginFolder}/ui/vendor/LICENSES.txt`]),
		{
			name: "emit-module-package-file",
			generateBundle() {
				this.emitFile({ fileName: "package.json", source: `{ "type": "module" }`, type: "asset" });
			}
		}
	]
};

// La extension se empaqueta en CommonJS, con sus dependencias dentro.
function createExtensionConfig(input, file) {
	return {
		input,
		external: ["vscode"],
		output: { file, format: "cjs", sourcemap: isWatching, inlineDynamicImports: true },
		plugins: [
			typescript({ include: ["src/**/*.ts", "vscode-extension/**/*.ts"], noEmitOnError: true }),
			nodeResolve({ browser: false, exportConditions: ["node"], preferBuiltins: true }),
			commonjs(),
			!isWatching && terser(),
			emitLicenses()
		],
		onwarn(warning, warn) {
			// Avisos conocidos de zod, sin efecto en el resultado.
			if (!["INVALID_ANNOTATION", "CIRCULAR_DEPENDENCY"].includes(warning.code)) {
				warn(warning);
			}
		}
	};
}

export default [
	pluginConfig,
	createExtensionConfig("vscode-extension/src/extension.ts", "vscode-extension/dist/extension.js"),
	createExtensionConfig("vscode-extension/tests/suite.ts", "vscode-extension/dist/tests/suite.js")
];
