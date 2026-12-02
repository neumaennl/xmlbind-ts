/**
 * Entry point of `@neumaennl/xmlbind-ts`.
 *
 * Version 3 is reimplemented in parts (see `docs/architecture/001-reimplementation.md`).
 * The parts add their public API here.
 */

export { XmlAnyAttribute } from "./decorators/xml-any-attribute.js";
export { XmlAnyElement } from "./decorators/xml-any-element.js";
export { XmlAttribute } from "./decorators/xml-attribute.js";
export type { AttributeOptions } from "./decorators/xml-attribute.js";
export { XmlElement } from "./decorators/xml-element.js";
export type { ElementOptions } from "./decorators/xml-element.js";
export { XmlRestriction } from "./decorators/xml-restriction.js";
export type { RestrictionDecorator, RestrictionOptions } from "./decorators/xml-restriction.js";
export { XmlRoot } from "./decorators/xml-root.js";
export type { RootOptions } from "./decorators/xml-root.js";
export { XmlText } from "./decorators/xml-text.js";
export { XmlType } from "./decorators/xml-type.js";
export type { TypeOptions } from "./decorators/xml-type.js";
export { getMapping } from "./metadata/registry.js";
export type { FieldDecorator, MappingClassDecorator } from "./metadata/registration.js";
export type {
  AnyAttributeMapping,
  AnyElementMapping,
  AttributeMapping,
  ClassMapping,
  ClassReference,
  Constructor,
  ElementMapping,
  FieldMapping,
  QName,
  TextMapping,
} from "./types.js";
