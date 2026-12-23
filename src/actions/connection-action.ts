import streamDeck, { action, type KeyDownEvent, type SendToPluginEvent } from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";

import { formatPairingCode } from "../bridge/pairing.js";
import type { RequestBody, WindowState } from "../bridge/protocol.js";
import { basePortSchema } from "../core/config-store.js";
import type { IconName } from "../ui/icon-shapes.js";
import { type KeyView, wrapText } from "../ui/key-view.js";
import { BridgeAction, type TargetSettings } from "./bridge-action.js";

@action({ UUID: "com.franciscofdez05.vscode-utility-streamdesk.connection" })
export class ConnectionAction extends BridgeAction<TargetSettings> {
	protected override getIcon(): IconName {
		return "connection";
	}

	protected override getView(_settings: TargetSettings, state: WindowState): KeyView {
		return { icon: "connection", tone: "success", text: wrapText(state.name) };
	}

	protected override getRequest(): RequestBody | undefined {
		return undefined;
	}

	override async onKeyDown(ev: KeyDownEvent<TargetSettings>): Promise<void> {
		await (this.getTargetWindow(ev.payload.settings) ? ev.action.showOk() : ev.action.showAlert());
	}

	override async onSendToPlugin(ev: SendToPluginEvent<JsonValue, TargetSettings>): Promise<void> {
		const payload = ev.payload;
		if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
			return;
		}
		switch (payload.type) {
			case "getStatus":
				await this.sendStatus();
				return;
			case "getPairingCode":
				await this.sendPairingCode();
				return;
			case "regeneratePairingCode":
				this.hub.regeneratePairingCode();
				await this.sendPairingCode();
				return;
			case "setBasePort": {
				const port = basePortSchema.safeParse(payload.port);
				if (port.success) {
					await this.hub.changePort(port.data);
				}
				await this.sendStatus();
				return;
			}
			default:
				await super.onSendToPlugin(ev);
		}
	}

	private async sendPairingCode(): Promise<void> {
		await streamDeck.ui.sendToPropertyInspector({ type: "pairingCode", code: formatPairingCode(this.hub.config.pairingCode) });
	}

	private async sendStatus(): Promise<void> {
		await streamDeck.ui.sendToPropertyInspector({
			type: "status",
			basePort: this.hub.config.basePort,
			port: this.hub.port ?? null,
			windows: this.hub.registry.list().map((window) => window.state.name),
			environment: `${process.platform}, app ${streamDeck.info.application.version}, Node ${process.versions.node}`
		});
	}
}
