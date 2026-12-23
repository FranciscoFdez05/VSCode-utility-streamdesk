import type { WindowState } from "../bridge/protocol.js";

export type RegisteredWindow = { id: string; state: WindowState };

// Valor del ajuste "Ventana" cuando la accion sigue a la ventana enfocada.
export const focusedTarget = "focused";

export class WindowRegistry {
	private readonly windows = new Map<string, WindowState>();
	// Identificadores ordenados por foco: el ultimo enfocado va primero.
	private focusOrder: string[] = [];

	update(id: string, state: WindowState): void {
		const wasFocused = this.windows.get(id)?.isFocused ?? false;
		this.windows.set(id, state);
		if (!this.focusOrder.includes(id)) {
			this.focusOrder.push(id);
		}
		if (state.isFocused && !wasFocused) {
			this.focusOrder = [id, ...this.focusOrder.filter((other) => other !== id)];
		}
	}

	remove(id: string): void {
		this.windows.delete(id);
		this.focusOrder = this.focusOrder.filter((other) => other !== id);
	}

	list(): RegisteredWindow[] {
		return [...this.windows].map(([id, state]) => ({ id, state }));
	}

	// Ventana fijada por carpeta o, si no hay ninguna fijada, la enfocada o la ultima que lo estuvo.
	// El orden de foco ya pone delante a la enfocada.
	resolve(target: string | undefined): RegisteredWindow | undefined {
		const isPinned = target !== undefined && target !== "" && target !== focusedTarget;
		const id = this.focusOrder.find((candidate) => !isPinned || this.windows.get(candidate)?.folderUri === target);
		const state = id === undefined ? undefined : this.windows.get(id);
		return id !== undefined && state ? { id, state } : undefined;
	}

	// Siguiente ventana con carpeta, en orden de conexion. Sin carpeta, VS Code no permite enfocarla.
	next(): RegisteredWindow | undefined {
		const windows = this.list();
		const currentIndex = windows.findIndex((window) => window.id === this.focusOrder[0]);
		const rotated = [...windows.slice(currentIndex + 1), ...windows.slice(0, Math.max(currentIndex, 0))];
		return rotated.find((window) => window.state.folderUri !== undefined);
	}
}
