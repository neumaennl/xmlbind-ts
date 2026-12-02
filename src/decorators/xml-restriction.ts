/**
 * The decorator `@XmlRestriction`, which marks a class as an XSD restriction of its base class
 * (see `docs/architecture/003-decorators-and-metadata.md`).
 */

import { classDecorator } from "../metadata/registration.js";
import type { ClassReference, Constructor } from "../types.js";

/**
 * The options of `@XmlRestriction`: how the restriction changes the mapping of the fields that
 * it inherits.
 */
export interface RestrictionOptions {
  /**
   * The inherited fields that the restriction removes. The class declares them as
   * `declare name?: never`, or an array field as `declare name: never[]`.
   */
  readonly removed?: readonly string[];
  /**
   * The inherited element fields whose class the restriction narrows, with the narrower class:
   * `{ item: () => SpecialItem }`. The class declares them with that class, as in
   * `declare item: SpecialItem` or `declare items: SpecialItem[]`.
   */
  readonly types?: Readonly<Record<string, ClassReference>>;
  /** The inherited element fields that are not nillable in the restriction. The class declares them without `null`. */
  readonly notNillable?: readonly string[];
}

/** The field names in an option of `O` that lists fields, such as `removed`. */
export type Listed<O, K extends "removed" | "notNillable"> =
  O extends Readonly<Record<K, ReadonlyArray<infer N>>> ? N & string : never;

/** The value of one element in a field of the type `X`: the entry of an array, or the field itself. */
export type EntryOf<X> = Exclude<X, undefined> extends ReadonlyArray<infer E> ? E : Exclude<X, undefined>;

/**
 * Whether each removed field exists in the instances `I` and can hold nothing: only `undefined`,
 * or an empty array. `true` if so, otherwise `boolean` or `false`.
 */
export type RemovedFit<I, O> = {
  [K in Listed<O, "removed">]: K extends keyof I ? (I[K] extends undefined | readonly never[] ? true : false) : false;
}[Listed<O, "removed">];

/**
 * Whether each field that is not nillable anymore exists in the instances `I` and is declared
 * without `null`. `true` if so, otherwise `boolean` or `false`.
 */
export type NotNillableFit<I, O> = {
  [K in Listed<O, "notNillable">]: K extends keyof I ? (null extends EntryOf<I[K]> ? false : true) : false;
}[Listed<O, "notNillable">];

/**
 * Whether each narrowed field exists in the instances `I` and is declared with exactly the class
 * of its reference, or with an array of it. `true` if so, otherwise `boolean` or `false`.
 */
export type NarrowedFit<I, O> = O extends { readonly types: infer T }
  ? {
      [K in keyof T]: K extends keyof I
        ? T[K] extends ClassReference<infer C>
          ? C extends NonNullable<EntryOf<I[K]>>
            ? NonNullable<EntryOf<I[K]>> extends C
              ? true
              : false
            : false
          : false
        : false;
    }[keyof T]
  : true;

/**
 * The class `C` if its declarations fit the options, otherwise `never`, so that the decorator
 * does not compile on a class that does not fit.
 */
export type RestrictedClass<C extends Constructor, O> = [
  RemovedFit<InstanceType<C>, O> | NarrowedFit<InstanceType<C>, O> | NotNillableFit<InstanceType<C>, O>,
] extends [true]
  ? C
  : never;

/**
 * The type of the decorator that `XmlRestriction()` returns. It lets the compiler check that the
 * class declares the removed and narrowed fields as the options say.
 */
export type RestrictionDecorator<O> = <C extends Constructor>(
  target: RestrictedClass<C, O>,
  context?: ClassDecoratorContext<C>
) => void;

/**
 * Marks a class as an XSD restriction of its base class. The class inherits the mapped fields of
 * its base and can only make them more precise: it removes fields, narrows the class of element
 * fields and makes nillable element fields not nillable. It narrows the types of those fields
 * with `declare`, which emits no code, and the options of this decorator change their mapping.
 * It can add fields only for elements or attributes that a wildcard field of the base matches.
 *
 * @param options - The removed and the narrowed fields
 * @returns The decorator, for legacy and Stage 3 decorators
 * @throws An {@link Error}, when the class is defined, if the class has `@XmlRestriction` twice;
 * `getMapping()` reports the other errors, such as a narrowed class that does not derive from the
 * inherited one
 * @example
 * ```typescript
 * @XmlRestriction({ removed: ["note"], types: { item: () => SpecialItem } })
 * class SpecialOrder extends Order {
 *   declare note?: never;
 *   declare item: SpecialItem;
 * }
 * ```
 */
export function XmlRestriction<const O extends RestrictionOptions>(options: O): RestrictionDecorator<O> {
  return classDecorator("@XmlRestriction", (record, className) => {
    if (record.restriction !== undefined) throw new Error(`@XmlRestriction is used twice on the class ${className}.`);
    record.restriction = {
      removed: [...(options.removed ?? [])],
      types: new Map(Object.entries(options.types ?? {})),
      notNillable: [...(options.notNillable ?? [])],
    };
  });
}
