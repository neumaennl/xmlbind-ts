/**
 * The decorator `@XmlText`, which maps a field to the text of an element.
 */

import { fieldDecorator } from "../metadata/registration.js";
import type { FieldDecorator } from "../metadata/registration.js";

/**
 * Maps a field to the text of an element without child elements, for elements that have
 * attributes and text, such as `<item sku="A1">Blue pen</item>`. The field holds the text as a
 * string. A class has at most one such field and no element fields; mixed content needs a field
 * of its own.
 *
 * @returns The decorator, for legacy and Stage 3 decorators
 */
export function XmlText(): FieldDecorator<string | undefined> {
  return fieldDecorator("@XmlText", (field) => ({ kind: "text", field }));
}
