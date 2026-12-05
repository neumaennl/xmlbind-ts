/**
 * Loads the documents of a schema set: starts from the entry documents and follows `xs:include`,
 * `xs:import` and `xs:redefine` (`docs/architecture/004-schema-component-model.md`).
 */

import type { Element } from "slimdom";

import { DocumentReader, targetOf, type SelectedSchema, type Target } from "./documents.js";
import { XML_NAMESPACE, XSD_NAMESPACE, XSI_NAMESPACE } from "./namespaces.js";
import type { Loader, Problem, Severity } from "./types.js";
import { collapsedAttribute } from "./values.js";

/**
 * A schema document as it is read into one target namespace.
 */
export interface SchemaDocument {
  /**
   * The URI the document was read from, which identifies it. If the `xs:schema` element is
   * embedded in another document, the URI ends with the fragment identifier that names it.
   */
  readonly uri: string;
  /**
   * The namespace its components are in; `undefined` for none. For a document without a target
   * namespace that is included or redefined, it is the namespace of the including document
   * (chameleon include).
   */
  readonly namespace: string | undefined;
  /** The `xs:schema` element, after conditional inclusion. */
  readonly schema: Element;
  /**
   * The `xs:redefine` elements whose redefinitions apply to the components of this document,
   * outermost first: the one that redefines it, or the one that redefines a document that
   * includes it.
   */
  readonly redefinedBy: readonly Element[];
  /** The documents that the `xs:include`, `xs:import` and `xs:redefine` elements of this one read. */
  readonly references: ReadonlyMap<Element, SchemaDocument>;
}

/**
 * The documents of a schema set and the problems found while loading them.
 */
export interface SchemaSet {
  /** The documents in the order reading first reached them: depth first, in document order. */
  readonly documents: readonly SchemaDocument[];
  /** The problems, in the order they were found. */
  readonly problems: readonly Problem[];
}

/**
 * How a document is reached, which decides its namespace and the redefinitions that apply.
 */
interface Reach {
  /** The namespace the document is read into. */
  readonly namespace: string | undefined;
  /** The redefinitions that apply, outermost first. */
  readonly redefinedBy: readonly Element[];
}

/**
 * An import without `schemaLocation` whose namespace the loader knows no document for.
 */
interface Unlocated {
  /** The imported namespace; `undefined` for none. */
  readonly namespace: string | undefined;
  /** The warning, if no document of the namespace is read. */
  readonly problem: Problem;
}

/**
 * Checks whether two lists of redefinitions are the same elements in the same order.
 *
 * @param a - One list
 * @param b - The other list
 * @returns Whether they are the same
 */
function sameRedefinitions(a: readonly Element[], b: readonly Element[]): boolean {
  return a.length === b.length && a.every((element, index) => element === b[index]);
}

/**
 * Loads the documents of one schema set: places each schema in the namespaces it is read into and
 * follows its references. Each schema is read once per namespace.
 */
class SetLoader {
  /** The documents per namespace, by their URI and namespace. */
  readonly #documents = new Map<string, SchemaDocument>();
  /** The documents in the order reading first reached them. */
  readonly #order: SchemaDocument[] = [];
  /** The problems found so far. */
  readonly #problems: Problem[] = [];
  /**
   * The imports without `schemaLocation` whose namespace the loader knows no document for. They
   * are reported at the end, if no other reference has read a document of the namespace.
   */
  readonly #unlocated: Unlocated[] = [];
  /** The loader that reads the documents and locates those of namespaces. */
  readonly #loader: Loader;
  /** Reads the schemas that the references lead to. */
  readonly #reader: DocumentReader;

  /**
   * Creates the loader of one schema set.
   *
   * @param loader - Reads the documents
   */
  constructor(loader: Loader) {
    this.#loader = loader;
    this.#reader = new DocumentReader(loader, this.#problems);
  }

