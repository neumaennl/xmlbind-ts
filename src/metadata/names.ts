/**
 * Checks the XML names that the decorators record, so that a wrong name fails when the class is
 * defined instead of later in the binder.
 */

/**
 * The characters that can start an XML name, without the colon (`NameStartChar` of XML 1.0,
 * fifth edition), except the zero-width non-joiner and joiner, which `joiners` adds.
 */
const nameStart =
  "A-Z_a-z\\u{C0}-\\u{D6}\\u{D8}-\\u{F6}\\u{F8}-\\u{2FF}\\u{370}-\\u{37D}\\u{37F}-\\u{1FFF}" +
  "\\u{2070}-\\u{218F}\\u{2C00}-\\u{2FEF}\\u{3001}-\\u{D7FF}\\u{F900}-\\u{FDCF}\\u{FDF0}-\\u{FFFD}\\u{10000}-\\u{EFFFF}";

/**
 * The characters that can follow in an XML name, without the colon (`NameChar` of XML 1.0, fifth
 * edition). The combining marks come first: after another character, a character class would
 * read them as one combined character.
 */
const nameRest = `\\u{300}-\\u{36F}${nameStart}\\-.0-9\\u{B7}\\u{203F}-\\u{2040}`;

/**
 * The zero-width non-joiner and joiner, which XML names allow. They are outside the character
 * classes, because a character class would combine them with the character before them.
 */
const joiners = "\\u{200C}|\\u{200D}";

/**
 * An XML name without a colon, an `NCName` of Namespaces in XML 1.0.
 */
const ncName = new RegExp(`^(?:[${nameStart}]|${joiners})(?:[${nameRest}]|${joiners})*$`, "u");

/**
 * Checks whether a text is an XML name without a colon.
 *
 * @param name - The text
 * @returns Whether the text is an `NCName` of Namespaces in XML 1.0
 */
export function isNCName(name: string): boolean {
  return ncName.test(name);
}

/**
 * The namespace of namespace declarations, which no element or attribute can be in.
 */
export const xmlnsNamespace = "http://www.w3.org/2000/xmlns/";

/**
 * Checks a local name that a decorator records.
 *
 * @param decorator - The decorator, for the message, such as `@XmlAttribute`
 * @param where - What the decorator is used on, for the message, such as `the field "lang"`
 * @param localName - The local name
 * @throws An {@link Error} if the local name is no `NCName`, for example because it is empty or
 * has a prefix
 */
function checkLocalName(decorator: string, where: string, localName: string): void {
  if (!isNCName(localName)) {
    throw new Error(
      `${decorator} on ${where}: "${localName}" is no valid local name. A local name is an XML name without a prefix; the namespace is an option of its own.`
    );
  }
}

/**
 * Checks a namespace that a decorator records.
 *
 * @param decorator - The decorator, for the message, such as `@XmlType`
 * @param where - What the decorator is used on, for the message, such as `the class "Order"`
 * @param namespace - The namespace; `undefined` if the decorator gives none
 * @throws An {@link Error} if the namespace is the one of namespace declarations
 */
export function checkNamespace(decorator: string, where: string, namespace: string | undefined): void {
  if (namespace === xmlnsNamespace) {
    throw new Error(`${decorator} on ${where}: no element or attribute can be in the namespace ${xmlnsNamespace}.`);
  }
}

/**
 * Checks the qualified name that a decorator records.
 *
 * @param decorator - The decorator, for the message, such as `@XmlAttribute`
 * @param where - What the decorator is used on, for the message, such as `the field "lang"`
 * @param localName - The local name
 * @param namespace - The namespace; `undefined` if the decorator gives none
 * @throws An {@link Error} if the local name is no `NCName`, or if the namespace is the one of
 * namespace declarations
 */
export function checkName(decorator: string, where: string, localName: string, namespace: string | undefined): void {
  checkLocalName(decorator, where, localName);
  checkNamespace(decorator, where, namespace);
}
