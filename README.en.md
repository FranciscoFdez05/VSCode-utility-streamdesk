<p align="center">
	<a href="README.md"><img src="https://img.shields.io/badge/README-Espa%C3%B1ol-4EA1FF" alt="Leer en español" /></a> · <b>English</b>
</p>

<p align="center">
	<img src="assets/logo.svg" alt="Logo of VSCode Utility Streamdesk" width="140" />
</p>

<h1 align="center">VSCode-utility-streamdesk</h1>

<p align="center">
	<img src="https://img.shields.io/badge/version-0.4.0-4EA1FF" alt="Version 0.4.0" />
	<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4" alt="Windows 10 and 11" />
	<img src="https://img.shields.io/badge/Linux-with%20OpenDeck-FCC624" alt="Linux with OpenDeck" />
	<img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" />
</p>

Control and monitor Visual Studio Code from a Stream Deck, with the official Elgato software or with [OpenDeck](https://github.com/nekename/OpenDeck).

Keys show the real state of VS Code, and everything stays on your computer.

<p align="center">
	<img src="assets/preview.png" alt="Sample keys: connection, Git, errors, tasks, debugging, terminal, unsaved files, palette, windows, open VS Code, AI, web page, folder and administrator terminal" width="700" />
</p>

## ✨ Features ✨

| Action | What it does | What it shows |
| --- | --- | --- |
| Conexión (connection) | Pairs the plugin with VS Code | The connected window |
| Abrir VS Code (open VS Code) | Opens it even when closed. If it is already open, opens another window or, if you choose so, brings it to the front. Also opens a recent folder | Its icon or the folder |
| Ejecutar comando (command) | Runs any command, with arguments if you want | The text you choose |
| Atajo (shortcut) | VS Code search, palette, find text, new file or window, save all, tabs, side bars and more | Its icon |
| Tarea (task) | Runs a task from the folder | Running, succeeded or failed |
| Depuración (debug) | Start, stop, restart, continue and step | Whether there is a session and it is paused |
| Terminal | Opens a terminal in the project folder: in VS Code, external or as administrator. Also runs a fixed command | Its text |
| Git | Commit, push, pull and sync | Branch and number of changes |
| Estado (status) | Opens problems, saves all or finds a file | Errors and warnings, unsaved files, or file and language |
| Ventanas (windows) | Switches window or opens a recent folder | The name |
| IA (AI) | Opens Claude, ChatGPT, Copilot or Gemini, in a tab next to your chats, in the side bar or on the web | The assistant and where it opens |
| Página web (web page) | Opens an address in the browser or inside VS Code | The page |
| Carpeta (folder) | Opens the project folder, or the active file's, in your file manager | Its icon |
| Dial | Switches tab or zoom | The window |

- Works with several windows: each key follows the focused one, or the one you pin.
- Changes arrive immediately, without polling.
- When something fails, the key says what.
- No telemetry.

It is made of two parts that talk to each other: a Stream Deck plugin and a VS Code extension.

## 🖥 Requirements

VS Code 1.100 or later, and one of these combinations:

| System | Program | Extra requirement |
| --- | --- | --- |
| Windows 10 or 11 | Elgato Stream Deck 7.1 or later | None: it ships its own Node.js |
| Windows 10 or 11 | OpenDeck (checked against the 2.14.3 source) | [Node.js](https://nodejs.org) 20.5.1 or later, in the PATH |
| Linux | OpenDeck (checked against the 2.14.3 source) | [Node.js](https://nodejs.org) 20.5.1 or later, in the PATH |

## 📦 Installation guide ⚙

You need both parts. Download them from the [latest release](https://github.com/FranciscoFdez05/VSCode-utility-streamdesk/releases/latest):

| Part | File |
| --- | --- |
| Plugin | `.streamDeckPlugin` |
| VS Code extension | `.vsix` |

`SHA256SUMS` lets you verify the downloads. Changes are listed in the [CHANGELOG](vscode-extension/CHANGELOG.md) (in Spanish).

### Plugin

- **Elgato Stream Deck:** double-click the `.streamDeckPlugin` and confirm the installation.
- **OpenDeck, on Windows or Linux:** in **Plugins**, install the `.streamDeckPlugin` from file. With the Flatpak, Node.js must be installed on the system.

### VS Code extension

1. In the palette (`Ctrl+Shift+P`), choose **Extensions: Install from VSIX...** and open the `.vsix`.
2. In the Stream Deck program, drag **Conexión** onto a key. In its settings, press **Mostrar y copiar** (show and copy).
3. In the VS Code palette, run **Stream Deck: Emparejar** (pair) and paste the code.

You pair only once: it covers every window, and both Elgato and OpenDeck.

When updating, install both parts together: an older extension does not understand the new actions.

### Installing from source

Requires Node.js 22.18 or later. These installers build both parts, put the plugin in place and explain how to install the extension:

| System | Steps |
| --- | --- |
| Windows with Elgato | Double-click `instalar.cmd` and type `1` |
| Windows with OpenDeck | Quit OpenDeck from the tray, double-click `instalar.cmd` and type `2` |
| Linux with OpenDeck | Quit OpenDeck and run `sh instalar.sh` |

To build by hand:

```bash
npm ci
npm run pack
```

Both packages are written to `dist/`.

## 📋 Usage guide 🕹

1. Drag an action onto a key and choose what it does in its settings.
2. In **Ventana** (window), keep the focused one or pin one. If another program is in front when you press, the last focused window is used.
3. The first time a key runs a task, a terminal command or a command outside your list, VS Code asks: allow once, always or deny.

| VS Code setting | What it is for |
| --- | --- |
| `vscodeUtilityStreamdesk.allowedCommands` | Commands that run without asking |
| `vscodeUtilityStreamdesk.confirmGitOperations` | Git operations that always ask. By default, commit and push |
| `vscodeUtilityStreamdesk.fileManager` | Program that opens folders. Empty, it uses the system default |
| `vscodeUtilityStreamdesk.basePort` | First port. It must match the one in the **Conexión** action |

Commit uses the message written in the Git panel. With nothing staged it includes every change, and the confirmation says so.

### Security

The plugin listens only on `127.0.0.1`. This is the threat model:

| Situation | What happens |
| --- | --- |
| A website tries to connect | Rejected: browsers send `Origin`, and none is accepted |
| Another program tries to connect without the code | The connection is closed without processing anything else. Size, time and attempts are limited |
| Another program takes the port and poses as the plugin | It does not get the code, which is never sent. The extension demands a proof and does not obey |
| The code leaks | Whoever has it can connect from your computer, but the allowed list and the confirmations still apply. Press **Generar otro** (generate another) to revoke it |
| A repository tries to widen your permissions | It cannot: those settings are read only from your user. And in an untrusted folder, tasks, terminal, debugging and Git do not run |
| Malware running as your own user | **This does not protect you from it.** It can read the plugin's code, stored unencrypted in `%APPDATA%\vscode-utility-streamdesk` or `~/.config/vscode-utility-streamdesk` |

- In VS Code, the code is kept in its secret storage.
- **Stream Deck: Olvidar permisos concedidos** clears every "always".
- **Stream Deck: Mostrar registro** shows what has run. It stores no arguments, texts or paths.
- The connection is not encrypted. An administrator of the computer could read the state that is sent.
- Do not type passwords into a key: the Stream Deck program stores its settings unencrypted.

### Limitations

- **Remote (SSH, WSL and containers):** the extension runs on your computer. It does not show the branch or changes, because the Git extension is on the other side. The rest is untested.
- **Dials:** on OpenDeck, checked only against its source. You need a device with dials.
- **Switching windows:** it cannot reach windows without a folder. Windows may only flash the taskbar.
- **Recent folders:** the ones you have opened with the extension connected. With VS Code closed, use **Abrir VS Code**.
- **Tasks:** without an exit code, as when stopped by hand, the key goes back to normal.
- **AI:** opening it in VS Code needs each assistant's official extension. Without it, the key says `Falta la extension`.
- **Administrator terminal:** on Windows you confirm it in the system prompt. On Linux it opens inside VS Code with `sudo`.
- The interface is only in Spanish.

### Differences between the two programs

| Topic | Elgato Stream Deck | OpenDeck |
| --- | --- | --- |
| Node.js | Ships its own | Uses the system one |
| Linux | Does not exist | Yes |
| Images | No side effects | Each change marks the profile to be saved, so only what changes is sent |

## 🤝 Contributing 🤝

Before sending changes, run `npm run build`, `npm run lint`, `npm test` and `npm run test:extension`. The last one downloads a separate VS Code and does not touch yours. Then go through the [manual test checklist](docs/checklist-pruebas.md) (in Spanish).

## 📜 License

[MIT](LICENSE). It includes [sdpi-components](https://sdpi-components.dev), by Corsair Memory Inc. and contributors. The notices for every dependency ship inside each package, in `THIRD-PARTY-NOTICES.txt`.

Independent project, not affiliated with Microsoft, Elgato or OpenDeck.

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
