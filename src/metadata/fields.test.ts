import { resolveFields } from "./fields.js";
import { ClassRecord } from "./records.js";
import type { AttributeRecord, ElementRecord, FieldRecord, RestrictionRecord } from "./records.js";
import type { ClassReference } from "../types.js";

const ns = "urn:example";

class Owner {}
class Item {}
class SpecialItem extends Item {}

class Other {}

const itemClass: ClassReference = () => Item;
const otherClass: ClassReference = () => Other;
const specialClass: ClassReference = () => SpecialItem;

/**
 * A stand-in for the registry, for which every class has a mapping.
 *
 * @returns Always `true`
 */
function allMapped(): boolean {
  return true;
}

/**
 * Creates the record of a class.
 *
 * @param fields - The records of the fields
 * @param options - Further settings of the record
 * @returns The record
 */
function record(fields: FieldRecord[], options: Partial<ClassRecord> = {}): ClassRecord {
  const created = Object.assign(new ClassRecord(), options);
  created.fields.push(...fields);
  return created;
}

/**
 * Creates the record of an attribute field.
 *
 * @param field - The name of the field and of the attribute
 * @param namespace - The namespace as a decorator gives it
 * @returns The record
 */
function attribute(field: string, namespace?: string): AttributeRecord {
  return { kind: "attribute", field, localName: field, namespace };
}

/**
 * Creates the record of an element field.
 *
 * @param field - The name of the field and of the element
 * @param options - Settings of the record that differ from the defaults
 * @returns The record
 */
function element(field: string, options: Partial<ElementRecord> = {}): ElementRecord {
  return {
    kind: "element",
    field,
    localName: field,
    namespace: undefined,
    type: undefined,
    array: false,
    nillable: false,
    ...options,
  };
}

describe("resolveFields()", () => {
  test("should apply the default namespaces of the class that declares a field", () => {
    const base = record([attribute("id"), element("note")], {
      defaults: { elementNamespace: ns, attributeNamespace: undefined },
    });
    const derived = record([attribute("lang"), element("extra")], {
      defaults: { elementNamespace: undefined, attributeNamespace: "urn:other" },
    });
    const fields = resolveFields(Owner, [base, derived], allMapped);
    expect(fields.map((field) => ("name" in field ? field.name : undefined))).toEqual([
      { namespace: null, localName: "id" },
      { namespace: ns, localName: "note" },
      { namespace: "urn:other", localName: "lang" },
      { namespace: null, localName: "extra" },
    ]);
  });

  test("should let the namespace of a field override the default, with '' for no namespace", () => {
    const fields = resolveFields(
      Owner,
      [
        record([element("a", { namespace: "" }), element("b", { namespace: "urn:other" })], {
          defaults: { elementNamespace: ns, attributeNamespace: undefined },
        }),
      ],
      allMapped
    );
    expect(fields.map((field) => ("name" in field ? field.name.namespace : undefined))).toEqual([null, "urn:other"]);
  });

  test("should resolve the class of an element field and keep its other settings", () => {
    const items = element("items", { type: itemClass, array: true, nillable: true });
    expect(resolveFields(Owner, [record([items])], allMapped)).toEqual([
      {
        kind: "element",
        field: "items",
        name: { namespace: null, localName: "items" },
        type: Item,
        array: true,
        nillable: true,
      },
    ]);
  });

  test("should map a field without a name in XML to its kind only", () => {
    const fields = resolveFields(Owner, [record([{ kind: "anyAttribute", field: "other" }])], allMapped);
    expect(fields).toEqual([{ kind: "anyAttribute", field: "other" }]);
  });

  test("should return frozen field mappings", () => {
    const fields = resolveFields(Owner, [record([element("a", { type: itemClass })])], allMapped);
    expect(Object.isFrozen(fields)).toBe(true);
    expect(fields.every((field) => Object.isFrozen(field) && "name" in field && Object.isFrozen(field.name))).toBe(
      true
    );
  });

  test("should reject a class reference that returns no class", () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return -- only JavaScript can pass a reference that returns no class; Reflect.get() imitates it
    const reference: ClassReference = () => Reflect.get({}, "missing");
    expect(() => resolveFields(Owner, [record([element("a", { type: reference })])], allMapped)).toThrow(
      'Class Owner, field "a": its type returns no class. Give the class as a function, such as () => Item.'
    );
  });

  test("should reject a class reference to a class without a mapping", () => {
    expect(() => resolveFields(Owner, [record([element("a", { type: itemClass })])], () => false)).toThrow(
      'Class Owner, field "a": its type Item has no mapping: neither it nor a base class has decorators of xmlbind-ts.'
    );
  });

  test("should reject a field that a subclass maps again", () => {
    expect(() => resolveFields(Owner, [record([attribute("id")]), record([attribute("id")])], allMapped)).toThrow(
      'Class Owner maps the inherited field "id" again.'
    );
  });

  test("should reject two fields of a kind with the same qualified name", () => {
    const fields = [attribute("id", ns), { ...attribute("key", ns), localName: "id" }];
    expect(() => resolveFields(Owner, [record(fields)], allMapped)).toThrow(
      `Class Owner maps the attribute {${ns}}id twice: "id" and "key".`
    );
  });

  test("should allow an attribute and an element with the same qualified name", () => {
    expect(
      resolveFields(Owner, [record([attribute("id"), element("idElement", { localName: "id" })])], allMapped)
    ).toHaveLength(2);
  });

  test.each([
    ["text", "@XmlText()"],
    ["anyElement", "@XmlAnyElement()"],
    ["anyAttribute", "@XmlAnyAttribute()"],
  ] as const)("should reject two fields of the kind %s", (kind, decorator): void => {
    const fields: FieldRecord[] = [
      { kind, field: "a" },
      { kind, field: "b" },
    ];
    expect(() => resolveFields(Owner, [record(fields)], allMapped)).toThrow(
      `Class Owner maps two fields with ${decorator}: "a" and "b".`
    );
  });

  test.each([
    ["an element field", element("note")],
    ["a wildcard element field", { kind: "anyElement", field: "note" } as const],
  ])("should reject a text field together with %s", (_what, other): void => {
    expect(() => resolveFields(Owner, [record([{ kind: "text", field: "value" }, other])], allMapped)).toThrow(
      'Class Owner maps the text field "value" and the element field "note". Mixed content needs a field of its own.'
    );
  });

  test("should reject an attribute xmlns without a namespace, but not with one", () => {
    expect(() => resolveFields(Owner, [record([attribute("xmlns")])], allMapped)).toThrow(
      'Class Owner, field "xmlns": an attribute "xmlns" without a namespace declares a namespace and cannot be mapped.'
    );
    expect(resolveFields(Owner, [record([attribute("xmlns", ns)])], allMapped)).toHaveLength(1);
  });

  test("should allow a text field together with attribute fields", () => {
    expect(resolveFields(Owner, [record([attribute("id"), { kind: "text", field: "value" }])], allMapped)).toHaveLength(
      2
    );
  });
});

