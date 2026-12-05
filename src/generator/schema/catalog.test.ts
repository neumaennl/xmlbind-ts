import { locateNamespace, rewriteUri } from "./catalog.js";

describe("rewriteUri()", () => {
  const catalog = {
    rewrites: [
      { prefix: "http://www.w3.org/", replacement: "file:///w3c/" },
      { prefix: "http://www.w3.org/2001/", replacement: "file:///xsd/" },
    ],
  };

  test("should replace the longest matching prefix", () => {
    expect(rewriteUri(catalog, "http://www.w3.org/2001/xml.xsd")).toBe("file:///xsd/xml.xsd");
    expect(rewriteUri(catalog, "http://www.w3.org/XML/2008/06/xlink.xsd")).toBe("file:///w3c/XML/2008/06/xlink.xsd");
  });

  test("should compare the prefixes normalized, as the URIs are", () => {
    const upper = { rewrites: [{ prefix: "HTTP://WWW.W3.ORG/2001/", replacement: "file:///xsd/" }] };
    expect(rewriteUri(upper, "http://www.w3.org/2001/xml.xsd")).toBe("file:///xsd/xml.xsd");
  });

  test("should keep where a prefix ends, also for a prefix of only a scheme and a host", () => {
    const host = { rewrites: [{ prefix: "HTTP://X", replacement: "file:///c" }] };
    expect(rewriteUri(host, "http://x/a.xsd")).toBe("file:///c/a.xsd");
    const relative = { rewrites: [{ prefix: "schemas/", replacement: "file:///c/" }] };
    expect(rewriteUri(relative, "schemas/a.xsd")).toBe("file:///c/a.xsd");
  });

  test("should keep a URI that no prefix matches", () => {
    expect(rewriteUri(catalog, "https://www.w3.org/2001/xml.xsd")).toBe("https://www.w3.org/2001/xml.xsd");
    expect(rewriteUri({}, "file:///a.xsd")).toBe("file:///a.xsd");
  });
});

describe("locateNamespace()", () => {
  test("should give the document of a namespace that the catalog maps", () => {
    const catalog = { namespaces: new Map([["urn:a", "file:///a.xsd"]]) };
    expect(locateNamespace(catalog, "urn:a")).toBe("file:///a.xsd");
    expect(locateNamespace(catalog, "urn:b")).toBeUndefined();
    expect(locateNamespace({}, "urn:a")).toBeUndefined();
  });
});
