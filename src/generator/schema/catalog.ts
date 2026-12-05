/**
 * A catalog maps the URIs and namespaces of schema documents to local copies, as XML catalogs do
 * with `rewriteURI` and `uri` entries. The generator uses no network, so a schema that refers to
 * another one by an `http` URI needs a catalog.
 */

/**
 * Replaces the start of URIs: every URI that starts with `prefix` is read from `replacement`
 * followed by the rest of the URI.
 */
export interface UriRewrite {
  /** The start of the URIs that are mapped, such as `http://www.w3.org/`. */
  readonly prefix: string;
  /** What replaces it, such as `file:///schemas/www.w3.org/`. */
  readonly replacement: string;
}

/**
 * The entries of a catalog.
 */
export interface Catalog {
  /** The URIs that are mapped by their start. */
  readonly rewrites?: readonly UriRewrite[];
  /** The URI of the document of each namespace, for an `xs:import` without `schemaLocation`. */
  readonly namespaces?: ReadonlyMap<string, string>;
}

/**
 * Normalizes a prefix the way the URIs that it is compared with are normalized, such as the
 * scheme and the host in lower case. Where the prefix ends stays the same: the slash that `URL`
 * adds after a host is removed again, because the rest of the URI starts with it.
 *
 * @param prefix - The prefix
 * @returns The normalized prefix, or the prefix itself if it is no absolute URI
 */
function normalizePrefix(prefix: string): string {
  if (!URL.canParse(prefix)) {
    return prefix;
  }
  const href = new URL(prefix).href;
  return href.endsWith("/") && !prefix.endsWith("/") ? href.slice(0, -1) : href;
}

/**
 * Maps a URI with a catalog. If several prefixes match, the longest one wins, as in XML
 * catalogs.
 *
 * @param catalog - The catalog
 * @param uri - The absolute URI, normalized as `URL` does
 * @returns The mapped URI, or the URI itself if no prefix matches
 */
export function rewriteUri(catalog: Catalog, uri: string): string {
  let best: string | undefined;
  let replacement = "";
  for (const rewrite of catalog.rewrites ?? []) {
    const prefix = normalizePrefix(rewrite.prefix);
    if (uri.startsWith(prefix) && prefix.length > (best?.length ?? -1)) {
      best = prefix;
      replacement = rewrite.replacement;
    }
  }
  return best === undefined ? uri : replacement + uri.slice(best.length);
}

/**
 * Finds the document of a namespace in a catalog.
 *
 * @param catalog - The catalog
 * @param namespace - The namespace
 * @returns The URI of its document, or `undefined` if the catalog has none
 */
export function locateNamespace(catalog: Catalog, namespace: string): string | undefined {
  return catalog.namespaces?.get(namespace);
}
