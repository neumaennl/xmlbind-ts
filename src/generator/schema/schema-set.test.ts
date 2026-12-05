import { loadSchemaSet, type SchemaSet } from "./schema-set.js";
import type { LoadedResource, Loader } from "./types.js";

/**
 * A made-up base URI without meaning. The documents of the tests are kept below it, so that their
 * relative `schemaLocation`s can be resolved against it and the results compared with it.
 */
const BASE = "file:///s/";

/**
 * Builds a schema document.
 *
 * @param attributes - The attributes of `xs:schema`, such as `targetNamespace="urn:a"`
 * @param content - The children of `xs:schema`
 * @returns The text of the document
 */
function schema(attributes: string, content = ""): string {
  return `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" ${attributes}>${content}</xs:schema>`;
}

/**
 * Creates a loader for documents in memory, below `file:///s/`.
 *
 * @param files - The text of each document, by its path below `file:///s/`
 * @param aliases - Paths that are read from another path, as a catalog would map them
 * @param namespaces - The path of the document of each namespace
 * @returns The loader
 */
function memoryLoader(
  files: Readonly<Record<string, string>>,
  aliases: Readonly<Record<string, string>> = {},
  namespaces: Readonly<Record<string, string>> = {}
): Loader {
  return {
    load(uri): Promise<LoadedResource | undefined> {
      const path = uri.slice(BASE.length);
      const read = aliases[path] ?? path;
      const text = files[read];
      return Promise.resolve(text === undefined ? undefined : { uri: BASE + read, bytes: Buffer.from(text) });
    },
    locate(namespace): string | undefined {
      const path = namespaces[namespace];
      return path === undefined ? undefined : BASE + path;
    },
  };
}

/**
 * Describes a schema set briefly: each document as `path@namespace`, each problem as
 * `severity path: message`.
 *
 * @param set - The schema set
 * @returns The documents and the problems
 */
function describeSet(set: SchemaSet): { documents: string[]; problems: string[] } {
  const path = (uri: string): string => uri.replace(BASE, "");
  return {
    documents: set.documents.map((document) => `${path(document.uri)}@${document.namespace ?? "-"}`),
    problems: set.problems.map((problem) => `${problem.severity} ${path(problem.document)}: ${problem.message}`),
  };
}

/**
 * Loads a schema set from documents in memory, starting at `a.xsd`.
 *
 * @param files - The text of each document, by its path below `file:///s/`
 * @param aliases - Paths that are read from another path
 * @param namespaces - The path of the document of each namespace
 * @returns The documents and the problems
 */
async function load(
  files: Readonly<Record<string, string>>,
  aliases?: Readonly<Record<string, string>>,
  namespaces?: Readonly<Record<string, string>>
): Promise<{ documents: string[]; problems: string[] }> {
  return describeSet(await loadSchemaSet([`${BASE}a.xsd`], memoryLoader(files, aliases, namespaces)));
}

const A = 'targetNamespace="urn:a"';
const B = 'targetNamespace="urn:b"';

