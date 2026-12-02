/**
 * Tests of the behavior of dependencies that xmlbind-ts works around. Each test fails when the
 * dependency changes the behavior, so that the workaround can be removed (see "Workarounds for
 * dependencies" in `docs/development-guidelines.md`).
 */

import ts from "typescript";

/**
 * Compiles TypeScript modules in memory to ES modules, as `tsc` does, with legacy decorators and
 * `emitDecoratorMetadata`. In ES modules, a reference to a class that is not initialized yet
 * throws a `ReferenceError`.
 *
 * @param files - The source of each module, by file name
 * @param entry - The file name of the module whose output is returned
 * @returns The JavaScript that `tsc` emits for the module
 * @throws An {@link Error} if the module has compile errors or emits nothing
 */
function emitWithMetadata(files: Readonly<Record<string, string>>, entry: string): string {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    experimentalDecorators: true,
    emitDecoratorMetadata: true,
    strict: true,
    noLib: true,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const output = new Map<string, string>();
  host.getSourceFile = (name, languageVersion): ts.SourceFile | undefined => {
    const source = files[name];
    return source === undefined ? undefined : ts.createSourceFile(name, source, languageVersion);
  };
  host.fileExists = (name): boolean => name in files;
  host.readFile = (name): string | undefined => files[name];
  host.writeFile = (name, text): void => {
    output.set(name, text);
  };
  const program = ts.createProgram(Object.keys(files), options, host);
  const errors = ts.getPreEmitDiagnostics(program).filter((diagnostic) => diagnostic.code !== 2318);
  if (errors.length > 0) throw new Error(ts.flattenDiagnosticMessageText(errors[0]?.messageText ?? "", "\n"));
  program.emit();
  const text = output.get(entry.replace(/\.ts$/, ".js"));
  if (text === undefined) throw new Error(`Nothing was emitted for ${entry}.`);
  return text;
}

/**
 * The modules of two classes that import each other, with the declaration of the field of `A`
 * that refers to `B`.
 *
 * @param declarations - The lines in the module of `A` before the class, and the declaration of the field
 * @returns The source of both modules, by file name
 */
function cycle(declarations: { readonly before: string; readonly field: string }): Record<string, string> {
  return {
    "/d.ts": "export function d(_target: object, _key: string): void {}",
    "/a.ts": `import { d } from "./d.js";\nimport { B } from "./b.js";\n${declarations.before}\nexport class A {\n  @d\n  ${declarations.field}\n}`,
    "/b.ts": 'import { d } from "./d.js";\nimport { A } from "./a.js";\nexport class B {\n  @d\n  a?: A[];\n}',
  };
}

// Upstream: microsoft/TypeScript#19563
// Classes in an import cycle declare fields with a type alias (see "Classes in an import cycle
// need a type alias with emitDecoratorMetadata" in docs/known-issues.md).
describe("TypeScript with emitDecoratorMetadata", () => {
  test("should emit a reference to the class of a decorated field, which throws in an import cycle", () => {
    const output = emitWithMetadata(cycle({ before: "", field: "b?: B;" }), "/a.ts");
    expect(output).toContain('__metadata("design:type", B)');
  });

  test("should emit Object for a field declared with a type alias of the class", () => {
    const output = emitWithMetadata(cycle({ before: "type BRef = B;", field: "b?: BRef;" }), "/a.ts");
    expect(output).toContain('__metadata("design:type", Object)');
  });
});
