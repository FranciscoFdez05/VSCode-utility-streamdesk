import streamDeck from "@elgato/streamdeck";

import { CommandAction, ShortcutAction } from "./actions/command-actions.js";
import { ConnectionAction } from "./actions/connection-action.js";
import { DialAction } from "./actions/dial-action.js";
import { LaunchAction } from "./actions/launch-action.js";
import { AssistantAction, FolderAction, WebAction } from "./actions/open-actions.js";
import { WindowAction } from "./actions/window-action.js";
import { DebugAction, GitAction, StatusAction, TaskAction, TerminalAction } from "./actions/work-actions.js";
import { BridgeHub } from "./core/bridge-hub.js";
import { ConfigStore } from "./core/config-store.js";

// No usar "trace" ni "debug": registrarian los mensajes, incluido el codigo de emparejamiento.
streamDeck.logger.setLevel("info");

const hub = new BridgeHub(new ConfigStore());

streamDeck.actions.registerAction(new ConnectionAction(hub));
streamDeck.actions.registerAction(new LaunchAction(hub));
streamDeck.actions.registerAction(new CommandAction(hub));
streamDeck.actions.registerAction(new ShortcutAction(hub));
streamDeck.actions.registerAction(new TaskAction(hub));
streamDeck.actions.registerAction(new DebugAction(hub));
streamDeck.actions.registerAction(new TerminalAction(hub));
streamDeck.actions.registerAction(new GitAction(hub));
streamDeck.actions.registerAction(new StatusAction(hub));
streamDeck.actions.registerAction(new WindowAction(hub));
streamDeck.actions.registerAction(new AssistantAction(hub));
streamDeck.actions.registerAction(new WebAction(hub));
streamDeck.actions.registerAction(new FolderAction(hub));
streamDeck.actions.registerAction(new DialAction(hub));

await streamDeck.connect();
await hub.start();
streamDeck.logger.info(hub.port ? `Escuchando en 127.0.0.1:${hub.port}` : "Todos los puertos del rango estan ocupados");
