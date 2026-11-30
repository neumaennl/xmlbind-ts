// The values in the files of the project that follow from the supported Node major version: engines.node and
// @types/node in `package.json`, `.nvmrc`, and the ECMAScript edition in `tsconfig.target.json`, which the
// build and the scripts extend; and the runtime dependencies in `package-lock.json`. Reads, checks and writes
// them. Used by node-version.ts.
//
// `tsconfig.target.json` names the edition as `target` and as the only entry of `lib`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runtimeConstraints, type Constraint, type PackageLock } from "./node-releases.ts";
import { missingEdition } from "./release-data.ts";

/** The file with the ECMAScript edition of the project. */
const TARGET_FILE = "tsconfig.target.json";

/** The parts of `package.json` that are read and written. */
interface PackageJson {
  engines?: { node?: string };
  devDependencies: Record<string, string>;
}

/** The values that follow from the supported Node major version. */
export interface Values {
  major: number;
  typesNode: string;
  /** The ECMAScript edition, for example `ES2024`. */
  edition: string;
}

/** The current state of the project. */
export interface ProjectState {
  engines?: string;
  typesNode?: string;
  nvmrc?: string;
  /** The Node versions that the runtime dependencies accept. */
  constraints: Constraint[];
}

/**
 * Reads a file, or returns undefined if it does not exist.
 *
 * @param path - The path
 * @returns The content
 */
function readOptional(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * Reads `package.json`.
 *
 * @param dir - The root folder of the project
 * @returns The parsed file and its text
 */
function readPackageJson(dir: string): { pkg: PackageJson; text: string } {
  const text = readFileSync(join(dir, "package.json"), "utf8");
  return { pkg: JSON.parse(text) as PackageJson, text };
}

/**
 * Reads `package.json`, `.nvmrc` and the runtime dependencies from `package-lock.json`.
 *
 * @param dir - The root folder of the project
 * @returns The current state
 */
export function readProject(dir: string): ProjectState {
  const { pkg } = readPackageJson(dir);
  const lock = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8")) as PackageLock;
  return {
    engines: pkg.engines?.node,
    typesNode: pkg.devDependencies["@types/node"],
    nvmrc: readOptional(join(dir, ".nvmrc"))?.trim(),
    constraints: runtimeConstraints(lock),
  };
}

/**
 * Checks `tsconfig.target.json` against the ECMAScript edition of a Node major version.
 *
 * @param dir - The folder with `tsconfig.target.json`
 * @param major - The major version of Node
 * @param edition - Its edition from `@tsconfig/bases`, or undefined if there is none
 * @returns One message per problem, empty if `target` and `lib` name the edition
 */
export function editionProblems(dir: string, major: number, edition: string | undefined): string[] {
  if (!edition) {
    return [missingEdition(major)];
  }
  let options: { target?: unknown; lib?: unknown };
  try {
    options =
      (JSON.parse(readFileSync(join(dir, TARGET_FILE), "utf8")) as { compilerOptions?: typeof options })
        .compilerOptions ?? {};
  } catch {
    return [`${TARGET_FILE}: missing or not valid JSON, expected target and lib ${edition}`];
  }
  const show = (value: unknown): string => {
    if (value === undefined) {
      return "missing";
    }
    return typeof value === "string" ? value.toUpperCase() : JSON.stringify(value);
  };
  const problems: string[] = [];
  if (show(options.target) !== edition) {
    problems.push(`${TARGET_FILE}: target is ${show(options.target)}, expected ${edition}`);
  }
  const lib = Array.isArray(options.lib) ? options.lib.map(show).join(", ") : show(options.lib);
  if (lib !== edition) {
    problems.push(`${TARGET_FILE}: lib is ${lib}, expected ${edition}`);
  }
  return problems;
}

/**
 * Writes the ECMAScript edition into `tsconfig.target.json`, as `target` and as
 * the only entry of `lib`.
 *
 * @param dir - The folder with `tsconfig.target.json`
 * @param edition - The edition, for example `ES2024`
 * @param crlf - Whether to write CRLF line endings
 */
function writeEdition(dir: string, edition: string, crlf: boolean): void {
  const text = `${JSON.stringify({ compilerOptions: { target: edition, lib: [edition] } }, null, 2)}\n`;
  writeFileSync(join(dir, TARGET_FILE), crlf ? text.replace(/\n/g, "\r\n") : text);
}

/**
 * Writes the values into `package.json`, `.nvmrc` and `tsconfig.target.json`. The other fields of
 * `package.json` stay, and all three files keep the line endings of `package.json` (Git may check files out
 * with CRLF on Windows).
 *
 * @param dir - The root folder of the project
 * @param values - The values to write
 */
export function writeValues(dir: string, values: Values): void {
  const { pkg, text } = readPackageJson(dir);
  const crlf = text.includes("\r\n");
  const eol = crlf ? "\r\n" : "\n";
  pkg.engines = { ...pkg.engines, node: `>=${values.major}` };
  pkg.devDependencies["@types/node"] = values.typesNode;
  writeFileSync(join(dir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`.replace(/\n/g, eol));
  writeFileSync(join(dir, ".nvmrc"), `${values.major}${eol}`);
  writeEdition(dir, values.edition, crlf);
}
