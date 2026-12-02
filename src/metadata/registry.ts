/**
 * The registry: resolves what the decorators recorded into the mapping of a class, with the
 * fields that the class inherits, and checks it.
 */

import { resolveFields } from "./fields.js";
import { ownRecord } from "./records.js";
import type { ClassRecord } from "./records.js";
import { baseMetadata, findOwnMetadata, metadataOf } from "./symbol-metadata.js";
import type { ClassMapping, Constructor, QName } from "../types.js";

/**
 * Returns the records of a class and of its base classes, base classes first.
 *
 * @param type - The class
 * @returns The records; empty if neither the class nor a base class has decorators of xmlbind-ts
 */
function recordsOf(type: Constructor): ClassRecord[] {
  const records: ClassRecord[] = [];
  for (let metadata = metadataOf(type); metadata !== undefined; metadata = baseMetadata(metadata)) {
    const record = ownRecord(metadata);
    if (record !== undefined) records.unshift(record);
  }
  return records;
}

/**
 * Tells whether a class has a mapping, without resolving it.
 *
 * @param type - The class
 * @returns Whether the class or a base class has decorators of xmlbind-ts
 */
function hasMapping(type: Constructor): boolean {
  return recordsOf(type).length > 0;
}

/**
 * Returns the root elements of a class. Only the class's own `@XmlRoot` decorators count; a
 * class without decorators of its own shares the metadata object of its base class, but not its
 * root elements.
 *
 * @param type - The class
 * @returns The root elements, frozen
 */
function rootsOf(type: Constructor): readonly QName[] {
  const metadata = findOwnMetadata(type);
  const record = metadata === undefined ? undefined : ownRecord(metadata);
  const roots = (record?.roots ?? []).map((root) =>
    Object.freeze({ namespace: root.namespace ?? null, localName: root.localName })
  );
  return Object.freeze(roots);
}

/**
 * Returns the mapping of a class to XML, with the fields that it inherits from its base classes.
 *
 * @param type - The class
 * @returns The resolved mapping, frozen
 * @throws An {@link Error} if neither the class nor a base class has a mapping, or if the mapping
 * has errors, such as two fields that map the same qualified name
 * @example
 * ```typescript
 * class Item {
 *   @XmlAttribute("sku")
 *   sku?: string;
 * }
 *
 * getMapping(Item).fields;
 * // [{ kind: "attribute", field: "sku", name: { namespace: null, localName: "sku" } }]
 * ```
 */
export function getMapping(type: Constructor): ClassMapping {
  const records = recordsOf(type);
  if (records.length === 0) {
    throw new Error(`Class ${type.name} has no mapping: neither it nor a base class has decorators of xmlbind-ts.`);
  }
  return Object.freeze({ type, roots: rootsOf(type), fields: resolveFields(type, records, hasMapping) });
}