/**
 * Creates the record of a restriction.
 *
 * @param changes - The changes that differ from none
 * @returns The record
 */
function restriction(changes: Partial<RestrictionRecord>): RestrictionRecord {
  return { removed: [], types: new Map(), notNillable: [], ...changes };
}

describe("resolveFields() with a restriction", () => {
  const base = record([
    attribute("id"),
    element("item", { type: itemClass }),
    element("note", { nillable: true }),
    { kind: "anyElement", field: "other" },
  ]);

  test("should remove fields, narrow classes and make fields not nillable, keeping their positions", () => {
    const changes = restriction({
      removed: ["other"],
      types: new Map([["item", specialClass]]),
      notNillable: ["note"],
    });
    const fields = resolveFields(Owner, [base, record([], { restriction: changes })], allMapped);
    expect(fields.map((field) => field.field)).toEqual(["id", "item", "note"]);
    expect(fields[1]).toMatchObject({ kind: "element", type: SpecialItem });
    expect(fields[2]).toMatchObject({ kind: "element", nillable: false });
  });

  test("should allow a restriction to map an element that a wildcard of its base matches", () => {
    const restricted = record([element("extra")], { restriction: restriction({ removed: ["other"] }) });
    expect(resolveFields(Owner, [base, restricted], allMapped).map((field) => field.field)).toEqual([
      "id",
      "item",
      "note",
      "extra",
    ]);
  });

  test.each([
    [restriction({ removed: ["missing"] }), 'Class Owner removes the field "missing", which it does not inherit.'],
    [
      restriction({ types: new Map([["missing", itemClass]]) }),
      'Class Owner narrows the field "missing", which it does not inherit.',
    ],
    [
      restriction({ types: new Map([["id", itemClass]]) }),
      'Class Owner narrows the field "id", which is no element field.',
    ],
    [
      restriction({ types: new Map([["note", itemClass]]) }),
      'Class Owner narrows the class of the field "note", which has no class.',
    ],
    [
      restriction({ types: new Map([["item", otherClass]]) }),
      'Class Owner narrows the class of the field "item" to Other, which does not derive from Item.',
    ],
    [
      restriction({ notNillable: ["item"] }),
      'Class Owner makes the field "item" not nillable, which is not nillable in its base class.',
    ],
  ])("should reject a restriction that does not fit the inherited fields (%#)", (changes, message): void => {
    expect(() => resolveFields(Owner, [base, record([], { restriction: changes })], allMapped)).toThrow(message);
  });

  test.each([
    ["an attribute without a wildcard", attribute("extra")],
    ["a text field", { kind: "text", field: "extra" } as const],
    ["a wildcard field", { kind: "anyAttribute", field: "extra" } as const],
  ])("should reject a restriction that maps %s", (_what, field): void => {
    expect(() => resolveFields(Owner, [base, record([field], { restriction: restriction({}) })], allMapped)).toThrow(
      'Class Owner is a restriction and maps the field "extra", which no wildcard of its base matches.'
    );
  });

  test("should reject a restriction without a base class with a mapping", () => {
    expect(() => resolveFields(Owner, [record([], { restriction: restriction({}) })], allMapped)).toThrow(
      "Class Owner is a restriction, but has no base class with a mapping."
    );
  });
});
