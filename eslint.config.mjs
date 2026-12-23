import typescriptEslint from "typescript-eslint";

export default typescriptEslint.config(
	{
		ignores: ["**/node_modules/**", "**/dist/**", "**/*.sdPlugin/bin/**", "**/ui/vendor/**", "**/.vscode-test/**"]
	},
	...typescriptEslint.configs.recommended,
	{
		files: ["**/*.ts"],
		languageOptions: {
			parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }
		},
		rules: {
			"@typescript-eslint/no-floating-promises": "error",
			"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
			"@typescript-eslint/naming-convention": [
				"error",
				{ selector: "default", format: ["camelCase"], leadingUnderscore: "allow" },
				{ selector: "import", format: ["camelCase", "PascalCase"] },
				{ selector: "typeLike", format: ["PascalCase"] },
				// Nombres impuestos por terceros: el decorador del SDK, el manifest y las variables de entorno.
				{ selector: ["objectLiteralProperty", "typeProperty"], filter: { regex: "^(UUID|OS|Platform|CodePath|Actions|PropertyInspectorPath|[A-Z_]+)$", match: true }, format: null },
				{ selector: ["objectLiteralProperty", "objectLiteralMethod"], modifiers: ["requiresQuotes"], format: null }
			]
		}
	}
);
