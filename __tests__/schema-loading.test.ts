/**
 * Integration test of loading schema sets: the file loader with a catalog, decoding, parsing and
 * following the references, with the schemas of the corpus.
 */

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createFileLoader, loadSchemaSet, type SchemaSet } from "../src/generator/index.js";

const CORPUS = fileURLToPath(new URL("corpus/", import.meta.url));

/** Maps the URIs of `www.w3.org` to the corpus, so that no network is needed. */
const loader = createFileLoader({
  rewrites: [{ prefix: "http://www.w3.org/", replacement: pathToFileURL(join(CORPUS, "www.w3.org/")).href }],
});

/**
 * Loads the schema set of one corpus document.
 *
 * @param path - The path of the entry document below the corpus
 * @returns The schema set
 */
async function load(path: string): Promise<SchemaSet> {
  return loadSchemaSet([pathToFileURL(join(CORPUS, path)).href], loader);
}

/**
 * Gives the path of a URI below the corpus.
 *
 * @param uri - A `file:` URI in the corpus
 * @returns The path below the corpus
 */
function corpusPath(uri: string): string {
  return fileURLToPath(uri).slice(CORPUS.length);
}

const schemas = readdirSync(CORPUS, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".xsd"))
  .sort();

/** The warnings of the corpus documents that have some, by the path of the entry document. */
const WARNINGS: Readonly<Record<string, readonly string[]>> = {
  "xsdtests/msData/datatypes/Facets/anyURI/anyURI_a002.xsd": [
    'The xs:include of "\u540D\u524D\u7A7A\u9593URI" could not be loaded: it is skipped.',
    'The xs:import of "\u540D\u524D\u7A7A\u9593URI" could not be loaded: it is skipped.',
    'The xs:redefine of "\u540D\u524D\u7A7A\u9593URI" could not be loaded: it is skipped.',
  ],
  "ubl-2.4/xsd/common/UBL-xmldsig11-schema-2.4.xsd": [
    "The xs:import of the namespace http://www.w3.org/2000/09/xmldsig# has no schemaLocation, and no document of the schema set has this target namespace.",
  ],
};

describe("loading the schema sets of the corpus", () => {
  test.each(schemas)("should load %s without errors", async (path) => {
    const set = await load(path);
    expect(set.problems.map((problem) => `${problem.severity}: ${problem.message}`)).toEqual(
      (WARNINGS[path] ?? []).map((message) => `warning: ${message}`)
    );
  });

  test("should read xml.xsd for the schema for schemas through the catalog", async () => {
    const set = await load("www.w3.org/2001/XMLSchema.xsd");
    expect(set.documents.map((document) => [corpusPath(document.uri), document.namespace])).toEqual([
      ["www.w3.org/2001/XMLSchema.xsd", "http://www.w3.org/2001/XMLSchema"],
      ["www.w3.org/2001/xml.xsd", "http://www.w3.org/XML/1998/namespace"],
    ]);
  });

  test("should read each document of the UBL invoice once, depth first", async () => {
    const set = await load("ubl-2.4/xsd/maindoc/UBL-Invoice-2.4.xsd");
    const paths = set.documents.map((document) => corpusPath(document.uri));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.slice(0, 3)).toEqual([
      "ubl-2.4/xsd/maindoc/UBL-Invoice-2.4.xsd",
      "ubl-2.4/xsd/common/UBL-CommonAggregateComponents-2.4.xsd",
      "ubl-2.4/xsd/common/UBL-CommonBasicComponents-2.4.xsd",
    ]);
  });
});
