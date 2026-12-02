/**
 * Resolves the fields of a class from the records of the class and its base classes, and checks
 * them. The registry uses it for `getMapping()`.
 */

import type { ClassRecord, FieldRecord, RestrictionRecord, UnnamedKind } from "./records.js";
import type { ClassReference, Constructor, ElementMapping, FieldMapping, QName } from "../types.js";

/**
 * Tells whether a class has a mapping, without resolving it. Used to check lazy class
 * references, which may refer back to the class being resolved.
 */
export type HasMapping = (type: Constructor) => boolean;

/**
 * Resolves a namespace as a decorator gives it.
 *
 * @param namespace - The namespace of the decorator; `undefined` for the default
 * @param fallback - The default namespace of the class
 * @returns The namespace URI, or `null` for no namespace
 */
function resolveNamespace(namespace: string | undefined, fallback: string | undefined): string | null {
  const resolved = namespace ?? fallback;
  return resolved === undefined || resolved === "" ? null : resolved;
}

/**
 * Writes a qualified name in Clark notation, `{namespace}localName`, for keys and messages.
 *
 * @param name - The qualified name
 * @returns The name in Clark notation, or the local name alone if it has no namespace
 */
function clark(name: QName): string {
  return name.namespace === null ? name.localName : `{${name.namespace}}${name.localName}`;
}

/**
 * Tells whether a value is a class. A lazy class reference that is used wrongly, for example
 * from JavaScript, can return something else.
 *
 * @param value - The value that a lazy class reference returned
 * @returns Whether the value is a function, as every class is
 */
function isClass(value: unknown): value is Constructor {
  return typeof value === "function";
}

/**
 * Calls a lazy class reference and checks the class it returns.
 *
 * @param reference - The lazy class reference
 * @param hasMapping - Tells whether a class has a mapping
 * @param where - The class and field, for error messages
 * @returns The class
 * @throws An {@link Error} if the reference returns no class, or a class without a mapping
 */
function resolveReference(reference: ClassReference, hasMapping: HasMapping, where: string): Constructor {
  const type = reference();
  if (!isClass(type)) {
    throw new Error(`${where}: its type returns no class. Give the class as a function, such as () => Item.`);
  }
  if (!hasMapping(type)) {
    throw new Error(
      `${where}: its type ${type.name} has no mapping: neither it nor a base class has decorators of xmlbind-ts.`
    );
  }
  return type;
}

/**
 * Resolves the field of one record.
 *
 * @param field - The record of the field
 * @param record - The record of the class that declares the field
 * @param hasMapping - Tells whether a class has a mapping
 * @param where - The class and field, for error messages
 * @returns The field mapping, frozen
 * @throws An {@link Error} if a class reference does not fit, or if an attribute is the namespace
 * declaration `xmlns`
 */
function resolveField(field: FieldRecord, record: ClassRecord, hasMapping: HasMapping, where: string): FieldMapping {
  switch (field.kind) {
    case "attribute": {
      const name = {
        namespace: resolveNamespace(field.namespace, record.defaults?.attributeNamespace),
        localName: field.localName,
      };
      if (name.namespace === null && name.localName === "xmlns") {
        throw new Error(
          `${where}: an attribute "xmlns" without a namespace declares a namespace and cannot be mapped.`
        );
      }
      return Object.freeze({ kind: field.kind, field: field.field, name: Object.freeze(name) });
    }
    case "element": {
      const name = {
        namespace: resolveNamespace(field.namespace, record.defaults?.elementNamespace),
        localName: field.localName,
      };
      const type = field.type === undefined ? undefined : resolveReference(field.type, hasMapping, where);
      return Object.freeze({
        kind: field.kind,
        field: field.field,
        name: Object.freeze(name),
        type,
        array: field.array,
        nillable: field.nillable,
      });
    }
    default:
      return Object.freeze({ kind: field.kind, field: field.field });
  }
}

/**
 * Finds an inherited field that a restriction changes.
 *
 * @param fields - The inherited fields
 * @param field - The name of the field
 * @param change - What the restriction does, for error messages, such as `removes`
 * @param className - The name of the class, for error messages
 * @returns The index of the field
 * @throws An {@link Error} if the class does not inherit the field
 */
function inheritedIndex(fields: readonly FieldMapping[], field: string, change: string, className: string): number {
  const index = fields.findIndex((mapping) => mapping.field === field);
  if (index < 0) throw new Error(`Class ${className} ${change} the field "${field}", which it does not inherit.`);
  return index;
}

/**
 * Finds an inherited element field that a restriction changes.
 *
 * @param fields - The inherited fields
 * @param field - The name of the field
 * @param change - What the restriction does, for error messages, such as `narrows`
 * @param className - The name of the class, for error messages
 * @returns The index of the field and its mapping
 * @throws An {@link Error} if the class does not inherit the field, or if it is no element field
 */
function inheritedElement(
  fields: readonly FieldMapping[],
  field: string,
  change: string,
  className: string
): { readonly index: number; readonly mapping: ElementMapping } {
  const index = inheritedIndex(fields, field, change, className);
  const mapping = fields[index];
  if (mapping?.kind !== "element") {
    throw new Error(`Class ${className} ${change} the field "${field}", which is no element field.`);
  }
  return { index, mapping };
}

/**
 * Tells whether a class is the same as another one or derives from it.
 *
 * @param type - The class
 * @param base - The other class
 * @returns Whether `type` is `base` or a subclass of it
 */
function derivesFrom(type: Constructor, base: Constructor): boolean {
  return type === base || Object.prototype.isPrototypeOf.call(base.prototype, type.prototype);
}

