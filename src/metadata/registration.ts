/**
 * The registration helpers that all decorators use. `fieldDecorator()` creates the function that
 * the compiled class calls for a decorated field, and `FieldDecorator` is its type, which lets
 * the compiler check the field. `classDecorator()` and `MappingClassDecorator` do the same for
 * decorated classes.
 */

import { recordIn } from "./records.js";
import type { ClassRecord, FieldRecord } from "./records.js";
import type { Constructor } from "../types.js";
import { ownMetadataOf } from "./symbol-metadata.js";

/**
 * The type of the functions that `fieldDecorator()` creates: a field decorator for fields whose
 * values have the type `V`. Its two overloads are the calls of legacy and of Stage 3 decorators.
 * They let the compiler check that the field has the type `V`, possibly narrower, and that it is
 * a public instance field. The field may be optional only if `V` includes `undefined`; an array
 * field, for example, must not be optional.
 */
export interface FieldDecorator<V> {
  /**
   * The legacy form: called with the prototype of the class and the name of the field.
   *
   * @param target - The prototype of the class; not the class, which a static field would pass
   * @param key - The name of the field
   */
  <K extends string, T extends FieldOf<K, V>>(
    target: T extends abstract new (...args: never) => unknown ? never : T,
    key: K
  ): void;
  /**
   * The Stage 3 form: called with `undefined` and the context of the field.
   *
   * @param value - Always `undefined` for a field
   * @param context - The context of a public instance field
   */
  <F extends V>(value: undefined, context: PublicFieldContext<F>): void;
}

/**
 * An object with a field `K` of the type `V`. The field is optional if `V` includes `undefined`.
 */
export type FieldOf<K extends string, V> = undefined extends V ? Partial<Record<K, V>> : Record<K, V>;

/**
 * The context of a Stage 3 decorator on a public, non-static field with a string name.
 */
export type PublicFieldContext<F> = ClassFieldDecoratorContext<object, F> & {
  readonly static: false;
  readonly private: false;
  readonly name: string;
};

/**
 * The second argument of a decorator: the context with Stage 3 decorators, the name of the
 * member with legacy decorators.
 */
type ContextOrKey = DecoratorContext | string | symbol;

/**
 * Creates the record of a field from the name of the field.
 */
export type RecordFactory = (field: string) => FieldRecord;

/**
 * Creates the error for a decorator that is used elsewhere than on a public instance field.
 *
 * @param decorator - The name of the decorator
 * @param where - Where it is used, such as `the static field "x"`
 * @returns The error
 */
function misplaced(decorator: string, where: string): Error {
  return new Error(`${decorator} can only be used on public instance fields, not on ${where}.`);
}

/**
 * Describes where a decorator was used, for the message of an error.
 *
 * @param context - The context of a Stage 3 decorator
 * @returns A description such as `the static field "x"`
 */
function describeStage3(context: DecoratorContext): string {
  const name = String(context.name);
  if (context.kind !== "field") return `the ${context.kind} "${name}"`;
  if (context.static) return `the static field "${name}"`;
  if (context.private) return `the private field "${name}"`;
  return `the field ${name}`;
}

/**
 * Records a field of a Stage 3 decorator in `context.metadata`.
 *
 * @param decorator - The name of the decorator, for error messages
 * @param context - The context that TypeScript passes to the decorator
 * @param createRecord - Creates the record of the field
 * @throws An {@link Error} if the decorator is not on a public instance field with a string name,
 * or if TypeScript passes no `context.metadata`
 */
function registerStage3(decorator: string, context: DecoratorContext, createRecord: RecordFactory): void {
  if (context.kind !== "field" || context.static || context.private || typeof context.name !== "string") {
    throw misplaced(decorator, describeStage3(context));
  }
  const metadata = context.metadata;
  if (metadata === undefined) {
    throw new Error(
      `${decorator} on the field "${context.name}" got no context.metadata. Stage 3 decorators need TypeScript 5.2 or later.`
    );
  }
  register(decorator, metadata, createRecord(context.name));
}

/**
 * Records a field of a legacy decorator in the metadata object of the class.
 *
 * @param decorator - The name of the decorator, for error messages
 * @param target - The prototype of the class, or the class for a static field
 * @param key - The name of the field
 * @param descriptor - The property descriptor, which TypeScript passes only for methods and accessors
 * @param createRecord - Creates the record of the field
 * @throws An {@link Error} if the decorator is not on a public instance field with a string name, or
 * is not called as a decorator
 */
