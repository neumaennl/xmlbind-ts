/**
 * Conditional inclusion (XSD 1.1 Part 1, section 4.2.2): removes the elements of a schema
 * document that a processor of XSD 1.0 ignores because of the attributes of the namespace `vc`.
 * It is evaluated before anything else reads the document, so that a schema written for both
 * versions gives its 1.0 form (`docs/architecture/004-schema-component-model.md`).
 */

import type { Attr, Element } from "slimdom";

import { isNCName } from "../../metadata/names.js";
import { VC_NAMESPACE, XMLNS_NAMESPACE, XSD_NAMESPACE } from "./namespaces.js";
import type { Problem } from "./types.js";
import { collapse } from "./values.js";

/** The local names of the built-in types of XSD 1.0, the types a processor of 1.0 knows. */
const BUILT_IN_TYPES = new Set(
  (
    "anyType anySimpleType string boolean decimal float double duration dateTime time date " +
    "gYearMonth gYear gMonthDay gDay gMonth hexBinary base64Binary anyURI QName NOTATION " +
    "normalizedString token language NMTOKEN NMTOKENS Name NCName ID IDREF IDREFS ENTITY ENTITIES " +
    "integer nonPositiveInteger negativeInteger long int short byte nonNegativeInteger " +
    "unsignedLong unsignedInt unsignedShort unsignedByte positiveInteger"
  ).split(" ")
);

/** The local names of the facets of XSD 1.0, the elements in schema documents that apply them. */
const FACETS = new Set(
  (
    "length minLength maxLength pattern enumeration whiteSpace maxInclusive maxExclusive " +
    "minInclusive minExclusive totalDigits fractionDigits"
  ).split(" ")
);

/** The known types or facets that each attribute of conditional inclusion with QNames tests. */
const TESTED = new Map([
  ["typeAvailable", BUILT_IN_TYPES],
  ["typeUnavailable", BUILT_IN_TYPES],
  ["facetAvailable", FACETS],
  ["facetUnavailable", FACETS],
]);

/** The attributes of the root `xs:schema` that stay when the root itself is ignored. */
const KEPT_ON_ROOT = new Set(["targetNamespace", `{${VC_NAMESPACE}}minVersion`, `{${VC_NAMESPACE}}maxVersion`]);

/** The lexical form of `xs:decimal`. */
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * Compares a decimal with 1.0, the version of XSD that the generator reads.
 *
 * @param decimal - A value in the lexical form of `xs:decimal`
 * @returns A negative number if the decimal is less than 1.0, 0 if it is equal, and a positive
 * number if it is greater
 */
function compareWithVersion(decimal: string): number {
  const [integer = "", fraction = ""] = decimal.replace(/^[+-]/, "").split(".");
  const whole = integer.replace(/^0+/, "");
  if (decimal.startsWith("-") || whole === "") {
    return -1;
  }
  return whole === "1" && /^0*$/.test(fraction) ? 0 : 1;
}

/**
 * Resolves the items of a list of QNames.
 *
 * @param element - The element the attribute is on, whose namespace declarations apply
 * @param value - The value of the attribute
 * @returns The expanded name of each item as `{namespace}local`, or `undefined` if an item is not a
 * QName or its prefix is not declared
 */
function resolveQNames(element: Element, value: string): string[] | undefined {
  const names: string[] = [];
  for (const item of collapse(value).split(" ")) {
    if (item === "") {
      continue;
    }
    const colon = item.indexOf(":");
    const prefix = colon < 0 ? null : item.slice(0, colon);
    const local = item.slice(colon + 1);
    // The prefix xmlns is reserved and never bound to a namespace in a QName value.
    if (!isNCName(local) || (prefix !== null && (!isNCName(prefix) || prefix === "xmlns"))) {
      return undefined;
    }
    const namespace = element.lookupNamespaceURI(prefix);
    if (prefix !== null && namespace === null) {
      return undefined;
    }
    names.push(`{${namespace ?? ""}}${local}`);
  }
  return names;
}

/**
 * Decides what one attribute of conditional inclusion says about its element.
 *
 * @param element - The element the attribute is on
 * @param attribute - The attribute, in the namespace `vc`
 * @returns `true` if the element is ignored, `false` if it is kept, or a problem as text with its
 * severity if the attribute is not valid or not known
 */
function evaluate(element: Element, attribute: Attr): boolean | Pick<Problem, "severity" | "message"> {
  const where = `The attribute ${attribute.name}="${attribute.value}" of ${element.nodeName}`;
  const name = attribute.localName;
  if (name === "minVersion" || name === "maxVersion") {
    const value = collapse(attribute.value);
    if (!DECIMAL.test(value)) {
      return { severity: "error", message: `${where} is not a decimal.` };
    }
    const comparison = compareWithVersion(value);
    return name === "minVersion" ? comparison > 0 : comparison <= 0;
  }
  const set = TESTED.get(name);
  if (set === undefined) {
    return { severity: "warning", message: `${where} is not an attribute of conditional inclusion. It is ignored.` };
  }
  const names = resolveQNames(element, attribute.value);
  if (names === undefined) {
    return { severity: "error", message: `${where} is not a list of QNames with declared prefixes.` };
  }
  const isKnown = (expanded: string): boolean =>
    expanded.startsWith(`{${XSD_NAMESPACE}}`) && set.has(expanded.slice(XSD_NAMESPACE.length + 2));
  return name.endsWith("Unavailable") ? names.every(isKnown) : !names.every(isKnown);
}

/**
 * Evaluates the attributes of conditional inclusion of one element and of its descendants, and
 * removes the elements that are ignored.
 *
 * @param element - The element
 * @param document - The URI of the document, for the problems
 * @param problems - Receives the problems
 * @returns Whether the element itself is ignored
 */
function apply(element: Element, document: string, problems: Problem[]): boolean {
  let ignored = false;
  for (const attribute of element.attributes) {
    if (attribute.namespaceURI === VC_NAMESPACE) {
      const result = evaluate(element, attribute);
      if (typeof result === "boolean") {
        ignored ||= result;
      } else {
        problems.push({ ...result, document });
      }
    }
  }
  if (!ignored) {
    for (const child of [...element.children]) {
      if (apply(child, document, problems)) {
        element.removeChild(child);
      }
    }
  }
  return ignored;
}

/**
 * Applies conditional inclusion to a schema document, as a processor of XSD 1.0 does. The
 * elements that it ignores are removed with their descendants. If the `xs:schema` element itself
 * is ignored, it keeps only its namespace declarations, `targetNamespace`, `vc:minVersion` and
 * `vc:maxVersion`, and loses its children.
 *
 * @param schema - The `xs:schema` element of the document; it is changed in place
 * @param document - The URI of the document, for the problems
 * @returns The problems: an attribute value that is not valid is an error, an unknown attribute
 * of the namespace `vc` a warning
 */
export function applyConditionalInclusion(schema: Element, document: string): Problem[] {
  const problems: Problem[] = [];
  if (apply(schema, document, problems)) {
    for (const attribute of [...schema.attributes]) {
      const key =
        attribute.namespaceURI === null ? attribute.localName : `{${attribute.namespaceURI}}${attribute.localName}`;
      if (attribute.namespaceURI !== XMLNS_NAMESPACE && !KEPT_ON_ROOT.has(key)) {
        schema.removeAttributeNode(attribute);
      }
    }
    schema.replaceChildren();
  }
  return problems;
}
