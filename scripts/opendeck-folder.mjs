import path from "node:path";

// Devuelve las carpetas donde OpenDeck puede guardar su configuracion, la mas probable primero.
export function listOpenDeckFolders(platform, environment, homeDirectory) {
	if (platform === "win32") {
		return [path.join(environment.APPDATA ?? path.join(homeDirectory, "AppData", "Roaming"), "opendeck")];
	}
	return [
		path.join(environment.XDG_CONFIG_HOME || path.join(homeDirectory, ".config"), "opendeck"),
		path.join(homeDirectory, ".var", "app", "me.amankhanna.opendeck", "config", "opendeck")
	];
}
