/**
 * Parses the text of schema documents with slimdom, as the runtime does
 * (`docs/architecture/002-xml-library.md`), and finds the `xs:schema` element that a reference
 * means: the root of the document, or the one that a fragment identifier names.
 */

import { parseXmlDocument, type Element } from "slimdom";

import { isNCName } from "../../metadata/names.js";
import { XSD_NAMESPACE } from "./namespaces.js";
import { collapsedAttribute } from "./values.js";
import { readXmlDeclaration } from "./xml-declaration.js";

/**
 * Parses a document. Only XML 1.0 is supported; a document with another version `1.x` is read as
 * XML 1.0, as XML 1.0 prescribes. Attribute defaults of the internal subset of the document type
 * are applied.
 *
 * @param text - The text of the document, without a byte order mark
 * @returns The root element of the document
 * @throws An {@link Error} if the document declares XML 1.1 or is not well-formed
 */
export function parseDocument(text: string): Element {
  if (readXmlDeclaration(text)?.version === "1.1") {
    throw new Error("The document is XML 1.1. Only XML 1.0 is supported.");
  }
  let root: Element | null;
  try {
    root = parseXmlDocument(text).documentElement;
  } catch (error) {
    throw new Error(`The document is not well-formed XML: ${(error as Error).message}`, { cause: error });
  }
  // The parser rejects a document without a root element, so this only satisfies the types.
  if (root === null) {
    throw new Error("The document is not well-formed XML: it has no root element.");
  }
  return root;
}

/**
 * Checks whether an element is an `xs:schema` element.
 *
 * @param element - The element
 * @returns Whether it is `xs:schema`
 */
function isSchema(element: Element): boolean {
  return element.namespaceURI === XSD_NAMESPACE && element.localName === "schema";
}

/**
 * Finds the `xs:schema` element that a reference to a document means (src-include of XSD 1.0
 * Part 1, clause 1). Without a fragment identifier, it is the root of the document. A fragment
 * identifier that is a bare name names the `xs:schema` element with this `id`, which may be
 * embedded in another document, such as a WSDL file. Other fragment identifiers, such as those of
 * XPointer schemes, are not supported, so they do not identify a schema.
 *
 * @param root - The root element of the document
 * @param fragment - The fragment identifier of the reference, decoded; `undefined` if it has none
 * @returns The `xs:schema` element, or `undefined` if the fragment identifier names none
 * @throws An {@link Error} if the reference has no fragment identifier and the root of the
 * document is not `xs:schema`
 */
export function selectSchema(root: Element, fragment: string | undefined): Element | undefined {
  if (fragment === undefined) {
    if (!isSchema(root)) {
      const name = `{${root.namespaceURI ?? ""}}${root.localName}`;
      throw new Error(`The document is not a schema document: its root element is ${name}, not xs:schema.`);
    }
    return root;
  }
  if (!isNCName(fragment)) {
    return undefined;
  }
  const candidates = [root, ...root.getElementsByTagNameNS(XSD_NAMESPACE, "schema")];
  return candidates.find((element) => isSchema(element) && collapsedAttribute(element, "id") === fragment);
}
