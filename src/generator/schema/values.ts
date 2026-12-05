/**
 * Reads attribute values of schema documents as XSD sees them: as their actual values, after the
 * white space of their type has been normalized.
 */

import type { Element } from "slimdom";

/**
 * Normalizes white space as the `whiteSpace` facet `collapse` does: removes it at both ends and
 * replaces every run of it with one space. Most types of XSD collapse, such as `xs:anyURI`,
 * `xs:decimal` and the lists.
 *
 * @param value - The value of an attribute
 * @returns The collapsed value
 */
export function collapse(value: string): string {
  return value.replace(/[ \t\r\n]+/g, " ").replace(/^ | $/g, "");
}

/**
 * Reads an attribute without a namespace whose type collapses white space, such as
 * `targetNamespace` or `schemaLocation`.
 *
 * @param element - The element
 * @param name - The local name of the attribute
 * @returns The collapsed value, or `null` if the element has no such attribute
 */
export function collapsedAttribute(element: Element, name: string): string | null {
  const value = element.getAttribute(name);
  return value === null ? null : collapse(value);
}
