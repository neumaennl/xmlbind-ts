import { loadData, loadEdition, loadEditions, missingEdition } from "./release-data.ts";
import { base, RELEASES, SCHEDULE, stubFetch, stubNodeData, TYPES_NODE, URLS } from "../__tests__/testHelpers.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("release-data", () => {
  describe("loadData", () => {
    test("should download the schedule, the releases oldest first and the @types/node versions", async () => {
      stubNodeData();

      await expect(loadData()).resolves.toEqual({ schedule: SCHEDULE, releases: RELEASES, typesNode: TYPES_NODE });
    });

    test("should fail if a download fails", async () => {
      stubFetch({ [URLS.index]: [] });

      await expect(loadData()).rejects.toThrow(`${URLS.schedule}: HTTP 404`);
    });
  });

  describe("loadEdition and loadEditions", () => {
    test("should load the editions once per major version and return undefined for a version without a configuration", async () => {
      const fetchMock = stubFetch({ [URLS.base(24)]: base(24), [URLS.base(26)]: base(26) });

      await expect(loadEdition(24)).resolves.toBe("ES2024");
      await expect(loadEditions([24, 25, 26, 24])).resolves.toEqual(
        new Map([
          [24, "ES2024"],
          [25, undefined],
          [26, "ES2025"],
        ])
      );
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    test("should take the edition from the target in upper case and ignore the libraries", async () => {
      stubFetch({ [URLS.base(24)]: { compilerOptions: { target: "es2024", lib: ["ESNext.Array"] } } });

      await expect(loadEdition(24)).resolves.toBe("ES2024");
    });

    test.each([
      ["{ not json", "not valid JSON."],
      ['{ "compilerOptions": { "target": "esnext" } }', 'expected a target ESxxxx, found "esnext".'],
      ['{ "compilerOptions": {} }', "expected a target ESxxxx, found undefined."],
    ])("should reject the configuration %s", async (text, message) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(text) }))
      );

      await expect(loadEdition(24)).rejects.toThrow(`${URLS.base(24)}: ${message}`);
    });

    test("should fail if the request fails for another reason", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve({ ok: false, status: 500 }))
      );

      await expect(loadEdition(24)).rejects.toThrow(`${URLS.base(24)}: HTTP 500`);
    });
  });

  describe("missingEdition", () => {
    test("should name the Node major version", () => {
      expect(missingEdition(28)).toBe("There is no @tsconfig/bases configuration for Node 28.");
    });
  });
});