  /**
   * Loads an entry document and everything it refers to.
   *
   * @param uri - The absolute URI of the entry document
   */
  async loadEntry(uri: string): Promise<void> {
    if (!URL.canParse(uri)) {
      this.#report("error", uri, "The entry document is not given by an absolute URI.");
      return;
    }
    const target = targetOf(new URL(uri));
    const read = await this.#reader.read(target);
    if (read === "missing") {
      this.#report("error", uri, "The entry document could not be loaded.");
    } else if (read !== "failed") {
      const namespace = collapsedAttribute(read.schema, "targetNamespace") ?? undefined;
      await this.#visit(read, { namespace, redefinedBy: [] });
    }
  }

  /**
   * Gives the result of loading. A problem that was found more than once is given once: a
   * chameleon document, for example, is read once per namespace and finds the same problems in
   * each.
   *
   * @returns The documents and the problems
   */
  result(): SchemaSet {
    const read = new Set(this.#order.map((document) => document.namespace));
    const unlocated = this.#unlocated.filter((entry) => !read.has(entry.namespace));
    const problems = new Map<string, Problem>();
    for (const problem of [...this.#problems, ...unlocated.map((entry) => entry.problem)]) {
      problems.set(JSON.stringify([problem.severity, problem.document, problem.message]), problem);
    }
    return { documents: this.#order, problems: [...problems.values()] };
  }

  /**
   * Records a problem.
   *
   * @param severity - How bad it is
   * @param document - The URI of the document that has the problem
   * @param message - What is wrong
   */
  #report(severity: Severity, document: string, message: string): void {
    this.#problems.push({ severity, document, message });
  }

  /**
   * Reads a document into a namespace, unless it has been read into it already, and follows its
   * references.
   *
   * @param selected - The schema
   * @param reach - The namespace and the redefinitions
   * @returns The document in this namespace
   */
  async #visit(selected: SelectedSchema, reach: Reach): Promise<SchemaDocument> {
    const key = JSON.stringify([selected.uri, reach.namespace ?? null]);
    const existing = this.#documents.get(key);
    if (existing !== undefined) {
      if (!sameRedefinitions(existing.redefinedBy, reach.redefinedBy)) {
        this.#reportConflict(selected.uri, reach.namespace, existing.redefinedBy, reach.redefinedBy);
      }
      return existing;
    }
    const references = new Map<Element, SchemaDocument>();
    const document: SchemaDocument = { uri: selected.uri, ...reach, schema: selected.schema, references };
    this.#documents.set(key, document);
    this.#order.push(document);
    for (const child of selected.schema.children) {
      const target = await this.#follow(document, child);
      if (target !== undefined) {
        references.set(child, target);
      }
    }
    return document;
  }

  /**
   * Reports that a document is read into a namespace with different redefinitions. Its components
   * would then exist there twice: redefined and unchanged, or redefined in two ways. This includes
   * a document that redefines itself, directly or through other documents.
   *
   * @param uri - The URI of the document
   * @param namespace - The namespace it is read into
   * @param first - The redefinitions it was first read with
   * @param second - The redefinitions it is read with again
   */
  #reportConflict(
    uri: string,
    namespace: string | undefined,
    first: readonly Element[],
    second: readonly Element[]
  ): void {
    const where = namespace === undefined ? "no namespace" : `the namespace ${namespace}`;
    const how =
      first.length === 0 || second.length === 0
        ? "it is redefined there and also read unchanged"
        : "it is redefined there by two different xs:redefine elements";
    this.#report("error", uri, `The document is read into ${where} twice with different redefinitions: ${how}.`);
  }

