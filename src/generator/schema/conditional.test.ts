import { applyConditionalInclusion } from "./conditional.js";
import { parseDocument } from "./parse.js";

const NAMESPACES = 'xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:vc="http://www.w3.org/2007/XMLSchema-versioning"';

/**
 * Applies conditional inclusion to a schema document with one `xs:element` per attribute list.
 *
 * @param attributes - The attributes of each `xs:element`, which is named after its position
 * @returns The names of the elements that are kept, and the problems
 */
function apply(...attributes: string[]): { kept: string[]; problems: string[] } {
  const elements = attributes.map((value, index) => `<xs:element name="e${index}" ${value}/>`).join("");
  const schema = parseDocument(`<xs:schema ${NAMESPACES} xmlns:p="urn:p">${elements}</xs:schema>`);
  const problems = applyConditionalInclusion(schema, "file:///a.xsd");
  return {
    kept: schema.children.map((child) => child.getAttribute("name") ?? ""),
    problems: problems.map((problem) => `${problem.severity}: ${problem.message}`),
  };
}

describe("applyConditionalInclusion()", () => {
  test("should keep an element if minVersion <= 1.0 < maxVersion", () => {
    const result = apply(
      'vc:minVersion="1.0"',
      'vc:minVersion="1.1"',
      'vc:minVersion="0.9" vc:maxVersion="1.1"',
      'vc:maxVersion="1.0"',
      'vc:maxVersion=" 1.00001 "',
      'vc:minVersion="-2" vc:maxVersion="01.000"',
      'vc:minVersion=".5"'
    );
    expect(result).toEqual({ kept: ["e0", "e2", "e4", "e6"], problems: [] });
  });

  test("should keep an element if all types or facets it names are known to XSD 1.0", () => {
    const result = apply(
      'vc:typeAvailable="xs:string xs:anyType"',
      'vc:typeAvailable="xs:dateTimeStamp"',
      'vc:typeAvailable=""',
      'vc:facetAvailable="xs:pattern"',
      'vc:facetAvailable="xs:assertion"',
      'vc:typeAvailable="p:string"',
      'vc:typeAvailable=" xs:string\t\n xs:int "'
    );
    expect(result).toEqual({ kept: ["e0", "e2", "e3", "e6"], problems: [] });
  });

  test("should resolve the prefix xml without a declaration", () => {
    const result = apply('vc:typeAvailable="xml:lang"', 'vc:typeUnavailable="xml:lang"');
    expect(result).toEqual({ kept: ["e1"], problems: [] });
  });

  test("should resolve a name without a prefix with the default namespace", () => {
    const elements =
      '<xs:element name="e0" vc:typeAvailable="string"/><xs:element name="e1" vc:typeAvailable="string" xmlns=""/>';
    const schema = parseDocument(
      `<xs:schema ${NAMESPACES} xmlns="http://www.w3.org/2001/XMLSchema">${elements}</xs:schema>`
    );
    expect(applyConditionalInclusion(schema, "file:///a.xsd")).toEqual([]);
    expect(schema.children.map((child) => child.getAttribute("name"))).toEqual(["e0"]);
  });

  test("should ignore an element if all types or facets it names as unavailable are known to XSD 1.0", () => {
    const result = apply(
      'vc:typeUnavailable="xs:dateTimeStamp"',
      'vc:typeUnavailable="xs:string xs:dateTimeStamp"',
      'vc:typeUnavailable="xs:string"',
      'vc:typeUnavailable=""',
      'vc:facetUnavailable="xs:explicitTimezone"',
      'vc:facetUnavailable="xs:totalDigits"'
    );
    expect(result).toEqual({ kept: ["e0", "e1", "e4"], problems: [] });
  });

  test("should remove the descendants of an ignored element and evaluate those of a kept one", () => {
    const schema = parseDocument(
      `<xs:schema ${NAMESPACES}><xs:complexType name="t"><xs:sequence>` +
        `<xs:element name="a" vc:minVersion="1.1"/><xs:element name="b"/>` +
        `</xs:sequence></xs:complexType><xs:simpleType name="s" vc:minVersion="2"><xs:restriction/></xs:simpleType></xs:schema>`
    );
    applyConditionalInclusion(schema, "file:///a.xsd");
    expect(schema.children.map((child) => child.getAttribute("name"))).toEqual(["t"]);
    expect(schema.getElementsByTagNameNS("*", "element").map((element) => element.getAttribute("name"))).toEqual(["b"]);
  });

  test("should keep only the namespace declarations, targetNamespace and the versions of an ignored xs:schema", () => {
    const schema = parseDocument(
      `<xs:schema ${NAMESPACES} targetNamespace="urn:t" elementFormDefault="qualified" vc:minVersion="1.1" vc:maxVersion="2">` +
        `<xs:include schemaLocation="b.xsd"/></xs:schema>`
    );
    expect(applyConditionalInclusion(schema, "file:///a.xsd")).toEqual([]);
    expect(schema.attributes.map((attribute) => attribute.name)).toEqual([
      "xmlns:xs",
      "xmlns:vc",
      "targetNamespace",
      "vc:minVersion",
      "vc:maxVersion",
    ]);
    expect(schema.childNodes).toEqual([]);
  });

  test("should report values that are not valid as errors and keep their element", () => {
    const result = apply(
      'vc:minVersion="1.x"',
      'vc:typeAvailable="q:string"',
      'vc:facetAvailable="xs:a:b"',
      'vc:typeUnavailable="xmlns:string"'
    );
    expect(result).toEqual({
      kept: ["e0", "e1", "e2", "e3"],
      problems: [
        'error: The attribute vc:minVersion="1.x" of xs:element is not a decimal.',
        'error: The attribute vc:typeAvailable="q:string" of xs:element is not a list of QNames with declared prefixes.',
        'error: The attribute vc:facetAvailable="xs:a:b" of xs:element is not a list of QNames with declared prefixes.',
        'error: The attribute vc:typeUnavailable="xmlns:string" of xs:element is not a list of QNames with declared prefixes.',
      ],
    });
  });

  test("should warn about other attributes of the namespace vc", () => {
    expect(apply('vc:other="x"')).toEqual({
      kept: ["e0"],
      problems: [
        'warning: The attribute vc:other="x" of xs:element is not an attribute of conditional inclusion. It is ignored.',
      ],
    });
  });
});
