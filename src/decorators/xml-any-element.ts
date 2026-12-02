/**
 * The decorator `@XmlAnyElement`, which maps a field to the child elements that no other field
 * maps.
 */

import { fieldDecorator } from "../metadata/registration.js";
import type { FieldDecorator } from "../metadata/registration.js";

/**
 * Maps a field to the child elements that no other field of the class maps. The field holds an
 * array. The binder decides the type of its entries; until then, they are objects.
 *
 * @returns The decorator, for legacy and Stage 3 decorators
 */
export function XmlAnyElement(): FieldDecorator<object[]> {
  return fieldDecorator("@XmlAnyElement", (field) => ({ kind: "anyElement", field }));
}
