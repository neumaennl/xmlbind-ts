/**
 * The decorator `@XmlAnyAttribute`, which maps a field to the attributes that no other field
 * maps.
 */

import { fieldDecorator } from "../metadata/registration.js";
import type { FieldDecorator } from "../metadata/registration.js";

/**
 * Maps a field to the attributes that no other field of the class maps. The binder decides the
 * type of the value; until then, it is an object.
 *
 * @returns The decorator, for legacy and Stage 3 decorators
 */
export function XmlAnyAttribute(): FieldDecorator<object | undefined> {
  return fieldDecorator("@XmlAnyAttribute", (field) => ({ kind: "anyAttribute", field }));
}
