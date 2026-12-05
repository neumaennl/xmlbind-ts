/**
 * Reads the schemas that the references of a schema set lead to: loads, decodes and parses each
 * document once, finds the `xs:schema` element that a reference means, and applies conditional
 * inclusion to it once (`docs/architecture/004-schema-component-model.md`).
 */

import type { Element } from "slimdom";

import { applyConditionalInclusion } from "./conditional.js";
import { decodeDocument } from "./decode.js";
import { parseDocument, selectSchema } from "./parse.js";
import type { LoadedResource, Loader, Problem } from "./types.js";

/**
 * Where a reference leads: a document and the fragment identifier of a schema in it.
 */
export interface Target {
  /** The absolute URI of the document, without a fragment. */
  readonly uri: string;
  /** The fragment identifier, decoded; `undefined` if there is none. */
  readonly fragment: string | undefined;
}

/**
 * A schema that a reference leads to, after conditional inclusion, not yet assigned to a
 * namespace.
 */
export interface SelectedSchema {
  /** The URI that identifies it: the URI of its document, with a fragment if it is embedded. */
  readonly uri: string;
  /** Its `xs:schema` element. */
  readonly schema: Element;
}

/**
 * What came of reading something: the result, `"missing"` if there is none, or `"failed"` if it
 * exists but cannot be used, which is reported as an error.
 */
export type Outcome<T> = T | "missing" | "failed";

/**
 * A document that was read and parsed.
 */
interface ParsedDocument {
  /** The URI it was read from. */
  readonly uri: string;
  /** Its root element. */
  readonly root: Element;
}

/**
 * Splits a URL into the document and the fragment identifier. An empty fragment identifier
 * counts as none.
 *
 * @param url - The absolute URL
 * @returns The document and the fragment identifier, decoded if it is valid percent-encoding
 */
export function targetOf(url: URL): Target {
  let fragment = url.hash.slice(1);
  try {
    fragment = decodeURIComponent(fragment);
  } catch {
    // Not valid percent-encoding: left as it is, so that it names no schema.
  }
  const document = new URL(url);
  document.hash = "";
  return { uri: document.href, fragment: fragment === "" ? undefined : fragment };
}

/**
 * Reads the schemas of one schema set. Each URI is loaded once, each document is parsed once, and
 * each `xs:schema` element gets one identity.
 */
export class DocumentReader {
  /** What came of loading each URI that a reference asked for. */
  readonly #reads = new Map<string, Promise<Outcome<ParsedDocument>>>();
  /** The documents, by the URI they were read from. */
  readonly #parsed = new Map<string, Outcome<ParsedDocument>>();
  /** The schemas that the references lead to, by the URI of their document and their fragment. */
  readonly #selected = new Map<string, Outcome<SelectedSchema>>();
  /** The schemas by their element, so that each gets one identity and conditional inclusion once. */
  readonly #schemas = new Map<Element, SelectedSchema>();
  /** The loader that reads the documents. */
  readonly #loader: Loader;
  /** Receives the problems. */
  readonly #problems: Problem[];

  /**
   * Creates the reader of one schema set.
   *
   * @param loader - Reads the documents
   * @param problems - Receives the problems
   */
  constructor(loader: Loader, problems: Problem[]) {
    this.#loader = loader;
    this.#problems = problems;
  }

  /**
   * Reads the schema that a reference leads to.
   *
   * @param target - Where the reference leads
   * @returns The schema, or what prevented it
   */
  async read(target: Target): Promise<Outcome<SelectedSchema>> {
    let read = this.#reads.get(target.uri);
    if (read === undefined) {
      read = this.#readOnce(target.uri);
      this.#reads.set(target.uri, read);
    }
    const parsed = await read;
    return typeof parsed === "string" ? parsed : this.#select(parsed, target.fragment);
  }

  /**
   * Loads, decodes and parses a document, once per URI that the loader read it from.
   *
   * @param uri - The absolute URI, without a fragment
   * @returns The document, or what prevented it
   */
  async #readOnce(uri: string): Promise<Outcome<ParsedDocument>> {
    let resource: LoadedResource | undefined;
    try {
      resource = await this.#loader.load(uri);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.#problems.push({ severity: "error", document: uri, message: `The document could not be read: ${reason}` });
      return "failed";
    }
    if (resource === undefined) {
      return "missing";
    }
    let parsed = this.#parsed.get(resource.uri);
    if (parsed === undefined) {
      try {
        parsed = { uri: resource.uri, root: parseDocument(decodeDocument(resource.bytes)) };
      } catch (error) {
        this.#problems.push({ severity: "error", document: resource.uri, message: (error as Error).message });
        parsed = "failed";
      }
      this.#parsed.set(resource.uri, parsed);
    }
    return parsed;
  }

  /**
   * Finds the schema that a fragment identifier means in a document, once per document and
   * fragment identifier.
   *
   * @param parsed - The document
   * @param fragment - The fragment identifier; `undefined` for the root
   * @returns The schema, or what prevented it
   */
  #select(parsed: ParsedDocument, fragment: string | undefined): Outcome<SelectedSchema> {
    const key = JSON.stringify([parsed.uri, fragment ?? null]);
    let selected = this.#selected.get(key);
    if (selected === undefined) {
      try {
        const schema = selectSchema(parsed.root, fragment);
        selected = schema === undefined ? "missing" : this.#prepare(parsed, schema, fragment);
      } catch (error) {
        this.#problems.push({ severity: "error", document: parsed.uri, message: (error as Error).message });
        selected = "failed";
      }
      this.#selected.set(key, selected);
    }
    return selected;
  }

  /**
   * Gives a schema its identity and applies conditional inclusion to it, once per element.
   *
   * @param parsed - The document of the schema
   * @param schema - The `xs:schema` element
   * @param fragment - The fragment identifier that names it; `undefined` for the root
   * @returns The schema
   */
  #prepare(parsed: ParsedDocument, schema: Element, fragment: string | undefined): SelectedSchema {
    let selected = this.#schemas.get(schema);
    if (selected === undefined) {
      const embedded = schema !== parsed.root && fragment !== undefined;
      selected = { uri: embedded ? `${parsed.uri}#${encodeURIComponent(fragment)}` : parsed.uri, schema };
      this.#problems.push(...applyConditionalInclusion(schema, selected.uri));
      this.#schemas.set(schema, selected);
    }
    return selected;
  }
}
