/**
 * The decorator `@XmlType`, which sets the default namespaces of the fields of a class.
 */

import { classDecorator } from "../metadata/registration.js";
import type { MappingClassDecorator } from "../metadata/registration.js";
import { checkNamespace } from "../metadata/names.js";

/**
 * The options of `@XmlType`. They mirror `elementFormDefault` and `attributeFormDefault` of XSD.
 */
export interface TypeOptions {
  /** The default namespace of the element fields that the class declares. */
  readonly elementNamespace?: string;
  /** The default namespace of the attribute fields that the class declares. */
  readonly attributeNamespace?: string;
}

/**
 * Sets the default namespaces of the fields that the class declares. A field that sets
 * `namespace` itself overrides them. Inherited fields keep the defaults of their own class.
 *
 * @param options - The default namespaces
 * @returns The decorator, for legacy and Stage 3 decorators
 * @throws An {@link Error}, when the class is defined, if the class has `@XmlType` twice, or if a
 * namespace is the one of namespace declarations
 * @example
 * ```typescript
 * @XmlType({ elementNamespace: "urn:example:orders" })
 * class Order {
 *   @XmlElement("note") // in urn:example:orders
 *   note?: string;
 *
 *   @XmlAttribute("id") // in no namespace
 *   id?: string;
 * }
 * ```
 */
export function XmlType(options: TypeOptions = {}): MappingClassDecorator {
  return classDecorator("@XmlType", (record, className) => {
    if (record.defaults !== undefined) throw new Error(`@XmlType is used twice on the class ${className}.`);
    checkNamespace("@XmlType", `the class "${className}"`, options.elementNamespace);
    checkNamespace("@XmlType", `the class "${className}"`, options.attributeNamespace);
    record.defaults = { elementNamespace: options.elementNamespace, attributeNamespace: options.attributeNamespace };
  });
}
