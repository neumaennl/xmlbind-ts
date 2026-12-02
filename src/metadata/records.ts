/**
 * What the decorators record about a class, kept in its decorator metadata object under a
 * symbol private to xmlbind-ts. The registry resolves these records into the mapping.
 */

import type { ClassReference } from "../types.js";

/**
 * A field mapped to an attribute, as `@XmlAttribute` records it.
 */
export interface AttributeRecord {
  /** The kind of mapping, as in `FieldMapping`. */
  readonly kind: "attribute";
  /** The name of the field. */
  readonly field: string;
  /** The local name of the attribute. */
  readonly localName: string;
  /** The namespace as the decorator gives it: `undefined` for the default of the class, `""` for none. */
  readonly namespace: string | undefined;
}

/**
 * A field mapped to child elements, as `@XmlElement` records it.
 */
export interface ElementRecord {
  /** The kind of mapping, as in `FieldMapping`. */
  readonly kind: "element";
  /** The name of the field. */
  readonly field: string;
  /** The local name of the elements. */
  readonly localName: string;
  /** The namespace as the decorator gives it: `undefined` for the default of the class, `""` for none. */
  readonly namespace: string | undefined;
  /** The class of the value, or `undefined` for the text of the element. */
  readonly type: ClassReference | undefined;
  /** Whether the element can occur more than once. */
  readonly array: boolean;
  /** Whether an element can be nil. */
  readonly nillable: boolean;
}

/**
 * The kinds of fields without a name of their own in XML.
 */
export type UnnamedKind = "text" | "anyElement" | "anyAttribute";

/**
 * A field without a name of its own in XML: the text of the element, or a wildcard.
 */
export interface UnnamedRecord {
  /** The kind of mapping, as in `FieldMapping`. */
  readonly kind: UnnamedKind;
  /** The name of the field. */
  readonly field: string;
}

/**
 * A field as its decorator records it, before the registry resolves it.
 */
export type FieldRecord = AttributeRecord | ElementRecord | UnnamedRecord;

/**
 * A root element, as `@XmlRoot` records it.
 */
export interface RootRecord {
  /** The local name of the root element. */
  readonly localName: string;
  /** The namespace of the root element; `undefined` for none. `@XmlRoot` records `""` as `undefined`. */
  readonly namespace: string | undefined;
}

/**
 * The default namespaces of the fields that a class declares, as `@XmlType` records them.
 */
export interface NamespaceDefaults {
  /** The default namespace of the element fields. */
  readonly elementNamespace: string | undefined;
  /** The default namespace of the attribute fields. */
  readonly attributeNamespace: string | undefined;
}

/**
 * The changes of a restriction to the fields it inherits, as `@XmlRestriction` records them.
 */
export interface RestrictionRecord {
  /** The inherited fields that the restriction removes. */
  readonly removed: readonly string[];
  /** The inherited element fields whose class the restriction narrows, with the new class. */
  readonly types: ReadonlyMap<string, ClassReference>;
  /** The inherited element fields that are not nillable in the restriction. */
  readonly notNillable: readonly string[];
}

/**
 * What the decorators of one class record. Each class with decorators has its own record; the
 * records of its base classes are in the metadata objects that its metadata object inherits from.
 */
export class ClassRecord {
  /** The fields that this class declares, in the order of their declaration. */
  readonly fields: FieldRecord[] = [];
  /** The root elements of the class, in the order of the decorators. */
  readonly roots: RootRecord[] = [];
  /** The default namespaces of the fields that this class declares, if it has `@XmlType`. */
  defaults: NamespaceDefaults | undefined;
  /** The changes to the inherited fields, if the class is a restriction. */
  restriction: RestrictionRecord | undefined;
}

/**
 * The key of the record in a metadata object. Other libraries that use the same metadata object
 * do not see it.
 */
const recordKey = Symbol("xmlbind-ts");

/**
 * Returns the record of the class that a metadata object belongs to, without the records of its
 * base classes.
 *
 * @param metadata - The metadata object of a class
 * @returns The record, or `undefined` if the decorators of xmlbind-ts recorded nothing in it
 */
export function ownRecord(metadata: DecoratorMetadataObject): ClassRecord | undefined {
  if (!Object.hasOwn(metadata, recordKey)) return undefined;
  const record = metadata[recordKey];
  return record instanceof ClassRecord ? record : undefined;
}

/**
 * Returns the record of the class that a metadata object belongs to, and creates it if there is
 * none.
 *
 * @param metadata - The own metadata object of a class
 * @returns The record of the class
 */
export function recordIn(metadata: DecoratorMetadataObject): ClassRecord {
  const existing = ownRecord(metadata);
  if (existing !== undefined) return existing;
  const record = new ClassRecord();
  metadata[recordKey] = record;
  return record;
}
