import { XmlAttribute } from "../decorators/xml-attribute.js";
import { XmlElement } from "../decorators/xml-element.js";
import { XmlAnyElement } from "../decorators/xml-any-element.js";
import { XmlRestriction } from "../decorators/xml-restriction.js";
import { XmlRoot } from "../decorators/xml-root.js";
import { getMapping } from "./registry.js";

const ns = "urn:example";

describe("getMapping()", () => {
  test("should resolve the root elements and the fields of a class", () => {
    @XmlRoot("item", { namespace: ns })
    class Item {
      @XmlAttribute("sku")
      sku?: string;
    }
    expect(getMapping(Item)).toEqual({
      type: Item,
      roots: [{ namespace: ns, localName: "item" }],
      fields: [{ kind: "attribute", field: "sku", name: { namespace: null, localName: "sku" } }],
    });
  });

  test("should put the fields of the base classes first", () => {
    class Base {
      @XmlAttribute()
      id?: string;
    }
    class Middle extends Base {}
    class Derived extends Middle {
      @XmlAttribute()
      name?: string;
    }
    expect(getMapping(Derived).fields.map((field) => field.field)).toEqual(["id", "name"]);
  });

  test("should give a subclass without decorators the fields, but not the root elements of its base", () => {
    @XmlRoot("base")
    class Base {
      @XmlAttribute()
      id?: string;
    }
    class Plain extends Base {}
    const mapping = getMapping(Plain);
    expect(mapping.type).toBe(Plain);
    expect(mapping.roots).toEqual([]);
    expect(mapping.fields.map((field) => field.field)).toEqual(["id"]);
    expect(getMapping(Base).roots).toHaveLength(1);
  });

  test("should resolve classes that refer to each other", () => {
    class Parent {
      @XmlElement("child", { type: () => Child, array: true })
      children: Child[] = [];
    }
    class Child {
      @XmlElement("parent", { type: () => Parent })
      parent?: Parent;
    }
    expect(getMapping(Parent).fields[0]).toMatchObject({ type: Child });
    expect(getMapping(Child).fields[0]).toMatchObject({ type: Parent });
  });

  test("should reject a class reference to a class without a mapping", () => {
    class Plain {}
    class Item {
      @XmlElement("plain", { type: () => Plain })
      plain?: Plain;
    }
    expect(() => getMapping(Item)).toThrow(
      'Class Item, field "plain": its type Plain has no mapping: neither it nor a base class has decorators of xmlbind-ts.'
    );
  });

  test("should return a frozen mapping", () => {
    @XmlRoot("item")
    class Item {
      @XmlAttribute()
      id?: string;
    }
    const mapping = getMapping(Item);
    expect(Object.isFrozen(mapping)).toBe(true);
    expect(Object.isFrozen(mapping.roots)).toBe(true);
    expect(Object.isFrozen(mapping.roots[0])).toBe(true);
  });

  test("should reject a class without a mapping", () => {
    class Plain {}
    expect(() => getMapping(Plain)).toThrow(
      "Class Plain has no mapping: neither it nor a base class has decorators of xmlbind-ts."
    );
  });

  test("should reject a mapping with errors", () => {
    class Item {
      @XmlAttribute("id")
      id?: string;

      @XmlAttribute("id")
      key?: string;
    }
    expect(() => getMapping(Item)).toThrow('Class Item maps the attribute id twice: "id" and "key".');
  });

  test("should resolve the mapping of an abstract class", () => {
    abstract class Shape {
      @XmlAttribute()
      id?: string;
    }
    expect(getMapping(Shape).fields.map((field) => field.field)).toEqual(["id"]);
  });
});

describe("getMapping() of a restriction", () => {
  class Item {
    @XmlAttribute()
    id?: string;
  }
  class SpecialItem extends Item {
    special?: string;
  }
  class Order {
    @XmlElement("entry", { type: () => Item, array: true })
    entries: Item[] = [];

    @XmlElement("note", { nillable: true })
    note?: string | null;

    @XmlAnyElement()
    other: object[] = [];
  }

  test("should apply the changes of the restriction to the inherited fields", () => {
    @XmlRestriction({ removed: ["other"], types: { entries: () => SpecialItem }, notNillable: ["note"] })
    class SpecialOrder extends Order {
      declare entries: SpecialItem[];
      declare note?: string;
      declare other: never[];

      @XmlElement("extra")
      extra?: string;
    }
    expect(getMapping(SpecialOrder).fields).toEqual([
      {
        kind: "element",
        field: "entries",
        name: { namespace: null, localName: "entry" },
        type: SpecialItem,
        array: true,
        nillable: false,
      },
      {
        kind: "element",
        field: "note",
        name: { namespace: null, localName: "note" },
        type: undefined,
        array: false,
        nillable: false,
      },
      {
        kind: "element",
        field: "extra",
        name: { namespace: null, localName: "extra" },
        type: undefined,
        array: false,
        nillable: false,
      },
    ]);
    expect(getMapping(Order).fields).toHaveLength(3);
  });

  test("should give a subclass of a restriction the restricted fields", () => {
    @XmlRestriction({ removed: ["other"] })
    class ShortOrder extends Order {
      declare other: never[];
    }
    class Plain extends ShortOrder {}
    expect(getMapping(Plain).fields.map((field) => field.field)).toEqual(["entries", "note"]);
  });
});
