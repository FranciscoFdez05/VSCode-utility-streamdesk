// Dibujos en una rejilla de 24 x 24. Los usan las teclas y el script que genera los iconos estaticos,
// por eso este archivo no importa nada ni usa sintaxis que Node no pueda descartar.
type Shape = (color: string) => string;

function line(path: string): Shape {
	return (color) => `<path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function solid(path: string): Shape {
	return (color) => `<path d="${path}" fill="${color}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`;
}

function combine(...shapes: Shape[]): Shape {
	return (color) => shapes.map((shape) => shape(color)).join("");
}

function dot(x: number, y: number, radius: number): Shape {
	return (color) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`;
}

export const iconShapes = {
	connection: combine(line("M7.5 6 2.5 12l5 6M16.5 6l5 6-5 6"), dot(12, 12, 2)),
	launch: line("M12 3v8.5M7 6a8 8 0 1 0 10 0"),
	command: line("M4 6l6 6-6 6M12.5 18H20"),
	shortcut: solid("M13.5 3 5.5 13.5H11L10 21l8.5-11H13z"),
	saveAll: line("M4 4h12l4 4v12H4zM8 4v5h7V4M8 20v-6h8v6"),
	formatDocument: line("M4 5h16M4 10h10M8 15h12M4 20h10"),
	commandPalette: line("M3 5h18v14H3zM7 10l2.5 2L7 14M12 14.5h5"),
	quickOpen: line("M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21"),
	zenMode: line("M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"),
	sidebar: combine(line("M3 5h18v14H3zM9 5v14"), solid("M4 6h4v12H4z")),
	secondarySidebar: combine(line("M3 5h18v14H3zM15 5v14"), solid("M16 6h4v12h-4z")),
	panel: combine(line("M3 5h18v14H3zM3 14h18"), solid("M4 15h16v3H4z")),
	search: line("M3 5h18v14H3zM10.5 8.5a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6M12.7 13.3 15.5 16"),
	findInFiles: line("M4 5h16M4 10h6M4 15h5M15 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M17.7 16.2 21 19.5"),
	goToSymbol: combine(line("M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M15.5 8.5v5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.5 6.9")),
	newFile: line("M6 3h8l4 4v14H6zM12 10v7M8.5 13.5h7"),
	newWindow: line("M3 5h18v14H3zM3 9h18M12 11v6M9 14h6"),
	closeEditor: line("M3 8h18v12H3zM3 8V4h7v4M9.5 11.5l5 5M14.5 11.5l-5 5"),
	reopenEditor: line("M3 8h18v12H3zM3 8V4h7v4M9 14h7M11.5 11.5 9 14l2.5 2.5"),
	splitEditor: line("M3 5h18v14H3zM12 5v14"),
	explorer: line("M8 3h7l5 5v9H8zM8 7H4v14h11v-4"),
	settings: line("M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4"),
	quickChat: line("M4 4h16v12h-9l-5 4.5V16H4zM8 8.5h8M8 12h5"),
	assistant: solid("M11 4l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2zM19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8z"),
	web: line("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"),
	folder: line("M3 5h6l2 3h10v11H3z"),
	task: line("M10 6h11M10 12h11M10 18h11M3 6l1.5 1.5L7.5 4.5M3 12l1.5 1.5 3-3M3 18l1.5 1.5 3-3"),
	taskRunning: line("M12 3a9 9 0 1 0 9 9M12 7v5l3 2"),
	taskSuccess: line("M4 12.5 9.5 18 20 6.5"),
	taskError: line("M6 6l12 12M18 6 6 18"),
	debugStart: solid("M7 4.5 19 12 7 19.5z"),
	debugStop: solid("M6 6h12v12H6z"),
	debugRestart: line("M19 12a7 7 0 1 1-2.2-5.1M19 3.5V8h-4.5"),
	debugContinue: combine(solid("M10 5l9.5 7-9.5 7z"), line("M5 5v14")),
	debugStepOver: combine(line("M4 13a8 8 0 0 1 15-2.5M20 5v6h-6"), dot(12, 18, 2)),
	debugStepInto: combine(line("M12 3v10M7.5 9l4.5 4.5L16.5 9"), dot(12, 19, 2)),
	debugStepOut: combine(line("M12 14V4M7.5 8 12 3.5 16.5 8"), dot(12, 19, 2)),
	terminal: line("M3 4h18v16H3zM7 9l3 3-3 3M12.5 15H17"),
	terminalExternal: line("M12 5H3v15h16v-8M6.5 10l2.5 2.5L6.5 15M12 15.5h3.5M15.5 3H21v5.5M21 3l-7 7"),
	terminalAdmin: line("M12 3l8 3v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6zM8.5 9.5l2.5 2.5-2.5 2.5M13 14.5h3"),
	gitView: combine(line("M7 8v8M17 11c0 4-10 1.5-10 5"), dot(7, 6, 2.2), dot(7, 18, 2.2), dot(17, 9, 2.2)),
	gitCommit: line("M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M2.5 12H8M16 12h5.5"),
	gitPush: line("M12 16V4M7 8.5 12 3.5l5 5M4 20.5h16"),
	gitPull: line("M12 4v12M7 11.5l5 5 5-5M4 20.5h16"),
	gitSync: line("M4 11a8 8 0 0 1 14-4.5M18.5 3v4h-4M20 13a8 8 0 0 1-14 4.5M5.5 21v-4h4"),
	problems: combine(line("M12 4 21.5 20H2.5zM12 10v4"), dot(12, 17, 1.2)),
	unsaved: combine(line("M6 3h8l4 4v14H6z"), dot(12, 14, 3)),
	editor: line("M6 3h8l4 4v14H6zM9 11h6M9 15h6"),
	window: line("M3 5h18v14H3zM3 9h18"),
	windowNext: line("M3 8h11v11H3zM8 8V4h13v11h-7"),
	tabs: line("M3 8h18v12H3zM3 8V4h7v4M14 4v4"),
	zoom: line("M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21M7.5 10.5h6M10.5 7.5v6")
} satisfies Record<string, Shape>;

export type IconName = keyof typeof iconShapes;

export const palette = {
	background: "#1b1f24",
	normal: "#ffffff",
	idle: "#737a85",
	active: "#4ea1ff",
	success: "#3fb950",
	warning: "#e3a62f",
	error: "#f85149"
};

export type Tone = Exclude<keyof typeof palette, "background">;

// Tecla de 144 x 144. La mitad inferior queda libre para dos lineas de titulo.
export function createKeySvg(icon: IconName, tone: Tone): string {
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">`,
		`<rect width="144" height="144" fill="${palette.background}"/>`,
		`<g transform="translate(39 12) scale(2.75)">${iconShapes[icon](palette[tone])}</g>`,
		`</svg>`
	].join("");
}
