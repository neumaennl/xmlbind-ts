/**
 * Turns the bytes of a schema document into text: detects the encoding as XML 1.0 describes it
 * (Appendix F), checks it against the byte order mark and decodes the bytes.
 *
 * Decoding uses the platform's `TextDecoder`, which follows the WHATWG encoding standard. That
 * standard decodes some ISO encodings as Windows code pages, for example `ISO-8859-1` and
 * `US-ASCII` as `windows-1252`. These differ in the bytes 0x80 to 0x9F, which are the C1 control
 * characters in the ISO encodings, and `US-ASCII` has no bytes above 0x7F. This module decodes
 * these encodings itself, as XML means them.
 *
 * The standard also decodes some multi-byte encodings as larger encodings, for example `GB2312` as
 * `GBK` and `EUC-KR` as `windows-949`. They would accept bytes that are not valid in the declared
 * encoding, which XML 1.0 makes a fatal error (section 4.3.3), so they are not supported.
 */

import { readXmlDeclaration } from "./xml-declaration.js";

/**
 * The encodings that the first bytes of a document can show (Appendix F of XML 1.0). `utf-8`
 * stands for every encoding that writes the ASCII characters as single bytes.
 */
type Family = "utf-8" | "utf-16le" | "utf-16be";

/**
 * What the first bytes of a document show.
 */
interface Detected {
  /** The encoding family of the document. */
  readonly family: Family;
  /** The length of the byte order mark; 0 if there is none. */
  readonly bomLength: number;
}

/** The first bytes of documents whose encoding is detected, as hex, in the order of Appendix F. */
const signatures: ReadonlyArray<readonly [string, Detected | string]> = [
  ["0000feff", "UTF-32"],
  ["fffe0000", "UTF-32"],
  ["0000fffe", "UTF-32"],
  ["feff0000", "UTF-32"],
  ["0000003c", "UTF-32"],
  ["3c000000", "UTF-32"],
  ["00003c00", "UTF-32"],
  ["003c0000", "UTF-32"],
  ["feff", { family: "utf-16be", bomLength: 2 }],
  ["fffe", { family: "utf-16le", bomLength: 2 }],
  ["efbbbf", { family: "utf-8", bomLength: 3 }],
  ["003c003f", { family: "utf-16be", bomLength: 0 }],
  ["3c003f00", { family: "utf-16le", bomLength: 0 }],
  ["4c6fa794", "EBCDIC"],
];

/** The names of `US-ASCII` (IANA) and the WHATWG label `ascii`, in lower case. */
const asciiLabels = new Set([
  "us-ascii",
  "ascii",
  "iso-ir-6",
  "ansi_x3.4-1968",
  "ansi_x3.4-1986",
  "iso646-us",
  "us",
  "ibm367",
  "cp367",
  "csascii",
]);

/**
 * The Windows code pages that the WHATWG encoding standard uses for ISO encodings:
 * `ISO-8859-1` for `windows-1252`, `ISO-8859-9` for `windows-1254` and `ISO-8859-11` for
 * `windows-874`.
 */
const isoAsWindows = new Set(["windows-1252", "windows-1254", "windows-874"]);

/** The labels of these code pages that name the Windows code page itself, in lower case. */
const windowsLabels = new Set([
  "windows-1252",
  "cp1252",
  "x-cp1252",
  "windows-1254",
  "cp1254",
  "x-cp1254",
  "windows-874",
  "dos-874",
]);

/**
 * The WHATWG names of the encodings that `TextDecoder` decodes as larger encodings: with the
 * extensions of vendors (Japanese, Korean, Chinese), with Hong Kong characters (Big5) or with
 * Belarusian letters (KOI8-U). Every label with one of these names is rejected.
 */
const decodedAsLarger = new Set(["shift_jis", "euc-jp", "iso-2022-jp", "euc-kr", "gbk", "big5", "koi8-u"]);

/**
 * The labels that `TextDecoder` decodes as a larger encoding of another name: `TIS-620` as
 * `windows-874`, which has the no-break space 0xA0 that TIS-620 lacks.
 */
