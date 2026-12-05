/**
 * The loader of the command line: it reads `file:` URIs from the file system and maps other URIs
 * with a catalog. It uses no network. This is the only module of the schema model that needs
 * Node.js.
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { locateNamespace, rewriteUri, type Catalog } from "./catalog.js";
import type { LoadedResource, Loader } from "./types.js";

/** The error codes of the file system that mean that there is no document at a path. */
const MISSING = new Set(["ENOENT", "ENOTDIR"]);

/**
 * Creates a loader that reads files.
 *
 * @param catalog - Maps URIs and namespaces to the URIs of local files
 * @returns The loader. It gives no document for a URI that is not a `file:` URI after the
 * catalog has mapped it, or for a file that does not exist. It throws if the mapped URI is not
 * valid.
 *
 * @example
 * ```ts
 * const loader = createFileLoader({
 *   rewrites: [{ prefix: "http://www.w3.org/", replacement: "file:///schemas/www.w3.org/" }],
 * });
 * ```
 */
export function createFileLoader(catalog: Catalog = {}): Loader {
  return {
    async load(uri: string): Promise<LoadedResource | undefined> {
      // Normalized, so that one file is always read from the same URI, which identifies it.
      const mapped = new URL(rewriteUri(catalog, uri));
      if (mapped.protocol !== "file:") {
        return undefined;
      }
      try {
        return { uri: mapped.href, bytes: await readFile(fileURLToPath(mapped)) };
      } catch (error) {
        if (MISSING.has((error as NodeJS.ErrnoException).code ?? "")) {
          return undefined;
        }
        throw error;
      }
    },
    locate(namespace: string): string | undefined {
      return locateNamespace(catalog, namespace);
    },
  };
}
