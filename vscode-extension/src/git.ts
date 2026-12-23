// Acceso a la extension Git integrada. Solo se declara la parte de su API que se usa:
// https://github.com/microsoft/vscode/blob/main/extensions/git/src/api/git.d.ts
import * as vscode from "vscode";

type GitChange = { readonly uri: vscode.Uri };

export type GitRepository = {
	readonly rootUri: vscode.Uri;
	readonly inputBox: { value: string };
	readonly state: {
		readonly HEAD: { readonly name?: string; readonly commit?: string; readonly ahead?: number; readonly behind?: number } | undefined;
		readonly mergeChanges: readonly GitChange[];
		readonly indexChanges: readonly GitChange[];
		readonly workingTreeChanges: readonly GitChange[];
		readonly untrackedChanges?: readonly GitChange[];
		readonly onDidChange: vscode.Event<void>;
	};
	readonly ui: { readonly selected: boolean; readonly onDidChange: vscode.Event<void> };
	commit(message: string, options?: { all?: boolean }): Promise<void>;
};

type GitApi = {
	readonly repositories: readonly GitRepository[];
	readonly onDidOpenRepository: vscode.Event<GitRepository>;
	readonly onDidCloseRepository: vscode.Event<GitRepository>;
	getRepository(uri: vscode.Uri): GitRepository | null;
};

type GitExtension = { readonly enabled: boolean; getAPI(version: 1): GitApi };

export class GitService implements vscode.Disposable {
	private api: GitApi | undefined;
	private readonly disposables: vscode.Disposable[] = [];
	private readonly repositoryDisposables = new Map<GitRepository, vscode.Disposable>();

	constructor(private readonly onChange: () => void) {}

	// En una ventana remota la extension Git corre en el otro equipo y aqui no aparece.
	async start(): Promise<void> {
		const extension = vscode.extensions.getExtension<GitExtension>("vscode.git");
		if (!extension) {
			return;
		}
		const git = await extension.activate();
		if (!git.enabled) {
			return;
		}
		this.api = git.getAPI(1);
		this.disposables.push(
			this.api.onDidOpenRepository((repository) => this.watch(repository)),
			this.api.onDidCloseRepository((repository) => {
				this.repositoryDisposables.get(repository)?.dispose();
				this.repositoryDisposables.delete(repository);
				this.onChange();
			})
		);
		this.api.repositories.forEach((repository) => this.watch(repository));
	}

	// El del archivo activo; si no, el seleccionado en el panel; si no, el primero.
	getCurrentRepository(): GitRepository | undefined {
		const uri = vscode.window.activeTextEditor?.document.uri;
		const active = uri?.scheme === "file" ? this.api?.getRepository(uri) : undefined;
		return active ?? this.api?.repositories.find((repository) => repository.ui.selected) ?? this.api?.repositories[0];
	}

	dispose(): void {
		[...this.disposables, ...this.repositoryDisposables.values()].forEach((disposable) => disposable.dispose());
	}

	private watch(repository: GitRepository): void {
		this.repositoryDisposables.set(repository, vscode.Disposable.from(repository.state.onDidChange(this.onChange), repository.ui.onDidChange(this.onChange)));
		this.onChange();
	}
}

export function countChanges({ state }: GitRepository): number {
	const changes = [...state.mergeChanges, ...state.indexChanges, ...state.workingTreeChanges, ...(state.untrackedChanges ?? [])];
	return new Set(changes.map((change) => change.uri.toString())).size;
}