const labelsDecodedAsLarger = new Set(["tis-620"]);

/** The labels of UTF-16 that do not name a byte order, in lower case. */
const utf16Labels = new Set(["utf-16", "ucs-2", "iso-10646-ucs-2", "csunicode", "unicode"]);

/** The characters of each ISO encoding that this module decodes itself, by byte. */
const isoTables = new Map<string, ReadonlyArray<string | undefined>>();

/**
 * Detects the encoding family from the first bytes of a document.
 *
 * @param bytes - The bytes of the document
 * @returns The family and the length of the byte order mark
 * @throws An {@link Error} if the document is in UTF-32 or EBCDIC, which are not supported
 */
function detect(bytes: Uint8Array): Detected {
  const start = Array.from(bytes.subarray(0, 4), (byte) => byte.toString(16).padStart(2, "0")).join("");
  for (const [signature, detected] of signatures) {
    if (start.startsWith(signature)) {
      if (typeof detected === "string") {
        throw new Error(`The document is in ${detected}, which is not supported.`);
      }
      return detected;
    }
  }
  return { family: "utf-8", bomLength: 0 };
}

/**
 * Finds the WHATWG name of an encoding.
 *
 * @param label - The encoding as the document declares it, in lower case
 * @returns The WHATWG name, such as `windows-1252`
 * @throws An {@link Error} if `TextDecoder` does not support the encoding, or decodes it as a
 * larger encoding
 */
function whatwgName(label: string): string {
  let name: string;
  try {
    name = new TextDecoder(label).encoding;
  } catch {
    name = "";
  }
  if (name === "" || name === "x-user-defined" || decodedAsLarger.has(name) || labelsDecodedAsLarger.has(label)) {
    throw new Error(`The encoding "${label}" is not supported.`);
  }
  return name;
}

/**
 * Describes what the first bytes of a document show, for a message.
 *
 * @param detected - What the first bytes show
 * @returns The description, such as `a byte order mark of UTF-16LE`
 */
function describeStart(detected: Detected): string {
  if (detected.bomLength > 0) {
    return `a byte order mark of ${detected.family.toUpperCase()}`;
  }
  if (detected.family === "utf-8") {
    return "ASCII characters in single bytes";
  }
  return `the bytes of ${detected.family.toUpperCase()} without a byte order mark`;
}

/**
 * Checks that the declared encoding agrees with the byte order mark and with the first bytes.
 *
 * @param detected - What the first bytes show
 * @param label - The declared encoding in lower case; `undefined` if there is none
 * @param name - The WHATWG name of the declared encoding; `undefined` if there is none
 * @throws An {@link Error} if they contradict each other
 */
function checkAgreement(detected: Detected, label: string | undefined, name: string | undefined): void {
  const { family, bomLength } = detected;
  const isUtf16 = name === "utf-16le" || name === "utf-16be";
  let agrees: boolean;
  if (family === "utf-8") {
    agrees = bomLength === 0 ? !isUtf16 : name === undefined || name === "utf-8";
  } else if (bomLength > 0) {
    agrees = name === undefined || name === family || (label !== undefined && utf16Labels.has(label));
  } else {
    agrees = name === family && label !== undefined && !utf16Labels.has(label);
  }
  if (!agrees) {
    const declared = label === undefined ? "no encoding" : `the encoding "${label}"`;
    throw new Error(`The document starts with ${describeStart(detected)}, but declares ${declared}.`);
  }
}

/**
 * Gives the characters of an ISO encoding that `TextDecoder` decodes as a Windows code page.
 *
 * @param name - The WHATWG name of the code page, such as `windows-1252`
 * @returns The character of each byte; `undefined` for a byte that the encoding does not define
 */
