/**
 * The types that the modules of the schema model share: the loader that gives the model its
 * documents, and the problems it reports.
 */

/**
 * A document that a {@link Loader} has read.
 */
export interface LoadedResource {
  /**
   * The absolute URI the document was actually read from, after a catalog has mapped it. It
   * identifies the document, and relative `schemaLocation`s are resolved against it.
   */
  readonly uri: string;
  /** The bytes of the document, in its own encoding. */
  readonly bytes: Uint8Array;
}

/**
 * Gives the model the documents of a schema set. The model reads no files and uses no network
 * itself, so it runs wherever the runtime runs.
 */
export interface Loader {
  /**
   * Reads a document.
   *
   * @param uri - The absolute URI of the document, without a fragment
   * @returns The document, or `undefined` if there is none at this URI
   * @throws An {@link Error} if the document exists but cannot be read
   */
  load(uri: string): Promise<LoadedResource | undefined>;
  /**
   * Finds the document of a namespace, for an `xs:import` without `schemaLocation`.
   *
   * @param namespace - The namespace that is imported
   * @returns The absolute URI of the document, or `undefined` if the loader knows none
   */
  locate?(namespace: string): string | undefined;
}

/**
 * How bad a problem is. An error makes the model incomplete; a warning, such as a document that
 * cannot be loaded, does not stop the model.
 */
export type Severity = "error" | "warning";

/**
 * A problem that the model found in a schema set.
 */
export interface Problem {
  /** How bad the problem is. */
  readonly severity: Severity;
  /** The URI of the document that has the problem. */
  readonly document: string;
  /** What is wrong, as a sentence. */
  readonly message: string;
}
