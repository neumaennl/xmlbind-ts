import { readXmlDeclaration } from "./xml-declaration.js";

describe("readXmlDeclaration()", () => {
  test("should read the version and the encoding", () => {
    expect(readXmlDeclaration('<?xml version="1.0" encoding="ISO-8859-1"?><a/>')).toEqual({
      version: "1.0",
      encoding: "ISO-8859-1",
    });
  });

  test("should accept single quotes and white space around the equals signs", () => {
    expect(readXmlDeclaration("<?xml\tversion = '1.1'\r\n encoding\n=\t'utf-8' standalone='yes'?>")).toEqual({
      version: "1.1",
      encoding: "utf-8",
    });
  });

  test("should give no encoding for a declaration without one", () => {
    expect(readXmlDeclaration('<?xml version="1.0" standalone="no"?>')).toEqual({
      version: "1.0",
      encoding: undefined,
    });
  });

  test("should give nothing for a text without a declaration", () => {
    expect(readXmlDeclaration("<a/>")).toBeUndefined();
    expect(readXmlDeclaration(' <?xml version="1.0"?>')).toBeUndefined();
    expect(readXmlDeclaration('<?xml-stylesheet href="a.css"?>')).toBeUndefined();
  });

  test("should leave an encoding that is no EncName to the parser", () => {
    expect(readXmlDeclaration('<?xml version="1.0" encoding="8bit"?>')?.encoding).toBeUndefined();
  });
});