function isoTable(name: string): ReadonlyArray<string | undefined> {
  let table = isoTables.get(name);
  if (table === undefined) {
    const decoder = new TextDecoder(name, { fatal: true });
    table = Array.from({ length: 256 }, (_, byte) => {
      if (byte >= 0x80 && byte <= 0x9f) {
        return String.fromCharCode(byte);
      }
      try {
        return decoder.decode(Uint8Array.of(byte));
      } catch {
        return undefined;
      }
    });
    isoTables.set(name, table);
  }
  return table;
}

/**
 * Decodes bytes in a single-byte encoding with a table.
 *
 * @param bytes - The bytes
 * @param table - The character of each byte; `undefined` for a byte the encoding does not define
 * @param label - The encoding, for the message
 * @returns The text
 * @throws An {@link Error} if a byte is not defined in the encoding
 */
function decodeWithTable(bytes: Uint8Array, table: ReadonlyArray<string | undefined>, label: string): string {
  const chars: string[] = [];
  for (const [offset, byte] of bytes.entries()) {
    const char = table[byte];
    if (char === undefined) {
      throw new Error(`The byte 0x${byte.toString(16)} at offset ${offset} is not valid in the encoding "${label}".`);
    }
    chars.push(char);
  }
  return chars.join("");
}

/**
 * Finds the bytes that hold the XML declaration: the bytes up to and including the first `>`,
 * which ends the declaration because none of its values can contain one.
 *
 * @param bytes - The bytes of the document, without the byte order mark
 * @param family - The encoding family that the first bytes show
 * @returns The bytes up to the first `>`, or all bytes if there is none
 */
function declarationBytes(bytes: Uint8Array, family: Family): Uint8Array {
  if (family === "utf-8") {
    const end = bytes.indexOf(0x3e);
    return end < 0 ? bytes : bytes.subarray(0, end + 1);
  }
  const [high, low] = family === "utf-16be" ? [0, 1] : [1, 0];
  for (let index = 0; index + 1 < bytes.length; index += 2) {
    if (bytes[index + low] === 0x3e && bytes[index + high] === 0) {
      return bytes.subarray(0, index + 2);
    }
  }
  return bytes;
}

/**
 * Decodes the bytes of a document as XML 1.0 describes it. Without a byte order mark and an
 * encoding declaration, the document is UTF-8.
 *
 * @param bytes - The bytes of the document
 * @returns The text of the document, without the byte order mark
 * @throws An {@link Error} if the encoding is not supported, contradicts the byte order mark, or
 * the bytes are not valid in it
 */
export function decodeDocument(bytes: Uint8Array): string {
  const detected = detect(bytes);
  const body = bytes.subarray(detected.bomLength);
  const head = new TextDecoder(detected.family, { ignoreBOM: true }).decode(declarationBytes(body, detected.family));
  const label = readXmlDeclaration(head)?.encoding?.toLowerCase();
  if (label === undefined) {
    checkAgreement(detected, undefined, undefined);
    return decodeStrictly(body, detected.family, "UTF-8");
  }
  if (asciiLabels.has(label)) {
    checkAgreement(detected, label, "us-ascii");
    return decodeWithTable(body, isoTable("windows-1252").slice(0, 0x80), label);
  }
  const name = whatwgName(label);
  checkAgreement(detected, label, name);
  if (isoAsWindows.has(name) && !windowsLabels.has(label)) {
    return decodeWithTable(body, isoTable(name), label);
  }
  // The label "UTF-16" gives "utf-16le"; the byte order comes from the bytes.
  return decodeStrictly(body, detected.family === "utf-8" ? name : detected.family, label);
}

/**
 * Decodes bytes with `TextDecoder`, which fails on bytes that are not valid in the encoding.
 *
 * @param bytes - The bytes, without the byte order mark
 * @param name - The WHATWG name of the encoding
 * @param label - The encoding, for the message
 * @returns The text
 * @throws An {@link Error} if the bytes are not valid in the encoding
 */
function decodeStrictly(bytes: Uint8Array, name: string, label: string): string {
  try {
    return new TextDecoder(name, { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error(`The document has bytes that are not valid in the encoding "${label}".`);
  }
}
