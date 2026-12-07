/**
 * Tests of the behavior of dependencies that xmlbind-ts works around or gets from a fork.
 *
 * - A test of a workaround fails when the dependency changes the behavior, so that the workaround
 *   can be removed (see "Workarounds for dependencies" in `docs/development-guidelines.md`).
 * - A test of a change in the fork of slimdom fails when xmlbind-ts uses a slimdom without the
 *   change (see "xmlbind-ts uses a fork of slimdom" in `docs/known-issues.md`).
 */

import { Document, MutationObserver, parseXmlDocument, type Node, type NodePosition } from "slimdom";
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

// Upstream: bwrrp/slimdom.js#153
describe("slimdom fork: positions of parsed nodes", () => {
  test("should record the position of each node", () => {
    const input = '<root attr="value">Hello!</root>';
    const positions = new Map<Node, NodePosition>();
    const document = parseXmlDocument(input, { positions });
    expect(positions.get(document.documentElement!)).toEqual({
      type: "element",
      startTag: { start: 0, end: 19 },
      endTag: { start: 25, end: 32 },
    });
  });
});

// Upstream: bwrrp/slimdom.js#155
describe("slimdom fork: lookupNamespaceURI()", () => {
  test("should give the namespaces of the prefixes xml and xmlns without a declaration", () => {
    const element = new Document().createElementNS(null, "a");
    expect(element.lookupNamespaceURI("xml")).toBe("http://www.w3.org/XML/1998/namespace");
    expect(element.lookupNamespaceURI("xmlns")).toBe("http://www.w3.org/2000/xmlns/");
  });
});

// Upstream: bwrrp/slimdom.js#156
describe("slimdom fork: ranges in CDATA sections", () => {
  test("should use the length of the data of a CDATA section", () => {
    const document = new Document();
    const cdata = document.createCDATASection("1234");
    const range = document.createRange();
    range.selectNodeContents(cdata);
    expect(range.endOffset).toBe(4);
  });
});

// Upstream: bwrrp/slimdom.js#157
describe("slimdom fork: normalize() with live ranges", () => {
  test("should move a range after another node into the merged text node", () => {
    const document = new Document();
    const element = document.createElement("e");
    element.append(document.createComment("c"), document.createTextNode("ab"), document.createTextNode("cd"));
    const range = document.createRange();
    range.setStart(element, 2);
    element.normalize();
    expect(range.startContainer).toBe(element.lastChild);
    expect(range.startOffset).toBe(2);
  });
});

// Upstream: bwrrp/slimdom.js#158
describe("slimdom fork: replaceChildren()", () => {
  test("should replace the document element of a document", () => {
    const document = new Document();
    document.appendChild(document.createElement("old"));
    const element = document.createElement("new");
    document.replaceChildren(element);
    expect(document.documentElement).toBe(element);
  });
});

// Upstream: bwrrp/slimdom.js#159
describe("slimdom fork: mutation observers", () => {
  test("should call the callbacks in the first microtask after the mutation", async () => {
    const document = new Document();
    const element = document.appendChild(document.createElement("e"));
    const calls: number[] = [];
    const first = new MutationObserver(() => calls.push(1));
    const second = new MutationObserver(() => calls.push(2));
    first.observe(element, { attributes: true });
    second.observe(element, { attributes: true });
    element.setAttribute("a", "b");
    await Promise.resolve();
    expect(calls).toEqual([1, 2]);
    first.disconnect();
    second.disconnect();
  });
});
