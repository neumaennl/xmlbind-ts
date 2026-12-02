/**
 * The decorator metadata object of a class, `Class[Symbol.metadata]`, where both kinds of
 * decorators keep the mapping (see `docs/architecture/003-decorators-and-metadata.md`).
 *
 * Loading this module defines `Symbol.metadata` if the JavaScript engine does not provide it.
 * TypeScript passes `context.metadata` to Stage 3 decorators only if `Symbol.metadata` exists.
 */

/**
 * `Symbol`, with the property that the decorator metadata proposal adds.
 */
type SymbolWithMetadata = SymbolConstructor & { metadata?: symbol };

const symbolConstructor: SymbolWithMetadata = Symbol;
symbolConstructor.metadata ??= Symbol.for("Symbol.metadata");

/**
 * `Symbol.metadata`: the key of the decorator metadata object of a class.
 */
const metadataSymbol: symbol = symbolConstructor.metadata;

/**
 * Tells whether a value can be a decorator metadata object, which is any object.
 *
 * @param value - The value of a property `Symbol.metadata`, or a prototype
 * @returns Whether the value is an object
 */
function isMetadata(value: unknown): value is DecoratorMetadataObject {
  return typeof value === "object" && value !== null;
}

/**
 * Returns a value as a decorator metadata object, if it is an object.
 *
 * @param value - The value of a property `Symbol.metadata`, or a prototype
 * @returns The value as a metadata object, or `undefined` if it is none
 */
function asMetadata(value: unknown): DecoratorMetadataObject | undefined {
  return isMetadata(value) ? value : undefined;
}

/**
 * Returns the metadata object of a class, which may be the object of a base class if the class
 * has no decorators of its own.
 *
 * @param type - The class
 * @returns The metadata object, or `undefined` if neither the class nor a base class has one
 */
export function metadataOf(type: object): DecoratorMetadataObject | undefined {
  return asMetadata(Reflect.get(type, metadataSymbol));
}

/**
 * Returns the metadata object that a metadata object inherits from, the one of the base class.
 *
 * @param metadata - A metadata object
 * @returns The metadata object of the base class, or `undefined` if there is none
 */
export function baseMetadata(metadata: DecoratorMetadataObject): DecoratorMetadataObject | undefined {
  return asMetadata(Reflect.getPrototypeOf(metadata));
}

/**
 * Returns the own metadata object of a class, if it has one. A class without decorators of its
 * own has none, although `metadataOf()` returns the object of its base class.
 *
 * @param type - The class
 * @returns The own metadata object, or `undefined` if the class has none
 */
export function findOwnMetadata(type: object): DecoratorMetadataObject | undefined {
  return Object.hasOwn(type, metadataSymbol) ? metadataOf(type) : undefined;
}

/**
 * Returns the own metadata object of a class, and creates it if the class has none. Stage 3
 * decorators get this object from TypeScript; legacy decorators create it here, the same way:
 * an own object whose prototype is the metadata object of the base class.
 *
 * @param type - The class
 * @returns The own metadata object of the class
 */
export function ownMetadataOf(type: object): DecoratorMetadataObject {
  const own = findOwnMetadata(type);
  if (own !== undefined) return own;
  const created: DecoratorMetadataObject = {};
  const base = Reflect.getPrototypeOf(type);
  Object.setPrototypeOf(created, base === null ? null : (metadataOf(base) ?? null));
  Object.defineProperty(type, metadataSymbol, { value: created, writable: true, enumerable: true, configurable: true });
  return created;
}
