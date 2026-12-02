// Downloads the data that the supported Node version is chosen and checked with: the Node release schedule,
// the released Node versions, the published @types/node versions, and the ECMAScript edition of the
// @tsconfig/bases configuration for a Node major version. Used by node-version.ts.
//
// The edition is only the `target` of the base (for example `es2024` for Node 24); its `ESNext.*` libraries
// are left out, because their content changes with every TypeScript release.
import type { NodeData, Schedule } from "./node-releases.ts";
import { compareVersions, isVersion, parseVersion } from "./versions.ts";

interface NodeIndexEntry {
  version: string;
}

interface NpmDocument {
  versions: Record<string, object>;
}

const SOURCES = {
  nodeSchedule: "https://raw.githubusercontent.com/nodejs/Release/main/schedule.json",
  nodeIndex: "https://nodejs.org/dist/index.json",
  npmPackage: (name: string): string => `https://registry.npmjs.org/${name.replaceAll("/", "%2f")}`,
  tsconfigBase: (major: number): string =>
    `https://raw.githubusercontent.com/tsconfig/bases/main/bases/node${major}.json`,
};

const EDITION = /^es\d{4}$/i;

/**
 * Fetches a URL that may not exist.
 *
 * @param url - The URL
 * @param headers - Additional request headers
 * @returns The response, or undefined for HTTP 404
 * @throws An {@link Error} if the request fails for another reason
 */
async function requestIfFound(url: string, headers: Record<string, string> = {}): Promise<Response | undefined> {
  const response = await fetch(url, { headers });
  if (response.status === 404) {
    return undefined;
  }
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  return response;
}

/**
 * Fetches a URL and parses its body as JSON.
 *
 * @param url - The URL
 * @param headers - Additional request headers
 * @returns The parsed body
 * @throws An {@link Error} if the request fails
 */
async function downloadJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await requestIfFound(url, headers);
  if (!response) {
    throw new Error(`${url}: HTTP 404`);
  }
  return (await response.json()) as T;
}

/**
 * Downloads the Node release schedule.
 *
 * @returns The schedule
 */
export function loadSchedule(): Promise<Schedule> {
  return downloadJson<Schedule>(SOURCES.nodeSchedule);
}

/**
 * Downloads the published versions of `@types/node`.
 *
 * @returns The versions
 */
async function loadTypesNode(): Promise<string[]> {
  const accept = { Accept: "application/vnd.npm.install-v1+json" };
  return Object.keys((await downloadJson<NpmDocument>(SOURCES.npmPackage("@types/node"), accept)).versions);
}

/**
 * Downloads the released Node versions.
 *
 * @returns The versions without `v`, oldest first
 */
async function loadReleases(): Promise<string[]> {
  const index = await downloadJson<NodeIndexEntry[]>(SOURCES.nodeIndex);
  return index
    .map((r) => r.version.replace(/^v/, ""))
    .filter(isVersion)
    .sort((a, b) => compareVersions(parseVersion(a), parseVersion(b)));
}

/**
 * Downloads all lookup data.
 *
 * @returns The lookup data
 */
export async function loadData(): Promise<NodeData> {
  const [schedule, releases, typesNode] = await Promise.all([loadSchedule(), loadReleases(), loadTypesNode()]);
  return { schedule, releases, typesNode };
}

/**
 * Takes the ECMAScript edition from the `target` of a `@tsconfig/bases` configuration.
 *
 * @param text - The configuration
 * @param url - Where it comes from, for messages
 * @returns The edition in upper case, for example `ES2024`
 * @throws An {@link Error} if the text is not JSON or its target is not an edition `ESxxxx`
 */
function parseBaseEdition(text: string, url: string): string {
  let config: { compilerOptions?: { target?: unknown } };
  try {
    config = JSON.parse(text) as typeof config;
  } catch {
    throw new Error(`${url}: not valid JSON.`);
  }
  const target = config.compilerOptions?.target;
  if (typeof target !== "string" || !EDITION.test(target)) {
    throw new Error(`${url}: expected a target ESxxxx, found ${JSON.stringify(target)}.`);
  }
  return target.toUpperCase();
}

/**
 * Downloads the ECMAScript edition of the `@tsconfig/bases` configuration for a Node major version.
 *
 * @param major - The major version of Node
 * @returns The edition, or undefined if there is no configuration for the version
 * @throws An {@link Error} if the request fails for another reason or the configuration has no edition
 */
export async function loadEdition(major: number): Promise<string | undefined> {
  const url = SOURCES.tsconfigBase(major);
  const response = await requestIfFound(url);
  return response && parseBaseEdition(await response.text(), url);
}

/**
 * Downloads the ECMAScript editions for several Node major versions.
 *
 * @param majors - The major versions of Node
 * @returns The edition per major version, undefined for those without a configuration
 */
export async function loadEditions(majors: number[]): Promise<Map<number, string | undefined>> {
  const unique = [...new Set(majors)];
  const editions = await Promise.all(unique.map(loadEdition));
  return new Map(unique.map((major, i) => [major, editions[i]]));
}

/**
 * Describes why a Node major version has no usable edition.
 *
 * @param major - The major version of Node
 * @returns The message
 */
export function missingEdition(major: number): string {
  return `There is no @tsconfig/bases configuration for Node ${major}.`;
}
