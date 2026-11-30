// Checks the rule "Named types" of docs/development-guidelines.md in the production code of `src/` and
// `scripts/`, without the tests and their helpers (see lib/anonymous-types.ts).
//
//   node scripts/check-anonymous-types.ts
//     Fails if an anonymous type occurs more than once in `src/` or `scripts/`, and lists its places.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { findRepeatedTypes } from "./lib/anonymous-types.ts";

/** The folders of the production code. */
const PRODUCTION_ROOTS = ["src", "scripts"];

/** Folders that hold no production code: tests and their helpers, and the installed packages. */
const SKIPPED_FOLDERS = new Set(["__tests__", "node_modules"]);

/**
 * Lists the TypeScript files of the production code below a folder.
 *
 * @param dir - The folder
 * @returns The paths of the files
 */
function productionFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED_FOLDERS.has(entry.name) ? [] : productionFiles(path);
    }
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

/**
 * Checks the production code below a folder and prints the repeated anonymous types with their places.
 *
 * @param dir - The root folder of the repository, which holds `src/` and `scripts/`
 * @returns The exit code: 0 if no anonymous type occurs twice, 1 otherwise
 */
export function main(dir = "."): number {
  const files = PRODUCTION_ROOTS.flatMap((root) => productionFiles(join(dir, root))).map((path) => ({
    path: relative(dir, path),
    text: readFileSync(path, "utf8"),
  }));
  const repeated = findRepeatedTypes(files);
  for (const { type, places } of repeated) {
    console.error(`✗ ${type} occurs ${places.length} times: ${places.join(", ")}`);
  }
  if (repeated.length > 0) {
    console.error(`Name these types once and use the names (see "Named types" in docs/development-guidelines.md).`);
    return 1;
  }
  console.log(`✓ No anonymous type occurs twice in ${files.length} files`);
  return 0;
}

// Runs the check only when Node was started with this file (`process.argv[1]` is its absolute path), not
// when a module imports it, such as the tests. ES modules have no `require.main === module`, so the start
// path, as a file URL, is compared with the URL of this module.
const script = process.argv[1];
if (script !== undefined && import.meta.url === pathToFileURL(script).href) {
  process.exitCode = main();
}
