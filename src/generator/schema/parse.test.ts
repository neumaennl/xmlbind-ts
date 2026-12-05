import { parseDocument, selectSchema } from "./parse.js";

const XS = 'xmlns:xs="http://www.w3.org/2001/XMLSchema"';

describe("parseDocument()", () => {
  test("should give the root element", () => {
    const root = parseDocument(`<?xml version="1.0"?><xs:schema ${XS} targetNamespace="urn:a"/>`);
    expect(root.localName).toBe("schema");
    expect(root.getAttribute("targetNamespace")).toBe("urn:a");
  });

  test("should apply the attribute defaults of the internal subset", () => {
    const text = `<!DOCTYPE xs:schema [<!ATTLIST xs:schema elementFormDefault CDATA "qualified">]><xs:schema ${XS}/>`;
    expect(parseDocument(text).getAttribute("elementFormDefault")).toBe("qualified");
  });

  test("should reject XML 1.1 and read another version 1.x as XML 1.0", () => {
    expect(() => parseDocument(`<?xml version="1.1"?><xs:schema ${XS}/>`)).toThrow(
      "The document is XML 1.1. Only XML 1.0 is supported."
    );
    expect(parseDocument(`<?xml version="1.2"?><xs:schema ${XS}/>`).localName).toBe("schema");
  });

  test("should reject a document that is not well-formed", () => {
    expect(() => parseDocument(`<xs:schema ${XS}>`)).toThrow(/^The document is not well-formed XML: /);
  });
});

describe("selectSchema()", () => {
  const wsdl = parseDocument(
    `<definitions xmlns="urn:wsdl"><types><xs:schema ${XS} id="a"/><xs:schema ${XS} id=" b "/></types>` +
      `<x id="c"/></definitions>`
  );

  test("should give the root of a document without a fragment identifier", () => {
    const root = parseDocument(`<xs:schema ${XS} id="a"/>`);
    expect(selectSchema(root, undefined)).toBe(root);
    expect(selectSchema(root, "a")).toBe(root);
  });

  test("should reject a document whose root is not xs:schema if there is no fragment identifier", () => {
    expect(() => selectSchema(wsdl, undefined)).toThrow(
      "The document is not a schema document: its root element is {urn:wsdl}definitions, not xs:schema."
    );
  });

  test("should give the xs:schema element that a bare name names by its id", () => {
    const [a, b] = wsdl.getElementsByTagNameNS("*", "schema");
    expect(selectSchema(wsdl, "a")).toBe(a);
    expect(selectSchema(wsdl, "b")).toBe(b);
  });

  test("should give nothing for a fragment identifier that names no xs:schema element", () => {
    expect(selectSchema(wsdl, "c")).toBeUndefined();
    expect(selectSchema(wsdl, "d")).toBeUndefined();
    expect(selectSchema(wsdl, "xpointer(id('a'))")).toBeUndefined();
  });
});
