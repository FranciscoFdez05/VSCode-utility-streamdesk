import streamDeck, {
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type SendToPluginEvent,
	SingletonAction,
	type WillAppearEvent,
	type WillDisappearEvent
} from "@elgato/streamdeck";
import type { JsonObject, JsonValue } from "@elgato/utils";

import type { RequestBody, WindowState } from "../bridge/protocol.js";
import type { BridgeHub } from "../core/bridge-hub.js";
import { focusedTarget, type RegisteredWindow } from "../core/window-registry.js";
import { createKeyImage, errorTexts, type KeyView, unavailabilityTexts } from "../ui/key-view.js";
import type { IconName } from "../ui/icon-shapes.js";

export type TargetSettings = { window?: string };

export type SelectItem = { value: string; label: string };

type VisibleKey<TSettings extends JsonObject> = {
	action: KeyAction<TSettings>;
	settings: TSettings;
	image?: string;
	title?: string;
	message?: string;
	messageTimer?: NodeJS.Timeout;
	isBusy: boolean;
};

const messageMs = 2500;

// Base de todas las teclas: dibuja el estado de la ventana elegida y envia la peticion al pulsar.
export abstract class BridgeAction<TSettings extends TargetSettings & JsonObject> extends SingletonAction<TSettings> {
	private readonly keys = new Map<string, VisibleKey<TSettings>>();

	constructor(protected readonly hub: BridgeHub) {
		super();
		hub.onChange(() => this.keys.forEach((key) => this.render(key)));
	}

	// Icono cuando no hay ventana disponible.
	protected abstract getIcon(settings: TSettings): IconName;
	protected abstract getView(settings: TSettings, state: WindowState): KeyView;
	// Peticion que envia la tecla, o undefined si no tiene nada configurado.
	protected abstract getRequest(settings: TSettings, state: WindowState): RequestBody | undefined;

	// Las acciones sin estado propio confirman con la marca de verificacion.
	protected get showsOk(): boolean {
		return false;
	}

	// Donde esta la pregunta que hay que responder.
	protected getWaitingText(_settings: TSettings): string {
		return "Confirma\nen VS Code";
	}

	protected getOfflineView(settings: TSettings): KeyView | undefined {
		const target = this.hub.resolve(settings.window);
		return "problem" in target ? { icon: this.getIcon(settings), tone: "idle", text: unavailabilityTexts[target.problem] } : undefined;
	}

	protected getTargetWindow(settings: TSettings): RegisteredWindow | undefined {
		const target = this.hub.resolve(settings.window);
		return "window" in target ? target.window : undefined;
	}

	override onWillAppear(ev: WillAppearEvent<TSettings>): void {
		if (ev.action.isKey()) {
			const key: VisibleKey<TSettings> = { action: ev.action, settings: ev.payload.settings, isBusy: false };
			this.keys.set(ev.action.id, key);
			this.render(key);
		}
	}

	override onWillDisappear(ev: WillDisappearEvent<TSettings>): void {
		clearTimeout(this.keys.get(ev.action.id)?.messageTimer);
		this.keys.delete(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<TSettings>): void {
		const key = this.keys.get(ev.action.id);
		if (key) {
			key.settings = ev.payload.settings;
			this.render(key);
		}
	}

	override async onKeyDown(ev: KeyDownEvent<TSettings>): Promise<void> {
		const settings = ev.payload.settings;
		const key = this.getKey(ev);
		const window = this.getTargetWindow(settings);
		if (!window) {
			await ev.action.showAlert();
			return;
		}
		const request = this.getRequest(settings, window.state);
		if (!request) {
			await this.fail(key, errorTexts.invalid);
			return;
		}
		if (key.isBusy) {
			return;
		}
		key.isBusy = true;
		const result = await this.hub.request(this.getRequestWindowId(window, settings), request, () => this.showMessage(key, this.getWaitingText(settings)));
		key.isBusy = false;
		if (result.error) {
			await this.fail(key, errorTexts[result.error]);
			return;
		}
		this.clearMessage(key);
		if (this.showsOk) {
			await ev.action.showOk();
		}
	}

	// En una multiaccion la tecla no siempre es visible.
	protected getKey(ev: KeyDownEvent<TSettings>): VisibleKey<TSettings> {
		return this.keys.get(ev.action.id) ?? { action: ev.action, settings: ev.payload.settings, isBusy: false };
	}

	override async onSendToPlugin(ev: SendToPluginEvent<JsonValue, TSettings>): Promise<void> {
		const payload = ev.payload;
		if (typeof payload !== "object" || payload === null || Array.isArray(payload) || typeof payload.event !== "string") {
			return;
		}
		const settings = this.keys.get(ev.action.id)?.settings ?? (await ev.action.getSettings());
		const items = payload.event === "getWindows" ? this.listWindows(settings) : await this.getItems(payload.event, settings);
		if (items) {
			await streamDeck.ui.sendToPropertyInspector({ event: payload.event, items });
		}
	}

	// Listas propias de cada accion para su Property Inspector.
	protected async getItems(_event: string, _settings: TSettings): Promise<SelectItem[] | undefined> {
		return undefined;
	}

	// Ventana que ejecuta la peticion. Solo cambia en la accion que salta entre ventanas.
	protected getRequestWindowId(target: RegisteredWindow, _settings: TSettings): string {
		return target.id;
	}

	protected listRecentFolders(): SelectItem[] {
		return this.hub.config.recentFolders.map((folder) => ({ value: folder.uri, label: folder.name }));
	}

	private listWindows(settings: TSettings): SelectItem[] {
		const items: SelectItem[] = [{ value: focusedTarget, label: "La enfocada (o la última)" }];
		for (const { state } of this.hub.registry.list()) {
			if (state.folderUri && !items.some((item) => item.value === state.folderUri)) {
				items.push({ value: state.folderUri, label: state.name });
			}
		}
		// La ventana fijada sigue en la lista aunque ahora este cerrada.
		if (settings.window && !items.some((item) => item.value === settings.window)) {
			const name = this.hub.config.recentFolders.find((folder) => folder.uri === settings.window)?.name ?? settings.window;
			items.push({ value: settings.window, label: `${name} (cerrada)` });
		}
		return items;
	}

	private render(key: VisibleKey<TSettings>): void {
		const state = this.getTargetWindow(key.settings)?.state;
		const view = state ? this.getView(key.settings, state) : this.getOfflineView(key.settings);
		if (!view) {
			return;
		}
		const image = createKeyImage(view.icon, view.tone);
		const title = key.message ?? view.text;
		// Solo se envia lo que cambia: en OpenDeck cada envio marca el perfil para guardarse.
		if (image !== key.image) {
			key.image = image;
			void key.action.setImage(image);
		}
		if (title !== key.title) {
			key.title = title;
			void key.action.setTitle(title);
		}
	}

	protected async fail(key: VisibleKey<TSettings>, message: string): Promise<void> {
		this.showMessage(key, message);
		key.messageTimer = setTimeout(() => this.clearMessage(key), messageMs);
		await key.action.showAlert();
	}

	private showMessage(key: VisibleKey<TSettings>, message: string): void {
		clearTimeout(key.messageTimer);
		key.message = message;
		this.render(key);
	}

	private clearMessage(key: VisibleKey<TSettings>): void {
		clearTimeout(key.messageTimer);
		key.message = undefined;
		this.render(key);
	}
}