describe("loadSchemaSet()", () => {
  test("should give the documents depth first in document order, each once", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:include schemaLocation="b.xsd"/><xs:include schemaLocation="c.xsd"/>'),
      "b.xsd": schema(A, '<xs:include schemaLocation="c.xsd"/><xs:include schemaLocation="a.xsd"/>'),
      "c.xsd": schema(A),
    });
    expect(result).toEqual({ documents: ["a.xsd@urn:a", "b.xsd@urn:a", "c.xsd@urn:a"], problems: [] });
  });

  test("should read a chameleon document once per namespace it is included into", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:include schemaLocation="c.xsd"/><xs:import namespace="urn:b" schemaLocation="b.xsd"/>'),
      "b.xsd": schema(B, '<xs:include schemaLocation="c.xsd"/>'),
      "c.xsd": schema("", '<xs:include schemaLocation="d.xsd"/>'),
      "d.xsd": schema(""),
    });
    expect(result.documents).toEqual([
      "a.xsd@urn:a",
      "c.xsd@urn:a",
      "d.xsd@urn:a",
      "b.xsd@urn:b",
      "c.xsd@urn:b",
      "d.xsd@urn:b",
    ]);
  });

  test("should follow every import, also of a namespace that was read already", async () => {
    const result = await load({
      "a.xsd": schema(
        A,
        '<xs:import namespace="urn:b" schemaLocation="b.xsd"/><xs:import namespace="urn:b" schemaLocation="c.xsd"/>'
      ),
      "b.xsd": schema(B),
      "c.xsd": schema(B),
    });
    expect(result.documents).toEqual(["a.xsd@urn:a", "b.xsd@urn:b", "c.xsd@urn:b"]);
  });

  test("should identify a document by the URI it was read from and resolve its locations against it", async () => {
    const result = await load(
      {
        "a.xsd": schema(A, '<xs:include schemaLocation="b.xsd"/><xs:include schemaLocation="dir/b.xsd#"/>'),
        "dir/b.xsd": schema(A, '<xs:include schemaLocation="c.xsd"/>'),
        "dir/c.xsd": schema(A),
      },
      { "b.xsd": "dir/b.xsd" }
    );
    expect(result).toEqual({ documents: ["a.xsd@urn:a", "dir/b.xsd@urn:a", "dir/c.xsd@urn:a"], problems: [] });
  });

  test("should record the document that each reference read", async () => {
    const loader = memoryLoader({
      "a.xsd": schema(A, '<xs:annotation/><xs:import namespace="urn:b" schemaLocation="b.xsd"/>'),
      "b.xsd": schema(B),
    });
    const [a, b] = (await loadSchemaSet([`${BASE}a.xsd`], loader)).documents;
    expect([...a!.references].map(([element, document]) => [element.localName, document])).toEqual([["import", b]]);
  });

  test("should warn about documents that cannot be loaded, unless an entry or a redefinition needs them", async () => {
    const result = await load({
      "a.xsd": schema(
        A,
        '<xs:include schemaLocation="x.xsd"/><xs:import namespace="urn:b" schemaLocation="y.xsd"/>' +
          '<xs:redefine schemaLocation="z.xsd"><xs:annotation/></xs:redefine>' +
          '<xs:redefine schemaLocation="w.xsd"><xs:simpleType name="t"/></xs:redefine>'
      ),
    });
    expect(result.problems).toEqual([
      'warning a.xsd: The xs:include of "x.xsd" could not be loaded: it is skipped.',
      'warning a.xsd: The xs:import of "y.xsd" could not be loaded: it is skipped.',
      'warning a.xsd: The xs:redefine of "z.xsd" could not be loaded: it is skipped.',
      'error a.xsd: The xs:redefine of "w.xsd" could not be loaded: it redefines components, so it needs the document.',
    ]);
    expect((await load({})).problems).toEqual(["error a.xsd: The entry document could not be loaded."]);
  });

  test("should report a document that is no schema document once, as an error", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:include schemaLocation="b.xml"/><xs:include schemaLocation="b.xml"/>'),
      "b.xml": "<b/>",
    });
    expect(result).toEqual({
      documents: ["a.xsd@urn:a"],
      problems: ["error b.xml: The document is not a schema document: its root element is {}b, not xs:schema."],
    });
  });

  test("should skip a reference to a document that is not well-formed, which is reported once", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:import namespace="urn:b" schemaLocation="b.xsd"/><p:x xmlns:p="urn:p"/>'),
      "b.xsd": "<xs:schema",
    });
    expect(result.documents).toEqual(["a.xsd@urn:a"]);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatch(/^error b\.xsd: The document is not well-formed XML: /);
  });

  test("should read a schema embedded in another document that a bare name names by its id", async () => {
    const wsdl =
      '<definitions xmlns="urn:wsdl"><types>' +
      schema(`${B} id="types"`, '<xs:include schemaLocation="c.xsd"/>') +
      schema('targetNamespace="urn:d" id="d"') +
      "</types></definitions>";
    const result = await load({
      "a.xsd": schema(
        A,
        '<xs:import namespace="urn:b" schemaLocation="w.wsdl#types"/><xs:import namespace="urn:b" schemaLocation="w.wsdl#%74ypes"/>' +
          '<xs:import namespace="urn:d" schemaLocation="w.wsdl#missing"/><xs:import namespace="urn:d" schemaLocation="w.wsdl#xpointer(/1)"/>' +
          '<xs:import namespace="urn:d" schemaLocation="w.wsdl"/>'
      ),
      "w.wsdl": wsdl,
      "c.xsd": schema(B),
    });
    expect(result).toEqual({
      documents: ["a.xsd@urn:a", "w.wsdl#types@urn:b", "c.xsd@urn:b"],
      problems: [
        'warning a.xsd: The xs:import of "w.wsdl#missing" could not be loaded: it is skipped.',
        'warning a.xsd: The xs:import of "w.wsdl#xpointer(/1)" could not be loaded: it is skipped.',
        "error w.wsdl: The document is not a schema document: its root element is {urn:wsdl}definitions, not xs:schema.",
      ],
    });
  });

  test("should give a schema that is the root of its document one identity, with or without a fragment", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:include schemaLocation="b.xsd#b"/><xs:include schemaLocation="b.xsd"/>'),
      "b.xsd": schema(`${A} id="b"`),
    });
    expect(result).toEqual({ documents: ["a.xsd@urn:a", "b.xsd@urn:a"], problems: [] });
  });

  test("should read an entry with a fragment and reject an entry that is no absolute URI", async () => {
    const loader = memoryLoader({ "w.wsdl": `<w>${schema(`${A} id="s"`)}</w>` });
    const set = await loadSchemaSet([`${BASE}w.wsdl#s`, "w.wsdl"], loader);
    expect(describeSet(set)).toEqual({
      documents: ["w.wsdl#s@urn:a"],
      problems: ["error w.wsdl: The entry document is not given by an absolute URI."],
    });
  });

  test("should report a document that the loader cannot read as an error, once", async () => {
    const loader: Loader = { load: () => Promise.reject(new Error("access denied")) };
    const entries = [`${BASE}a.xsd`, `${BASE}a.xsd`];
    expect(describeSet(await loadSchemaSet(entries, loader)).problems).toEqual([
      "error a.xsd: The document could not be read: access denied",
    ]);
  });

  test("should report the problems of a chameleon document once, although it is read into two namespaces", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:include schemaLocation="c.xsd"/><xs:import namespace="urn:b" schemaLocation="b.xsd"/>'),
      "b.xsd": schema(B, '<xs:include schemaLocation="c.xsd"/>'),
      "c.xsd": schema("", '<xs:include schemaLocation="x.xsd"/>'),
    });
    expect(result).toEqual({
      documents: ["a.xsd@urn:a", "c.xsd@urn:a", "b.xsd@urn:b", "c.xsd@urn:b"],
      problems: ['warning c.xsd: The xs:include of "x.xsd" could not be loaded: it is skipped.'],
    });
  });

  test("should report a schemaLocation that is no URI reference", async () => {
    const result = await load({ "a.xsd": schema(A, '<xs:include schemaLocation="http://[x"/>') });
    expect(result.problems).toEqual(['error a.xsd: The schemaLocation "http://[x" is not a valid URI reference.']);
  });

  test("should resolve a schemaLocation against the base URI that xml:base sets", async () => {
    const wsdl =
      '<definitions xml:base="w/">' +
      schema(
        `${A} id="s" xml:base="x/"`,
        '<xs:include schemaLocation="b.xsd" xml:base="y/"/><xs:include schemaLocation="c.xsd"/>'
      ) +
      "</definitions>";
    const result = await load({
      "a.xsd": schema(
        `${A} xml:base="sub/"`,
        '<xs:include schemaLocation="b.xsd"/><xs:import namespace="urn:b" schemaLocation="d.xsd" xml:base="/s/"/>' +
          '<xs:include schemaLocation="w.wsdl#s" xml:base="../"/>'
      ),
      "sub/b.xsd": schema(A),
      "d.xsd": schema(B),
      "w.wsdl": wsdl,
      "w/x/y/b.xsd": schema(A),
      "w/x/c.xsd": schema(A),
    });
    expect(result).toEqual({
      documents: [
        "a.xsd@urn:a",
        "sub/b.xsd@urn:a",
        "d.xsd@urn:b",
        "w.wsdl#s@urn:a",
        "w/x/y/b.xsd@urn:a",
        "w/x/c.xsd@urn:a",
      ],
      problems: [],
    });
  });

  test("should report an xml:base that is no URI reference, once", async () => {
    const result = await load({
      "a.xsd": schema(
        `${A} xml:base="http://[x"`,
        '<xs:include schemaLocation="b.xsd"/><xs:include schemaLocation="c.xsd"/>'
      ),
    });
    expect(result.problems).toEqual(['error a.xsd: The xml:base "http://[x" is not a valid URI reference.']);
  });

  test("should require the same target namespace or none for xs:include and xs:redefine", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:include schemaLocation="b.xsd"/><xs:include schemaLocation="c.xsd"/>'),
      "b.xsd": schema(B),
      "c.xsd": schema("", '<xs:redefine schemaLocation="d.xsd"/>'),
      "d.xsd": schema(A),
    });
    expect(result.problems).toEqual([
      'error a.xsd: The xs:include of "b.xsd" reads a document with the target namespace urn:b. It must have the target namespace urn:a or none.',
      'error c.xsd: The xs:redefine of "d.xsd" reads a document with the target namespace urn:a. It must have no target namespace.',
    ]);
  });

  test("should read an imported document without a target namespace into no namespace", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:import schemaLocation="c.xsd"/>'),
      "c.xsd": schema(""),
    });
    expect(result).toEqual({ documents: ["a.xsd@urn:a", "c.xsd@-"], problems: [] });
  });

  test("should skip an xs:include or xs:redefine without schemaLocation, which the check of the schema reports", async () => {
    const result = await load({ "a.xsd": schema(A, "<xs:include/><xs:redefine/>") });
    expect(result).toEqual({ documents: ["a.xsd@urn:a"], problems: [] });
  });

  test("should check the namespaces of xs:import", async () => {
    const result = await load({
      "a.xsd": schema(
        A,
        '<xs:import namespace="urn:a" schemaLocation="b.xsd"/><xs:import namespace="urn:b" schemaLocation="c.xsd"/>' +
          '<xs:import schemaLocation="b.xsd"/><xs:include schemaLocation="d.xsd"/>'
      ),
      "b.xsd": schema(B),
      "c.xsd": schema(""),
      "d.xsd": schema("", '<xs:import schemaLocation="c.xsd"/>'),
    });
    expect(result.problems).toEqual([
      "error a.xsd: An xs:import cannot import the target namespace of its own document, urn:a.",
      'error a.xsd: The xs:import of "c.xsd" must read a document with the target namespace urn:b, not none.',
      'error a.xsd: The xs:import of "b.xsd" must read a document with no target namespace, not urn:b.',
      "error d.xsd: An xs:import without namespace needs a target namespace in its document.",
    ]);
  });

  test("should find the document of an import without schemaLocation with the loader", async () => {
    const result = await load(
      {
        "a.xsd": schema(
          A,
          '<xs:import namespace="urn:b"/><xs:import namespace="urn:c"/><xs:import/>' +
            '<xs:import namespace="http://www.w3.org/2001/XMLSchema"/><xs:import namespace="http://www.w3.org/2001/XMLSchema-instance"/>'
        ),
        "b.xsd": schema(B),
      },
      {},
      { "urn:b": "b.xsd" }
    );
    expect(result).toEqual({
      documents: ["a.xsd@urn:a", "b.xsd@urn:b"],
      problems: [
        "warning a.xsd: The xs:import of the namespace urn:c has no schemaLocation, and no document of the schema set has this target namespace.",
        "warning a.xsd: The xs:import of no namespace has no schemaLocation, and no document of the schema set has this target namespace.",
      ],
    });
  });

  test("should warn if the document that the loader locates for a namespace cannot be loaded", async () => {
    const result = await load({ "a.xsd": schema(A, '<xs:import namespace="urn:b"/>') }, {}, { "urn:b": "b.xsd" });
    expect(result.problems).toEqual([
      'warning a.xsd: The xs:import of "file:///s/b.xsd" could not be loaded: it is skipped.',
    ]);
  });

  test("should report a document that the loader locates at a URI that is not absolute", async () => {
    const files = memoryLoader({ "a.xsd": schema(A, '<xs:import namespace="urn:b"/>') });
    const loader: Loader = { load: (uri) => files.load(uri), locate: () => "b.xsd" };
    expect(describeSet(await loadSchemaSet([`${BASE}a.xsd`], loader)).problems).toEqual([
      'error a.xsd: The loader locates the namespace urn:b at "b.xsd", which is not an absolute URI.',
    ]);
  });

  test("should not warn about an import without schemaLocation if another reference reads its namespace", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:import namespace="urn:b"/><xs:import namespace="urn:b" schemaLocation="b.xsd"/>'),
      "b.xsd": schema(B),
    });
    expect(result).toEqual({ documents: ["a.xsd@urn:a", "b.xsd@urn:b"], problems: [] });
  });

  test("should give the redefinitions that apply to a redefined document and to the documents it includes", async () => {
    const loader = memoryLoader({
      "a.xsd": schema(A, '<xs:redefine schemaLocation="b.xsd"/>'),
      "b.xsd": schema(A, '<xs:redefine schemaLocation="c.xsd"/>'),
      "c.xsd": schema(A, '<xs:include schemaLocation="d.xsd"/>'),
      "d.xsd": schema(""),
    });
    const set = await loadSchemaSet([`${BASE}a.xsd`], loader);
    const [a, b, c, d] = set.documents;
    const outer = a!.schema.firstElementChild!;
    const inner = b!.schema.firstElementChild!;
    expect([a!.redefinedBy, b!.redefinedBy, c!.redefinedBy, d!.redefinedBy]).toEqual([
      [],
      [outer],
      [outer, inner],
      [outer, inner],
    ]);
    expect(set.problems).toEqual([]);
  });

  test("should reject a document that is redefined and also read unchanged, or redefined twice", async () => {
    const message = "The document is read into the namespace urn:a twice with different redefinitions:";
    const result = await load({
      "a.xsd": schema(
        A,
        '<xs:redefine schemaLocation="b.xsd"/><xs:include schemaLocation="b.xsd"/><xs:include schemaLocation="c.xsd"/>'
      ),
      "b.xsd": schema(A),
      "c.xsd": schema(A, '<xs:redefine schemaLocation="b.xsd"/>'),
    });
    expect(result.problems).toEqual([
      `error b.xsd: ${message} it is redefined there and also read unchanged.`,
      `error b.xsd: ${message} it is redefined there by two different xs:redefine elements.`,
    ]);
  });

  test("should reject a document in no namespace that is redefined and also read unchanged", async () => {
    const result = await load({
      "a.xsd": schema("", '<xs:redefine schemaLocation="b.xsd"/><xs:include schemaLocation="b.xsd"/>'),
      "b.xsd": schema(""),
    });
    expect(result.problems).toEqual([
      "error b.xsd: The document is read into no namespace twice with different redefinitions: it is redefined there and also read unchanged.",
    ]);
  });

  test("should reject a document that redefines itself through another document", async () => {
    const result = await load({
      "a.xsd": schema(A, '<xs:redefine schemaLocation="b.xsd"/>'),
      "b.xsd": schema(A, '<xs:redefine schemaLocation="a.xsd"/>'),
    });
    expect(result.problems).toEqual([
      "error a.xsd: The document is read into the namespace urn:a twice with different redefinitions: it is redefined there and also read unchanged.",
    ]);
  });

  test("should not pass redefinitions on through an import", async () => {
    const loader = memoryLoader({
      "a.xsd": schema(A, '<xs:redefine schemaLocation="b.xsd"/>'),
      "b.xsd": schema(A, '<xs:import namespace="urn:b" schemaLocation="c.xsd"/>'),
      "c.xsd": schema(B),
    });
    const set = await loadSchemaSet([`${BASE}a.xsd`], loader);
    expect(set.documents.map((document) => document.redefinedBy.length)).toEqual([0, 1, 0]);
    expect(set.problems).toEqual([]);
  });

  test("should collapse the white space of target namespaces and locations", async () => {
    const result = await load({
      "a.xsd": schema(
        A,
        '<xs:import namespace=" urn:b " schemaLocation=" b.xsd "/><xs:include schemaLocation="c.xsd"/>'
      ),
      "b.xsd": schema('targetNamespace="&#10; urn:b"'),
      "c.xsd": schema('targetNamespace="urn:a "'),
    });
    expect(result).toEqual({ documents: ["a.xsd@urn:a", "b.xsd@urn:b", "c.xsd@urn:a"], problems: [] });
  });

  test("should not follow xs:override and references that conditional inclusion removes", async () => {
    const result = await load({
      "a.xsd": schema(
        `${A} xmlns:vc="http://www.w3.org/2007/XMLSchema-versioning"`,
        '<xs:override schemaLocation="b.xsd"/><xs:include schemaLocation="b.xsd" vc:minVersion="1.1"/>'
      ),
      "b.xsd": schema(A),
    });
    expect(result).toEqual({ documents: ["a.xsd@urn:a"], problems: [] });
  });
});
