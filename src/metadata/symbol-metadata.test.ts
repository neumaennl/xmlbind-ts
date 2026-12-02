import { decoratorMode } from "../../__tests__/test-utils/index.js";
import { baseMetadata, metadataOf, ownMetadataOf } from "./symbol-metadata.js";

const registered = Symbol.for("Symbol.metadata");

/**
 * A decorator that does nothing, so that TypeScript creates the metadata object of a class with
 * Stage 3 decorators. It works as a legacy decorator as well.
 *
 * @param _target - The prototype (legacy) or `undefined` (Stage 3)
 * @param _contextOrKey - The name of the field (legacy) or its context (Stage 3)
 */
function noop(_target: unknown, _contextOrKey: unknown): void {
  // Records nothing.
}

/**
 * Returns the current value of `Symbol.metadata`.
 *
 * @returns `Symbol.metadata`, or `undefined` if it is not a symbol
 */
function currentMetadataSymbol(): symbol | undefined {
  const value: PropertyDescriptor | undefined = Object.getOwnPropertyDescriptor(Symbol, "metadata");
  return typeof value?.value === "symbol" ? value.value : undefined;
}

/**
 * The result of loading `symbol-metadata.ts` anew.
 */
interface Loaded {
  /** The value of `Symbol.metadata` after loading. */
  readonly defined: symbol | undefined;
  /** The function `metadataOf()` of the newly loaded module. */
  readonly metadataOf: (type: object) => DecoratorMetadataObject | undefined;
}

/**
 * Loads `symbol-metadata.ts` anew, with `Symbol.metadata` set to the given value first, and
 * restores `Symbol.metadata` afterwards.
 *
 * @param value - The value of `Symbol.metadata` before loading, or `undefined` to remove it
 * @returns `Symbol.metadata` after loading, and `metadataOf()` of the loaded module
 */
async function loadWith(value: symbol | undefined): Promise<Loaded> {
  const original = Object.getOwnPropertyDescriptor(Symbol, "metadata");
  try {
    Reflect.deleteProperty(Symbol, "metadata");
    if (value !== undefined) Reflect.set(Symbol, "metadata", value);
    vi.resetModules();
    const module = await import("./symbol-metadata.js");
    return { defined: currentMetadataSymbol(), metadataOf: module.metadataOf };
  } finally {
    Reflect.deleteProperty(Symbol, "metadata");
    if (original !== undefined) Object.defineProperty(Symbol, "metadata", original);
  }
}

describe("Symbol.metadata", () => {
  test("should be the registered symbol Symbol.metadata", () => {
    expect(currentMetadataSymbol()).toBe(registered);
  });

  test("should be defined when the module is loaded and it is missing", async () => {
    const loaded = await loadWith(undefined);
    expect(loaded.defined).toBe(registered);
  });

  test("should be kept and used when it exists", async () => {
    const existing = Symbol("existing");
    const metadata: DecoratorMetadataObject = {};
    const type = { [existing]: metadata };
    const loaded = await loadWith(existing);
    expect(loaded.defined).toBe(existing);
    expect(loaded.metadataOf(type)).toBe(metadata);
  });
});

describe("metadataOf()", () => {
  test("should return undefined for a class without a metadata object", () => {
    class Plain {}
    expect(metadataOf(Plain)).toBeUndefined();
  });

  test("should return the metadata object of the base class for a class without one of its own", () => {
    class Base {}
    class Derived extends Base {}
    const base = ownMetadataOf(Base);
    expect(metadataOf(Derived)).toBe(base);
  });
});

describe("baseMetadata()", () => {
  test("should return the metadata object of the base class", () => {
    class Base {}
    class Derived extends Base {}
    const base = ownMetadataOf(Base);
    expect(baseMetadata(ownMetadataOf(Derived))).toBe(base);
  });

  test("should return undefined for a class without a base class", () => {
    class Root {}
    expect(baseMetadata(ownMetadataOf(Root))).toBeUndefined();
  });
});

describe("ownMetadataOf()", () => {
  test("should create the metadata object once", () => {
    class Item {}
    const created = ownMetadataOf(Item);
    expect(ownMetadataOf(Item)).toBe(created);
    expect(Object.getOwnPropertyDescriptor(Item, registered)).toEqual({
      value: created,
      writable: true,
      enumerable: true,
      configurable: true,
    });
  });

  test("should create an own object for a subclass that inherits from the object of its base", () => {
    class Base {}
    class Derived extends Base {}
    const base = ownMetadataOf(Base);
    const derived = ownMetadataOf(Derived);
    expect(derived).not.toBe(base);
    expect(Object.getPrototypeOf(derived)).toBe(base);
  });

  test("should create an object without a prototype for a class without a base class", () => {
    class Root {}
    expect(Object.getPrototypeOf(ownMetadataOf(Root))).toBeNull();
  });

  test.runIf(decoratorMode === "stage3")(
    "should reuse the metadata object that TypeScript creates for Stage 3 decorators",
    () => {
      class Item {
        @noop
        value?: string;
      }
      expect(Object.hasOwn(Item, registered)).toBe(true);
      expect(ownMetadataOf(Item)).toBe(metadataOf(Item));
    }
  );
});
