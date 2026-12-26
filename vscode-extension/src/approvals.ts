// Permisos "siempre" que concede el usuario. Se guarda solo una huella, no el texto aprobado.
import { createHash } from "node:crypto";

export type ApprovalStorage = {
	get: () => readonly string[];
	set: (fingerprints: readonly string[]) => Promise<void>;
};

export type ApprovalSubject = {
	kind: "command" | "task" | "terminal" | "url";
	// Carpeta en la que vale el permiso.
	workspace: string;
	content: unknown;
};

const maxApprovals = 500;

export function createFingerprint(subject: ApprovalSubject): string {
	return createHash("sha256").update(JSON.stringify([subject.kind, subject.workspace, subject.content])).digest("hex");
}

export class Approvals {
	constructor(private readonly storage: ApprovalStorage) {}

	has(subject: ApprovalSubject): boolean {
		return this.storage.get().includes(createFingerprint(subject));
	}

	async add(subject: ApprovalSubject): Promise<void> {
		await this.storage.set([...this.storage.get(), createFingerprint(subject)].slice(-maxApprovals));
	}

	async clear(): Promise<void> {
		await this.storage.set([]);
	}
}
