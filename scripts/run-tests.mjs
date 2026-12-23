// En Windows, vitest falla si la carpeta de trabajo llega con la unidad en minuscula ("c:"),
// porque carga sus modulos dos veces. Se normaliza la ruta antes de lanzarlo.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const rootFolder = realpathSync.native(path.resolve(import.meta.dirname, ".."));
const vitestPath = path.join(rootFolder, "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(process.execPath, [vitestPath, "run", ...process.argv.slice(2)], { cwd: rootFolder, stdio: "inherit" });
process.exit(result.status ?? 1);
