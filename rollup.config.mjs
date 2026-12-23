import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import path from "node:path";
import url from "node:url";

const isWatching = !!process.env.ROLLUP_WATCH;
const pluginFolder = "com.franciscofdez05.vscode-utility-streamdesk.sdPlugin";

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
			!isWatching && terser()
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
