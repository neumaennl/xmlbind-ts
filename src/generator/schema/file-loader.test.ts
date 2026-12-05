import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { withTmpDir } from "../../../__tests__/test-utils/index.js";
import { createFileLoader } from "./file-loader.js";

describe("createFileLoader()", () => {
  test("should read a file: URI and give the URI it read", async () => {
    await withTmpDir(async (dir) => {
      writeFileSync(join(dir, "a.xsd"), "<a/>");
      const uri = pathToFileURL(join(dir, "a.xsd")).href;
      const resource = await createFileLoader().load(uri);
      expect(resource?.uri).toBe(uri);
      expect(Buffer.from(resource?.bytes ?? []).toString()).toBe("<a/>");
    });
  });

  test("should give no document for a file that does not exist", async () => {
    await withTmpDir(async (dir) => {
      const loader = createFileLoader();
      expect(await loader.load(pathToFileURL(join(dir, "missing.xsd")).href)).toBeUndefined();
      writeFileSync(join(dir, "file"), "");
      expect(await loader.load(pathToFileURL(join(dir, "file", "a.xsd")).href)).toBeUndefined();
    });
  });

  test("should use no network: it gives no document for a URI that the catalog does not map to a file", async () => {
    expect(await createFileLoader().load("http://www.w3.org/2001/xml.xsd")).toBeUndefined();
  });

  test("should read the file that the catalog maps a URI to", async () => {
    await withTmpDir(async (dir) => {
      writeFileSync(join(dir, "xml.xsd"), "<x/>");
      const replacement = `${pathToFileURL(dir).href}/`;
      const loader = createFileLoader({ rewrites: [{ prefix: "http://www.w3.org/2001/", replacement }] });
      const resource = await loader.load("http://www.w3.org/2001/xml.xsd");
      expect(resource?.uri).toBe(`${replacement}xml.xsd`);
    });
  });

  test("should give the normalized URI of the file that the catalog maps a URI to", async () => {
    await withTmpDir(async (dir) => {
      writeFileSync(join(dir, "xml.xsd"), "<x/>");
      const replacement = `${pathToFileURL(dir).href}/sub/../`;
      const loader = createFileLoader({ rewrites: [{ prefix: "http://www.w3.org/2001/", replacement }] });
      const resource = await loader.load("http://www.w3.org/2001/xml.xsd");
      expect(resource?.uri).toBe(pathToFileURL(join(dir, "xml.xsd")).href);
    });
  });

  test("should throw if the catalog maps a URI to one that is not valid", async () => {
    const loader = createFileLoader({ rewrites: [{ prefix: "http://x/", replacement: "no-scheme/" }] });
    await expect(loader.load("http://x/a.xsd")).rejects.toThrow(TypeError);
  });

  test("should throw if the file exists but cannot be read", async () => {
    await withTmpDir(async (dir) => {
      await expect(createFileLoader().load(pathToFileURL(dir).href)).rejects.toThrow(/EISDIR/);
    });
  });

  test("should locate the document of a namespace in the catalog", () => {
    const loader = createFileLoader({ namespaces: new Map([["urn:a", "file:///a.xsd"]]) });
    expect(loader.locate?.("urn:a")).toBe("file:///a.xsd");
    expect(createFileLoader().locate?.("urn:a")).toBeUndefined();
  });
});
