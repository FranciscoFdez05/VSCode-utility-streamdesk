import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { pluginFolder } from "./fake-opendeck.js";

type Manifest = {
	OS: { Platform: string }[];
	CodePath: string;
	Actions: { PropertyInspectorPath: string }[];
};

function readJson<T>(fileName: string): T {
	return JSON.parse(readFileSync(path.join(pluginFolder, fileName), "utf8")) as T;
}

describe("manifest", () => {
	it("declara Windows en el archivo que valida Elgato", () => {
		expect(readJson<Manifest>("manifest.json").OS.map((os) => os.Platform)).toEqual(["windows"]);
	});

	it("declara Linux al fusionarlo como hace OpenDeck", () => {
		const merged = { ...readJson<Manifest>("manifest.json"), ...readJson<Partial<Manifest>>("manifest.linux.json") };
		expect(merged.OS.map((os) => os.Platform)).toEqual(["linux"]);
		expect(merged.CodePath).toBe("bin/plugin.js");
	});

	it("apunta a Property Inspectors que existen y no cargan nada de internet", () => {
		for (const item of readJson<Manifest>("manifest.json").Actions) {
			const filePath = path.join(pluginFolder, item.PropertyInspectorPath);
			expect(existsSync(filePath)).toBe(true);
			expect(readFileSync(filePath, "utf8")).not.toMatch(/(src|href)="https?:/);
		}
	});
});
