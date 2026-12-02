/**
 * The decorator `@XmlAttribute`, which maps a field to an attribute.
 */

import { fieldDecorator } from "../metadata/registration.js";
import type { FieldDecorator } from "../metadata/registration.js";
import { checkName } from "../metadata/names.js";

/**
 * The options of `@XmlAttribute`.
 */
export interface AttributeOptions {
  /**
   * The namespace URI of the attribute. Without it, the attribute has no namespace; `""` also
   * means no namespace.
   */
  readonly namespace?: string;
}

/**
 * Maps a field to an attribute. The field holds the value of the attribute as a string.
 *
 * @param name - The local name of the attribute, without a prefix; the name of the field if omitted
 * @param options - The options of the attribute
 * @returns The decorator, for legacy and Stage 3 decorators
 * @throws An {@link Error}, when the class is defined, if the name is no valid local name, or if
 * the namespace is the one of namespace declarations
 * @example
 * ```typescript
 * class Item {
 *   @XmlAttribute("sku")
 *   sku?: string;
 *
 *   @XmlAttribute("lang", { namespace: "http://www.w3.org/XML/1998/namespace" })
 *   lang?: string;
 * }
 * ```
 */
export function XmlAttribute(name?: string, options: AttributeOptions = {}): FieldDecorator<string | undefined> {
  return fieldDecorator("@XmlAttribute", (field) => {
    const localName = name ?? field;
    checkName("@XmlAttribute", `the field "${field}"`, localName, options.namespace);
    return { kind: "attribute", field, localName, namespace: options.namespace };
  });
}