function registerLegacy(
  decorator: string,
  target: object | undefined,
  key: string | symbol,
  descriptor: PropertyDescriptor | undefined,
  createRecord: RecordFactory
): void {
  const name = String(key);
  if (target === undefined) {
    throw new Error(`${decorator} got no class for the field "${name}"; it must be used as a decorator.`);
  }
  if (typeof key !== "string") throw misplaced(decorator, `the field ${name}`);
  if (typeof target === "function") throw misplaced(decorator, `the static field "${name}"`);
  if (descriptor !== undefined) throw misplaced(decorator, `the method or accessor "${name}"`);
  register(decorator, ownMetadataOf(target.constructor), createRecord(key));
}

/**
 * Adds the record of a field to the record of its class.
 *
 * @param decorator - The name of the decorator, for error messages
 * @param metadata - The own metadata object of the class
 * @param field - The record of the field
 * @throws An {@link Error} if another decorator of xmlbind-ts already maps the same field
 */
function register(decorator: string, metadata: DecoratorMetadataObject, field: FieldRecord): void {
  const record = recordIn(metadata);
  if (record.fields.some((other) => other.field === field.field)) {
    throw new Error(`${decorator} on the field "${field.field}": the field already has a mapping decorator.`);
  }
  record.fields.push(field);
}

/**
 * Creates a field decorator that records a field when the class is defined.
 *
 * @param decorator - The name of the decorator, such as `@XmlAttribute`, for error messages
 * @param createRecord - Creates the record of the field from its name
 * @returns The function that the compiled class calls for the decorated field
 */
export function fieldDecorator<V>(decorator: string, createRecord: RecordFactory): FieldDecorator<V> {
  /**
   * The function that the compiled class calls for the decorated field. Nothing calls it by its
   * name, so the name does not matter. Its parameters accept the arguments of both kinds of
   * decorators; the second one tells the kind.
   *
   * @param target - `undefined` (Stage 3), or the prototype of the class (legacy)
   * @param contextOrKey - The context (Stage 3), or the name of the field (legacy)
   * @param descriptor - The property descriptor, which legacy decorators get for methods
   */
  function decorate(target: object | undefined, contextOrKey: ContextOrKey, descriptor?: PropertyDescriptor): void {
    if (typeof contextOrKey === "object") {
      registerStage3(decorator, contextOrKey, createRecord);
    } else {
      registerLegacy(decorator, target, contextOrKey, descriptor, createRecord);
    }
  }
  return decorate;
}

/**
 * The type of the functions that `classDecorator()` creates: a class decorator for mapped
 * classes. Legacy and Stage 3 decorators call it with the same first argument, the class; only
 * Stage 3 decorators add the context. It lets the compiler check that the constructor of the
 * class takes no arguments.
 */
export type MappingClassDecorator = <C extends Constructor>(target: C, context?: ClassDecoratorContext<C>) => void;

/**
 * Changes the record of a class for a class decorator.
 */
export type RecordUpdate = (record: ClassRecord, className: string) => void;

/**
 * Creates a class decorator that changes the record of the class when the class is defined.
 *
 * @param decorator - The name of the decorator, such as `@XmlType`, for error messages
 * @param update - Changes the record of the class
 * @returns The function that the compiled class calls for the decorated class
 */
export function classDecorator(decorator: string, update: RecordUpdate): MappingClassDecorator {
  /**
   * The function that the compiled class calls for the decorated class. Nothing calls it by its
   * name, so the name does not matter. Its parameters accept the arguments of both kinds of
   * decorators; the second one tells the kind.
   *
   * @param value - The class (legacy and Stage 3), or a prototype if used on a field (legacy)
   * @param context - The context (Stage 3), or the name of a field if used on one (legacy)
   * @throws An {@link Error} if the decorator is not used on a class, or if TypeScript passes no
   * `context.metadata`
   */
  function decorate(value: unknown, context?: ContextOrKey): void {
    if (typeof context === "object") {
      if (context.kind !== "class") {
        throw new Error(`${decorator} can only be used on classes, not on ${describeStage3(context)}.`);
      }
      if (context.metadata === undefined) {
        throw new Error(
          `${decorator} on the class "${String(context.name)}" got no context.metadata. Stage 3 decorators need TypeScript 5.2 or later.`
        );
      }
      update(recordIn(context.metadata), String(context.name));
    } else if (typeof value === "function" && context === undefined) {
      update(recordIn(ownMetadataOf(value)), value.name);
    } else {
      throw new Error(`${decorator} can only be used on classes, not on the member "${String(context)}".`);
    }
  }
  return decorate;
}
