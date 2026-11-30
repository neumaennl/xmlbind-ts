import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { editionProblems, readProject, writeValues } from "../lib/project-files.ts";
import { missingEdition } from "../lib/release-data.ts";

/** The constraint that the library itself adds for `require()` of ES modules. */
const REQUIRE_ESM = { name: "require() of ES modules", range: "^20.19.0 || >=22.12.0" };

const PACKAGE_LOCK = {
  packages: {
    "": { name: "fixture" },
    "node_modules/commander": { version: "15.0.0", engines: { node: ">=22.12.0" } },
    "node_modules/eslint": { version: "10.0.0", dev: true, engines: { node: "^22.13.0 || >=24" } },
  },
};

let dir: string;

/**
 * Reads a file of the test folder.
 *
 * @param name - The file name
 * @returns The content
 */
function read(name: string): string {
  return readFileSync(join(dir, name), "utf8");
}

/**
 * Writes `tsconfig.target.json` into the test folder.
 *
 * @param compilerOptions - Its compiler options
 */
function writeConfig(compilerOptions: object): void {
  writeFileSync(join(dir, "tsconfig.target.json"), JSON.stringify({ compilerOptions }));
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "project-files-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("project-files", () => {
  describe("editionProblems", () => {
    test("should accept target and lib with the edition in any case", () => {
      writeConfig({ target: "es2024", lib: ["ES2024"] });

      expect(editionProblems(dir, 24, "ES2024")).toEqual([]);
    });

    test("should name target and lib if they differ", () => {
      writeConfig({ target: "ES2022", lib: ["ES2024", "ESNext.Array"] });

      expect(editionProblems(dir, 24, "ES2024")).toEqual([
        "tsconfig.target.json: target is ES2022, expected ES2024",
        "tsconfig.target.json: lib is ES2024, ESNEXT.ARRAY, expected ES2024",
      ]);
    });

    test("should name missing settings and a missing file", () => {
      writeConfig({});
      expect(editionProblems(dir, 24, "ES2024")).toEqual([
        "tsconfig.target.json: target is missing, expected ES2024",
        "tsconfig.target.json: lib is missing, expected ES2024",
      ]);

      rmSync(join(dir, "tsconfig.target.json"));
      expect(editionProblems(dir, 24, "ES2024")).toEqual([
        "tsconfig.target.json: missing or not valid JSON, expected target and lib ES2024",
      ]);
    });

    test("should report a major version without a configuration", () => {
      expect(editionProblems(dir, 28, undefined)).toEqual([missingEdition(28)]);
    });
  });

  describe("readProject", () => {
    test("should read engines.node, @types/node, .nvmrc and the constraints of the runtime dependencies", () => {
      writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({ engines: { node: ">=24" }, devDependencies: { "@types/node": "^24.12.0" } })
      );
      writeFileSync(join(dir, "package-lock.json"), JSON.stringify(PACKAGE_LOCK));
      writeFileSync(join(dir, ".nvmrc"), "24\n");

      expect(readProject(dir)).toEqual({
        engines: ">=24",
        typesNode: "^24.12.0",
        nvmrc: "24",
        constraints: [{ name: "commander 15.0.0", range: ">=22.12.0" }, REQUIRE_ESM],
      });
    });

    test("should leave out what is missing", () => {
      writeFileSync(join(dir, "package.json"), JSON.stringify({ devDependencies: {} }));
      writeFileSync(join(dir, "package-lock.json"), JSON.stringify({ packages: {} }));

      expect(readProject(dir)).toEqual({ constraints: [REQUIRE_ESM] });
    });
  });

  describe("writeValues", () => {
    test("should write the values, keep the other fields and use the CRLF line endings of package.json", () => {
      writeFileSync(
        join(dir, "package.json"),
        `${JSON.stringify({ devDependencies: { "@types/node": "^26.4.0", typescript: "^6.0.3" } }, null, 2)}\n`.replace(
          /\n/g,
          "\r\n"
        )
      );

      writeValues(dir, { major: 24, typesNode: "^24.12.0", edition: "ES2024" });

      expect(JSON.parse(read("package.json"))).toEqual({
        devDependencies: { "@types/node": "^24.12.0", typescript: "^6.0.3" },
        engines: { node: ">=24" },
      });
      expect(read("package.json").replace(/\r\n/g, "")).not.toContain("\n");
      expect(read(".nvmrc")).toBe("24\r\n");
      expect(read("tsconfig.target.json")).toBe(
        '{\r\n  "compilerOptions": {\r\n    "target": "ES2024",\r\n    "lib": [\r\n      "ES2024"\r\n    ]\r\n  }\r\n}\r\n'
      );
      expect(editionProblems(dir, 24, "ES2024")).toEqual([]);
    });
  });
});
