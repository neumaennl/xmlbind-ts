import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { main } from "../check-anonymous-types.ts";

describe("main", () => {
  let dir: string;

  /**
   * Writes a file below the temporary folder.
   *
   * @param path - The path of the file, relative to the folder
   * @param text - The text of the file
   */
  function write(path: string, text: string): void {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "check-anonymous-types-"));
    mkdirSync(join(dir, "src"));
    mkdirSync(join(dir, "scripts"));
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test("should fail and list the places of a type that occurs in src and scripts", () => {
    write("src/lib/a.ts", "export let a: A | B;");
    write("scripts/b.ts", "export let b: A | B;");

    expect(main(dir)).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      `✗ A | B occurs 2 times: ${join("src", "lib", "a.ts")}:1, ${join("scripts", "b.ts")}:1`
    );
  });

  test("should pass when no type occurs twice", () => {
    write("src/a.ts", "export let a: A | B;");
    write("scripts/b.ts", "export let b: [A, B];");

    expect(main(dir)).toBe(0);
    expect(console.log).toHaveBeenCalledWith("✓ No anonymous type occurs twice in 2 files");
  });

  test("should skip tests, their helpers and files that are not TypeScript", () => {
    write("src/a.ts", "export let a: A | B;");
    write("scripts/b.ts", "export let b: [A, B];");
    write("src/a.test.ts", "let b: A | B;");
    write("scripts/__tests__/helpers.ts", "export let c: A | B;");
    write("scripts/run.mjs", "/** @type {A | B} */ export let d;");

    expect(main(dir)).toBe(0);
    expect(console.log).toHaveBeenCalledWith("✓ No anonymous type occurs twice in 2 files");
  });
});
