import { DocumentReader, targetOf } from "./documents.js";
import type { LoadedResource, Loader, Problem } from "./types.js";

const XS = 'xmlns:xs="http://www.w3.org/2001/XMLSchema"';

/**
 * Creates a loader for documents in memory that counts how often each URI is loaded.
 *
 * @param files - The text of each document, by its URI
 * @param aliases - URIs that are read from another URI, as a catalog would map them
 * @returns The loader and the number of loads per URI
 */
function countingLoader(
  files: Readonly<Record<string, string>>,
  aliases: Readonly<Record<string, string>> = {}
): { loader: Loader; loads: Map<string, number> } {
  const loads = new Map<string, number>();
  const loader: Loader = {
    load(uri): Promise<LoadedResource | undefined> {
      loads.set(uri, (loads.get(uri) ?? 0) + 1);
      const read = aliases[uri] ?? uri;
      const text = files[read];
      return Promise.resolve(text === undefined ? undefined : { uri: read, bytes: Buffer.from(text) });
    },
  };
  return { loader, loads };
}

describe("targetOf()", () => {
  test("should split a URL into the document and the decoded fragment identifier", () => {
    expect(targetOf(new URL("file:///w.wsdl#t%C3%A9"))).toEqual({ uri: "file:///w.wsdl", fragment: "t\u00E9" });
    expect(targetOf(new URL("file:///a.xsd#"))).toEqual({ uri: "file:///a.xsd", fragment: undefined });
    expect(targetOf(new URL("file:///a.xsd"))).toEqual({ uri: "file:///a.xsd", fragment: undefined });
    expect(targetOf(new URL("file:///a.xsd#%E0"))).toEqual({ uri: "file:///a.xsd", fragment: "%E0" });
  });
});

describe("DocumentReader", () => {
  test("should load each URI once and parse each document once", async () => {
    const { loader, loads } = countingLoader(
      { "file:///a.xsd": `<xs:schema ${XS}/>` },
      { "file:///b.xsd": "file:///a.xsd" }
    );
    const reader = new DocumentReader(loader, []);
    const a = await reader.read({ uri: "file:///a.xsd", fragment: undefined });
    const again = await reader.read({ uri: "file:///a.xsd", fragment: undefined });
    const b = await reader.read({ uri: "file:///b.xsd", fragment: undefined });
    expect(again).toBe(a);
    expect(b).toBe(a);
    expect([...loads]).toEqual([
      ["file:///a.xsd", 1],
      ["file:///b.xsd", 1],
    ]);
  });

  test("should give an embedded schema the URI of its document with the fragment identifier", async () => {
    const { loader } = countingLoader({ "file:///w.wsdl": `<w><xs:schema ${XS} id="t\u00E9"/></w>` });
    const read = await new DocumentReader(loader, []).read({ uri: "file:///w.wsdl", fragment: "t\u00E9" });
    expect(typeof read === "string" ? read : read.uri).toBe("file:///w.wsdl#t%C3%A9");
  });

  test("should apply conditional inclusion to each schema once", async () => {
    const text = `<xs:schema ${XS} id="s" xmlns:vc="http://www.w3.org/2007/XMLSchema-versioning" vc:other="x"/>`;
    const { loader } = countingLoader({ "file:///a.xsd": text });
    const problems: Problem[] = [];
    const reader = new DocumentReader(loader, problems);
    await reader.read({ uri: "file:///a.xsd", fragment: undefined });
    await reader.read({ uri: "file:///a.xsd", fragment: "s" });
    expect(problems.map((problem) => problem.severity)).toEqual(["warning"]);
  });

  test("should report a document that cannot be used once, and give nothing for a missing one", async () => {
    const { loader } = countingLoader({ "file:///a.xsd": "<a/>" });
    const problems: Problem[] = [];
    const reader = new DocumentReader(loader, problems);
    expect(await reader.read({ uri: "file:///a.xsd", fragment: undefined })).toBe("failed");
    expect(await reader.read({ uri: "file:///a.xsd", fragment: undefined })).toBe("failed");
    expect(await reader.read({ uri: "file:///b.xsd", fragment: undefined })).toBe("missing");
    expect(problems).toHaveLength(1);
  });

  test("should report a loader that throws something other than an Error", async () => {
    const problems: Problem[] = [];
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the loader must throw something that is no Error
    const reader = new DocumentReader({ load: (): Promise<never> => Promise.reject("denied") }, problems);
    expect(await reader.read({ uri: "file:///a.xsd", fragment: undefined })).toBe("failed");
    expect(problems).toEqual([
      { severity: "error", document: "file:///a.xsd", message: "The document could not be read: denied" },
    ]);
  });
});
