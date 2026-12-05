import { decodeDocument } from "./decode.js";

/**
 * Builds a document from an XML declaration and the bytes of its content.
 *
 * @param encoding - The encoding to declare; `undefined` for a document without a declaration
 * @param content - The bytes after the declaration
 * @returns The bytes of the document
 */
function declared(encoding: string | undefined, content: readonly number[]): Uint8Array {
  const declaration = encoding === undefined ? "" : `<?xml version="1.0" encoding="${encoding}"?>`;
  return Uint8Array.from([...Buffer.from(`${declaration}<a>`, "latin1"), ...content, ...Buffer.from("</a>")]);
}

/**
 * Encodes a text as UTF-16.
 *
 * @param text - The text
 * @param order - The byte order
 * @param bom - Whether the bytes start with a byte order mark
 * @returns The bytes
 */
function utf16(text: string, order: "le" | "be", bom: boolean): Uint8Array {
  const bytes = Buffer.from((bom ? "\uFEFF" : "") + text, "utf16le");
  return order === "le" ? bytes : bytes.swap16();
}

describe("decodeDocument()", () => {
  test("should decode UTF-8 without a declaration", () => {
    expect(decodeDocument(Buffer.from("<a>\u00E9\u20AC</a>"))).toBe("<a>\u00E9\u20AC</a>");
  });

  test("should remove the byte order mark of UTF-8", () => {
    expect(decodeDocument(Buffer.from('\uFEFF<?xml version="1.0" encoding="UTF-8"?><a/>'))).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><a/>'
    );
  });

  test.each(["le", "be"] as const)("should decode UTF-16 %s with a byte order mark", (order) => {
    expect(decodeDocument(utf16("<a>\u00E9</a>", order, true))).toBe("<a>\u00E9</a>");
    expect(decodeDocument(utf16('<?xml version="1.0" encoding="UTF-16"?><a/>', order, true))).toBe(
      '<?xml version="1.0" encoding="UTF-16"?><a/>'
    );
  });

  test("should decode UTF-16 without a byte order mark if the declaration names the byte order", () => {
    const text = '<?xml version="1.0" encoding="UTF-16BE"?><a/>';
    expect(decodeDocument(utf16(text, "be", false))).toBe(text);
  });

  test("should decode a document that has no >, which therefore has no complete XML declaration", () => {
    expect(decodeDocument(utf16("<a", "le", true))).toBe("<a");
    expect(decodeDocument(utf16("<a", "be", true))).toBe("<a");
  });

  test("should decode an encoding that TextDecoder supports", () => {
    expect(decodeDocument(declared("ISO-8859-2", [0xa1]))).toContain("<a>\u0104</a>");
    expect(decodeDocument(declared("GB18030", [0xa4, 0xa2]))).toContain("<a>\u3042</a>");
  });

  test("should decode the bytes 0x80 to 0x9F of ISO-8859-1, -9 and -11 as C1 control characters", () => {
    expect(decodeDocument(declared("ISO-8859-1", [0x80, 0x9f, 0xe9]))).toContain("<a>\u0080\u009F\u00E9</a>");
    expect(decodeDocument(declared("latin5", [0x80, 0xd0]))).toContain("<a>\u0080\u011E</a>");
    expect(decodeDocument(declared("ISO-8859-11", [0x85, 0xa1]))).toContain("<a>\u0085\u0E01</a>");
  });

  test("should decode windows-1252 as windows-1252", () => {
    expect(decodeDocument(declared("windows-1252", [0x80]))).toContain("<a>\u20AC</a>");
  });

  test("should decode US-ASCII, also with names that TextDecoder does not know", () => {
    expect(decodeDocument(declared("US-ASCII", [0x41]))).toContain("<a>A</a>");
    expect(decodeDocument(declared("us", [0x41]))).toContain("<a>A</a>");
  });

  test("should reject bytes that are not valid in the encoding", () => {
    expect(() => decodeDocument(declared(undefined, [0xff]))).toThrow(
      'The document has bytes that are not valid in the encoding "UTF-8".'
    );
    const ascii = declared("US-ASCII", [0x80]);
    expect(() => decodeDocument(ascii)).toThrow(
      `The byte 0x80 at offset ${ascii.indexOf(0x80)} is not valid in the encoding "us-ascii".`
    );
    const thai = declared("ISO-8859-11", [0xdb]);
    expect(() => decodeDocument(thai)).toThrow(
      `The byte 0xdb at offset ${thai.indexOf(0xdb)} is not valid in the encoding "iso-8859-11".`
    );
  });

  test.each([
    ["UTF-32", [0x00, 0x00, 0xfe, 0xff, 0x00, 0x00, 0x00, 0x3c]],
    ["UTF-32", [0x3c, 0x00, 0x00, 0x00]],
    ["EBCDIC", [0x4c, 0x6f, 0xa7, 0x94]],
  ])("should reject a document in %s", (encoding, bytes) => {
    expect(() => decodeDocument(Uint8Array.from(bytes))).toThrow(
      `The document is in ${encoding}, which is not supported.`
    );
  });

  test.each([
    "UTF-7",
    "x-user-defined",
    "ISO-2022-KR",
    "Shift_JIS",
    "EUC-JP",
    "ISO-2022-JP",
    "EUC-KR",
    "GB2312",
    "GBK",
    "Big5",
    "KOI8-U",
    "TIS-620",
  ])("should reject the encoding %s, which TextDecoder does not support or decodes as a larger one", (encoding) => {
    expect(() => decodeDocument(declared(encoding, []))).toThrow(
      `The encoding "${encoding.toLowerCase()}" is not supported.`
    );
  });

  test("should reject a declaration that contradicts the byte order mark", () => {
    expect(() => decodeDocument(Buffer.from('\uFEFF<?xml version="1.0" encoding="ISO-8859-1"?><a/>'))).toThrow(
      'The document starts with a byte order mark of UTF-8, but declares the encoding "iso-8859-1".'
    );
    expect(() => decodeDocument(utf16('<?xml version="1.0" encoding="UTF-16BE"?><a/>', "le", true))).toThrow(
      'The document starts with a byte order mark of UTF-16LE, but declares the encoding "utf-16be".'
    );
  });

  test("should reject UTF-16 without a byte order mark unless the declaration names the byte order", () => {
    expect(() => decodeDocument(utf16('<?xml version="1.0" encoding="UTF-16"?><a/>', "le", false))).toThrow(
      'The document starts with the bytes of UTF-16LE without a byte order mark, but declares the encoding "utf-16".'
    );
    expect(() => decodeDocument(utf16('<?xml version="1.0"?><a/>', "be", false))).toThrow(
      "The document starts with the bytes of UTF-16BE without a byte order mark, but declares no encoding."
    );
  });

  test("should reject a declaration of UTF-16 in a document whose bytes are not UTF-16", () => {
    expect(() => decodeDocument(declared("UTF-16", []))).toThrow(
      'The document starts with ASCII characters in single bytes, but declares the encoding "utf-16".'
    );
  });
});
