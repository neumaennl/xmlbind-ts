/**
 * The decorator `@XmlRoot`, which maps a class to a root element.
 */

import { classDecorator } from "../metadata/registration.js";
import type { MappingClassDecorator } from "../metadata/registration.js";
import { checkName } from "../metadata/names.js";

/**
 * The options of `@XmlRoot`.
 */
export interface RootOptions {
  /** The namespace URI of the root element. Without it, or with `""`, it has no namespace. */
  readonly namespace?: string;
}

/**
 * Maps a class to a root element. A class can have several, for several global elements of the
 * same XSD type. Subclasses do not inherit them.
 *
 * @param name - The local name of the root element, without a prefix
 * @param options - The options of the root element
 * @returns The decorator, for legacy and Stage 3 decorators
 * @throws An {@link Error}, when the class is defined, if the class has the same root element
 * twice, if the name is no valid local name, or if the namespace is the one of namespace declarations
 * @example
 * ```typescript
 * @XmlRoot("order", { namespace: "urn:example:orders" })
 * @XmlRoot("draft", { namespace: "urn:example:orders" })
 * class Order {
 *   @XmlAttribute("id")
 *   id?: string;
 * }
 * ```
 */
export function XmlRoot(name: string, options: RootOptions = {}): MappingClassDecorator {
  return classDecorator("@XmlRoot", (record, className) => {
    checkName("@XmlRoot", `the class "${className}"`, name, options.namespace);
    const namespace = options.namespace === "" ? undefined : options.namespace;
    if (record.roots.some((root) => root.localName === name && root.namespace === namespace)) {
      throw new Error(`@XmlRoot("${name}") is used twice on the class ${className}.`);
    }
    // Decorators are applied from the bottom up; unshift() keeps the order in which they are written.
    record.roots.unshift({ localName: name, namespace });
  });
}