/**
 * Applies a restriction to the fields that a class inherits.
 *
 * @param fields - The inherited fields, changed in place
 * @param restriction - The changes of the restriction
 * @param hasMapping - Tells whether a class has a mapping
 * @param className - The name of the class, for error messages
 * @throws An {@link Error} if the restriction removes a field and also changes it, names a field
 * that is not inherited, narrows the
 * class of a field that has none or to a class that does not derive from it, or makes a field
 * not nillable that is not nillable
 */
function restrict(
  fields: FieldMapping[],
  restriction: RestrictionRecord,
  hasMapping: HasMapping,
  className: string
): void {
  for (const field of restriction.removed) {
    if (restriction.types.has(field) || restriction.notNillable.includes(field)) {
      throw new Error(`Class ${className} removes the field "${field}" and also changes it.`);
    }
  }
  for (const [field, reference] of restriction.types) {
    const { index, mapping } = inheritedElement(fields, field, "narrows", className);
    if (mapping.type === undefined) {
      throw new Error(`Class ${className} narrows the class of the field "${field}", which has no class.`);
    }
    const type = resolveReference(reference, hasMapping, `Class ${className}, field "${field}"`);
    if (!derivesFrom(type, mapping.type)) {
      throw new Error(
        `Class ${className} narrows the class of the field "${field}" to ${type.name}, which does not derive from ${mapping.type.name}.`
      );
    }
    fields[index] = Object.freeze({ ...mapping, type });
  }
  for (const field of restriction.notNillable) {
    const { index, mapping } = inheritedElement(fields, field, "makes not nillable", className);
    if (!mapping.nillable) {
      throw new Error(
        `Class ${className} makes the field "${field}" not nillable, which is not nillable in its base class.`
      );
    }
    fields[index] = Object.freeze({ ...mapping, nillable: false });
  }
  for (const field of restriction.removed) {
    fields.splice(inheritedIndex(fields, field, "removes", className), 1);
  }
}

/**
 * Checks that the fields that a restriction declares are allowed: XSD lets a restriction add
 * only elements and attributes that a wildcard of its base matches.
 *
 * @param inherited - The fields that the class inherits, before the restriction changes them
 * @param record - The record of the restriction
 * @param className - The name of the class, for error messages
 * @throws An {@link Error} if the restriction has no base class with a mapping, or declares a
 * field that no wildcard of its base matches
 */
function checkRestrictionFields(inherited: readonly FieldMapping[], record: ClassRecord, className: string): void {
  const wildcards = new Set(inherited.map((field) => field.kind));
  for (const field of record.fields) {
    const allowed =
      (field.kind === "element" && wildcards.has("anyElement")) ||
      (field.kind === "attribute" && wildcards.has("anyAttribute"));
    if (!allowed) {
      throw new Error(
        `Class ${className} is a restriction and maps the field "${field.field}", which no wildcard of its base matches.`
      );
    }
  }
}

/**
 * The decorators of the fields that have no name in XML, for error messages.
 */
const unnamed: Readonly<Record<UnnamedKind, string>> = {
  text: "@XmlText()",
  anyElement: "@XmlAnyElement()",
  anyAttribute: "@XmlAnyAttribute()",
};

/**
 * Checks the combination of the fields of a class.
 *
 * @param fields - The resolved fields
 * @param className - The name of the class, for error messages
 * @throws An {@link Error} if two fields map the same qualified name, if there is more than one
 * text field or wildcard field of a kind, or if a text field comes with element fields
 */
function checkFields(fields: readonly FieldMapping[], className: string): void {
  const seen = new Map<string, string>();
  for (const field of fields) {
    const key = "name" in field ? `${field.kind} ${clark(field.name)}` : field.kind;
    const other = seen.get(key);
    if (other !== undefined) {
      const what =
        "name" in field ? `the ${field.kind} ${clark(field.name)} twice` : `two fields with ${unnamed[field.kind]}`;
      throw new Error(`Class ${className} maps ${what}: "${other}" and "${field.field}".`);
    }
    seen.set(key, field.field);
  }
  const text = fields.find((field) => field.kind === "text");
  const element = fields.find((field) => field.kind === "element" || field.kind === "anyElement");
  if (text !== undefined && element !== undefined) {
    throw new Error(
      `Class ${className} maps the text field "${text.field}" and the element field "${element.field}". Mixed content needs a field of its own.`
    );
  }
}

/**
 * Resolves and checks the fields of a class.
 *
 * @param type - The class
 * @param records - The records of the class and its base classes, base classes first
 * @param hasMapping - Tells whether a class has a mapping
 * @returns The mapped fields, frozen
 * @throws An {@link Error} if a field is mapped in a base class and again in a subclass, if a
 * restriction does not fit the inherited fields, or if the fields do not fit together
 */
export function resolveFields(
  type: Constructor,
  records: readonly ClassRecord[],
  hasMapping: HasMapping
): readonly FieldMapping[] {
  const fields: FieldMapping[] = [];
  for (const record of records) {
    if (record.restriction !== undefined) {
      if (record === records[0])
        throw new Error(`Class ${type.name} is a restriction, but has no base class with a mapping.`);
      checkRestrictionFields(fields, record, type.name);
      restrict(fields, record.restriction, hasMapping, type.name);
    }
    for (const field of record.fields) {
      if (fields.some((mapping) => mapping.field === field.field)) {
        throw new Error(`Class ${type.name} maps the inherited field "${field.field}" again.`);
      }
      fields.push(resolveField(field, record, hasMapping, `Class ${type.name}, field "${field.field}"`));
    }
  }
  checkFields(fields, type.name);
  return Object.freeze(fields);
}
