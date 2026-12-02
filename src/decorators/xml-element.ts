/**
 * The decorator `@XmlElement`, which maps a field to child elements.
 */

import { fieldDecorator } from "../metadata/registration.js";
import type { FieldDecorator } from "../metadata/registration.js";
import { checkName } from "../metadata/names.js";
import type { ClassReference } from "../types.js";

/**
 * The options of `@XmlElement`.
 */
export interface ElementOptions {
  /**
   * The namespace URI of the elements. Without it, the default of the class applies
   * (`@XmlType`); `""` means no namespace.
   */
  readonly namespace?: string;
  /**
   * The class of the value of an element, given as a function that returns it: `() => Item`.
   * Without it, the field holds the text of the element.
   */
  readonly type?: ClassReference;
  /** Whether the element can occur more than once. The field then holds an array, which is never optional. */
  readonly array?: boolean;
  /** Whether an element can be nil (`xsi:nil="true"`). The field, or an entry of the array, can then be `null`. */
  readonly nillable?: boolean;
}

/**
 * The value of an option in `O`, or `undefined` if `O` does not have it. Options in a variable of
 * the type `ElementOptions` may or may not have each option.
 */
export type OptionOf<O, K extends keyof ElementOptions> = K extends keyof O ? O[K] : undefined;

/**
 * The value of one element with the given options: a string without `type`, an object of the
 * class of `type`, and `null` if the element is nillable. If the options are in a variable, each
 * of them is possible.
 */
export type ElementValue<O extends ElementOptions> =
  | (undefined extends OptionOf<O, "type"> ? string : never)
  | (NonNullable<OptionOf<O, "type">> extends ClassReference<infer T> ? T : never)
  | (true extends OptionOf<O, "nillable"> ? null : never);

/**
 * The type of a field with the given options: the value of one element, which may be
 * `undefined`, or with `array: true` an array of them, which is never optional.
 */
export type ElementField<O extends ElementOptions> =
  | (true extends OptionOf<O, "array"> ? Array<ElementValue<O>> : never)
  | ([Exclude<OptionOf<O, "array">, true>] extends [never] ? never : ElementValue<O> | undefined);

/**
 * The options of `@XmlElement` when none are given: none of them is set.
 */
export type NoOptions = Readonly<Partial<Record<keyof ElementOptions, undefined>>>;

/**
 * Maps a field to child elements of one qualified name. The types of the decorator make the
 * compiler check the type of the field: a string, an object of the class of `type`, or an array
 * of them with `array: true`, which must not be optional; `null` is allowed only with
 * `nillable: true`.
 *
 * @param name - The local name of the elements, without a prefix; the name of the field if omitted
 * @param options - The options of the elements
 * @returns The decorator, for legacy and Stage 3 decorators
 * @throws An {@link Error}, when the class is defined, if the name is no valid local name, or if
 * the namespace is the one of namespace declarations
 * @example
 * ```typescript
 * @XmlType({ elementNamespace: "urn:example:orders" })
 * class Order {
 *   @XmlElement("item", { type: () => Item, array: true })
 *   items: Item[] = [];
 *
 *   @XmlElement("note", { nillable: true })
 *   note?: string | null;
 * }
 * ```
 */
export function XmlElement<const O extends ElementOptions = NoOptions>(
  name?: string,
  options?: O
): FieldDecorator<ElementField<O>> {
  return fieldDecorator("@XmlElement", (field) => {
    const localName = name ?? field;
    checkName("@XmlElement", `the field "${field}"`, localName, options?.namespace);
    return {
      kind: "element",
      field,
      localName,
      namespace: options?.namespace,
      type: options?.type,
      array: options?.array ?? false,
      nillable: options?.nillable ?? false,
    };
  });
}
