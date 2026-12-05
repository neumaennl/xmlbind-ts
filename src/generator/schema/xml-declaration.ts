/**
 * Reads the version and the encoding from the XML declaration at the start of a document.
 */

/**
 * What the XML declaration of a document declares.
 */
export interface XmlDeclaration {
  /** The value of `version`, such as `1.0`. */
  readonly version: string;
  /** The value of `encoding`; `undefined` if the declaration has none. */
  readonly encoding: string | undefined;
}

/** White space as XML 1.0 defines it (`S`). */
const space = "[ \\t\\r\\n]";

/** `Eq` of XML 1.0: an equals sign with optional white space around it. */
const eq = `${space}*=${space}*`;

/**
 * The start of an XML declaration with its version and optional encoding. The encoding must be
 * an `EncName`; any other value is left to the parser, which reports it.
 */
const declaration = new RegExp(
  `^<\\?xml${space}+version${eq}(?:"([^"]*)"|'([^']*)')` +
    `(?:${space}+encoding${eq}(?:"([A-Za-z][A-Za-z0-9._-]*)"|'([A-Za-z][A-Za-z0-9._-]*)'))?`
);

/**
 * Reads the XML declaration at the start of a text. Only the version and the encoding are read;
 * the parser checks the declaration as a whole.
 *
 * @param text - The text of the document, without a byte order mark
 * @returns The version and the encoding, or `undefined` if the text does not start with an XML
 * declaration
 */
export function readXmlDeclaration(text: string): XmlDeclaration | undefined {
  const match = declaration.exec(text);
  if (match === null) {
    return undefined;
  }
  return { version: match[1] ?? match[2] ?? "", encoding: match[3] ?? match[4] };
}
