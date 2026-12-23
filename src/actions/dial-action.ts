import {
	action,
	type DialAction as Dial,
	type DialDownEvent,
	type DialRotateEvent,
	type DidReceiveSettingsEvent,
	SingletonAction,
	type WillAppearEvent,
	type WillDisappearEvent
} from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import type { BridgeHub } from "../core/bridge-hub.js";
import { createKeyImage, unavailabilityTexts } from "../ui/key-view.js";

type DialSettings = JsonObject & { mode?: string };

const dialModes = {
	tabs: { title: "Pestañas", forward: "workbench.action.nextEditor", back: "workbench.action.previousEditor", press: "workbench.action.showAllEditors", icon: "tabs" },
	zoom: { title: "Zoom", forward: "workbench.action.zoomIn", back: "workbench.action.zoomOut", press: "workbench.action.zoomReset", icon: "zoom" }
} as const;

const maxSteps = 10;

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.dial" })
export class DialAction extends SingletonAction<DialSettings> {
	private readonly dials = new Map<string, { action: Dial<DialSettings>; settings: DialSettings; lastFeedback: string }>();

	constructor(private readonly hub: BridgeHub) {
		super();
		hub.onChange(() => [...this.dials.keys()].forEach((id) => this.render(id)));
	}

	override onWillAppear(ev: WillAppearEvent<DialSettings>): void {
		if (ev.action.isDial()) {
			this.dials.set(ev.action.id, { action: ev.action, settings: ev.payload.settings, lastFeedback: "" });
			this.render(ev.action.id);
		}
	}

	override onWillDisappear(ev: WillDisappearEvent<DialSettings>): void {
		this.dials.delete(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<DialSettings>): void {
		const dial = this.dials.get(ev.action.id);
		if (dial) {
			dial.settings = ev.payload.settings;
			this.render(ev.action.id);
		}
	}

	override async onDialRotate(ev: DialRotateEvent<DialSettings>): Promise<void> {
		const mode = getMode(ev.payload.settings);
		const steps = Math.min(Math.abs(ev.payload.ticks), maxSteps);
		if (steps > 0) {
			await this.execute(ev.action, ev.payload.ticks > 0 ? mode.forward : mode.back, steps);
		}
	}

	override async onDialDown(ev: DialDownEvent<DialSettings>): Promise<void> {
		await this.execute(ev.action, getMode(ev.payload.settings).press, 1);
	}

	private async execute(dial: Dial<DialSettings>, command: string, repeat: number): Promise<void> {
		const target = this.hub.resolve(undefined);
		const result = "window" in target ? await this.hub.request(target.window.id, { action: "executeCommand", command, repeat }) : { error: "disconnected" };
		if (result.error) {
			await dial.showAlert();
		}
	}

	private render(id: string): void {
		const dial = this.dials.get(id);
		if (!dial) {
			return;
		}
		const mode = getMode(dial.settings);
		const target = this.hub.resolve(undefined);
		const value = "window" in target ? target.window.state.name : unavailabilityTexts[target.problem].replace("\n", " ");
		const feedback = { title: mode.title, icon: createKeyImage(mode.icon, "window" in target ? "normal" : "idle"), value };
		const serialized = JSON.stringify(feedback);
		if (serialized !== dial.lastFeedback) {
			dial.lastFeedback = serialized;
			void dial.action.setFeedback(feedback);
		}
	}
}

function getMode(settings: DialSettings): (typeof dialModes)[keyof typeof dialModes] {
	return settings.mode === "zoom" ? dialModes.zoom : dialModes.tabs;
}