  /**
   * Follows a child of `xs:schema` if it refers to another document. `xs:override` belongs to
   * XSD 1.1 and is not followed; the check of the schema document rejects it.
   *
   * @param document - The document the child is in
   * @param child - The child of its `xs:schema` element
   * @returns The document it refers to, or `undefined` if it refers to none or none was read
   */
  async #follow(document: SchemaDocument, child: Element): Promise<SchemaDocument | undefined> {
    if (child.namespaceURI !== XSD_NAMESPACE) {
      return undefined;
    }
    switch (child.localName) {
      case "include":
        return this.#include(document, child, document.redefinedBy);
      case "redefine":
        return this.#include(document, child, [...document.redefinedBy, child]);
      case "import":
        return this.#import(document, child);
      default:
        return undefined;
    }
  }

  /**
   * Resolves a `schemaLocation` against the base URI of its element: the URI of its document,
   * changed by the `xml:base` attributes of the element and its ancestors (XML Base).
   *
   * @param document - The document the reference is in
   * @param element - The element with the `schemaLocation`
   * @param location - The value of `schemaLocation`
   * @returns Where it leads, or `undefined` if it or an `xml:base` is not a valid URI reference,
   * which is reported
   */
  #resolve(document: SchemaDocument, element: Element, location: string): Target | undefined {
    const bases: string[] = [];
    for (let current: Element | null = element; current !== null; current = current.parentElement) {
      const base = current.getAttributeNS(XML_NAMESPACE, "base");
      if (base !== null) {
        bases.unshift(base);
      }
    }
    let uri = document.uri;
    const references = [...bases, location];
    for (const [index, reference] of references.entries()) {
      if (!URL.canParse(reference, uri)) {
        const what = index === bases.length ? "schemaLocation" : "xml:base";
        this.#report("error", document.uri, `The ${what} "${reference}" is not a valid URI reference.`);
        return undefined;
      }
      uri = new URL(reference, uri).href;
    }
    return targetOf(new URL(uri));
  }

  /**
   * Follows an `xs:include` or `xs:redefine` (src-include and src-redefine of XSD 1.0 Part 1).
   *
   * @param document - The document the element is in
   * @param element - The `xs:include` or `xs:redefine` element
   * @param redefinedBy - The redefinitions that apply to the document it reads
   * @returns The document it reads, or `undefined` if none was read
   */
  async #include(
    document: SchemaDocument,
    element: Element,
    redefinedBy: readonly Element[]
  ): Promise<SchemaDocument | undefined> {
    const location = collapsedAttribute(element, "schemaLocation");
    const target = location === null ? undefined : this.#resolve(document, element, location);
    if (location === null || target === undefined) {
      return undefined;
    }
    const what = `xs:${element.localName} of "${location}"`;
    const read = await this.#reader.read(target);
    if (read === "missing") {
      const redefines = element.localName === "redefine" && element.children.some((child) => !isAnnotation(child));
      const consequence = redefines ? "it redefines components, so it needs the document" : "it is skipped";
      this.#report(redefines ? "error" : "warning", document.uri, `The ${what} could not be loaded: ${consequence}.`);
      return undefined;
    }
    if (read === "failed") {
      return undefined;
    }
    const own = collapsedAttribute(document.schema, "targetNamespace");
    const included = collapsedAttribute(read.schema, "targetNamespace");
    if (included !== null && included !== own) {
      const expected = own === null ? "no target namespace" : `the target namespace ${own} or none`;
      this.#report(
        "error",
        document.uri,
        `The ${what} reads a document with the target namespace ${included}. It must have ${expected}.`
      );
      return undefined;
    }
    return this.#visit(read, { namespace: document.namespace, redefinedBy });
  }

  /**
   * Follows an `xs:import` (src-import of XSD 1.0 Part 1). Without `schemaLocation`, the loader
   * may know the document of the namespace. The namespaces of XSD and `xsi` need no document.
   *
   * @param document - The document the element is in
   * @param element - The `xs:import` element
   * @returns The document it reads, or `undefined` if none was read
   */
  async #import(document: SchemaDocument, element: Element): Promise<SchemaDocument | undefined> {
    const namespace = collapsedAttribute(element, "namespace");
    const own = collapsedAttribute(document.schema, "targetNamespace");
    if (namespace === null ? own === null : namespace === own) {
      const message =
        namespace === null
          ? "An xs:import without namespace needs a target namespace in its document."
          : `An xs:import cannot import the target namespace of its own document, ${namespace}.`;
      this.#report("error", document.uri, message);
      return undefined;
    }
    const location = collapsedAttribute(element, "schemaLocation") ?? undefined;
    const target = this.#importTarget(document, element, namespace, location);
    if (target === undefined) {
      return undefined;
    }
    const what = `xs:import of "${location ?? target.uri}"`;
    const read = await this.#reader.read(target);
    if (read === "missing") {
      this.#report("warning", document.uri, `The ${what} could not be loaded: it is skipped.`);
      return undefined;
    }
    if (read === "failed") {
      return undefined;
    }
    const imported = collapsedAttribute(read.schema, "targetNamespace");
    if (imported !== namespace) {
      const expected = namespace === null ? "no target namespace" : `the target namespace ${namespace}`;
      const found = imported ?? "none";
      this.#report("error", document.uri, `The ${what} must read a document with ${expected}, not ${found}.`);
      return undefined;
    }
    return this.#visit(read, { namespace: imported ?? undefined, redefinedBy: [] });
  }

  /**
   * Finds where an `xs:import` leads.
   *
   * @param document - The document the import is in
   * @param element - The `xs:import` element
   * @param namespace - The imported namespace; `null` for none
   * @param location - The value of `schemaLocation`; `undefined` if there is none
   * @returns Where it leads, or `undefined` if there is no location. Unless the namespace needs no
   * document, this is reported at the end if no document of the namespace is read.
   */
  #importTarget(
    document: SchemaDocument,
    element: Element,
    namespace: string | null,
    location: string | undefined
  ): Target | undefined {
    if (location !== undefined) {
      return this.#resolve(document, element, location);
    }
    const located = namespace === null ? undefined : this.#loader.locate?.(namespace);
    if (located === undefined) {
      if (namespace !== XSD_NAMESPACE && namespace !== XSI_NAMESPACE) {
        const what = namespace === null ? "no namespace" : `the namespace ${namespace}`;
        const message = `The xs:import of ${what} has no schemaLocation, and no document of the schema set has this target namespace.`;
        this.#unlocated.push({
          namespace: namespace ?? undefined,
          problem: { severity: "warning", document: document.uri, message },
        });
      }
      return undefined;
    }
    if (!URL.canParse(located)) {
      const message = `The loader locates the namespace ${namespace ?? ""} at "${located}", which is not an absolute URI.`;
      this.#report("error", document.uri, message);
      return undefined;
    }
    return targetOf(new URL(located));
  }
}

/**
 * Checks whether an element is an `xs:annotation`.
 *
 * @param element - The element
 * @returns Whether it is an `xs:annotation`
 */
function isAnnotation(element: Element): boolean {
  return element.namespaceURI === XSD_NAMESPACE && element.localName === "annotation";
}

/**
 * Loads the documents of a schema set. A document that cannot be loaded is a warning, as XSD
 * allows; it is an error for an entry document and for an `xs:redefine` that redefines
 * components. A document that is read but is no schema document, or breaks a rule of the target
 * namespaces, is an error.
 *
 * @param entries - The absolute URIs of the entry documents
 * @param loader - Reads the documents
 * @returns The documents and the problems
 *
 * @example
 * ```ts
 * const set = await loadSchemaSet(["file:///schemas/order.xsd"], createFileLoader());
 * for (const problem of set.problems) {
 *   console.log(`${problem.severity}: ${problem.document}: ${problem.message}`);
 * }
 * ```
 */
export async function loadSchemaSet(entries: readonly string[], loader: Loader): Promise<SchemaSet> {
  const setLoader = new SetLoader(loader);
  for (const entry of entries) {
    await setLoader.loadEntry(entry);
  }
  return setLoader.result();
}
