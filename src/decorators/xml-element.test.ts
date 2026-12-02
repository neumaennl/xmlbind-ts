import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlElement } from "./xml-element.js";
import type { ElementOptions } from "./xml-element.js";

class Item {
  id = "";
}

describe("@XmlElement", () => {
  test("should record the defaults if no name and no options are given", () => {
    class Order {
      @XmlElement()
      note?: string;
    }
    expect(recordOf(Order).fields).toEqual([
      {
        kind: "element",
        field: "note",
        localName: "note",
        namespace: undefined,
        type: undefined,
        array: false,
        nillable: false,
      },
    ]);
  });

  test("should record the name and the options that are given", () => {
    const type = (): typeof Item => Item;
    class Order {
      @XmlElement("item", { namespace: "urn:example", type, array: true, nillable: true })
      items: Array<Item | null> = [];
    }
    expect(recordOf(Order).fields).toEqual([
      {
        kind: "element",
        field: "items",
        localName: "item",
        namespace: "urn:example",
        type,
        array: true,
        nillable: true,
      },
    ]);
  });

  test("should accept fields that fit the options at compile time", () => {
    class Order {
      @XmlElement()
      note?: string;

      @XmlElement("item", { type: () => Item })
      item!: Item;

      @XmlElement("entry", { array: true })
      entries: string[] = [];

      @XmlElement("comment", { nillable: true })
      comment?: string | null;
    }
    expect(recordOf(Order).fields).toHaveLength(4);
  });

  test("should reject fields that do not fit the options at compile time", () => {
    class Order {
      // @ts-expect-error -- without type, the value is a string
      @XmlElement()
      count?: number;

      // @ts-expect-error -- the value is an Item, not a string
      @XmlElement("item", { type: () => Item })
      item?: string;

      // @ts-expect-error -- with array, the field is an array
      @XmlElement("entry", { array: true })
      entry?: string;

      // @ts-expect-error -- null only with nillable
      @XmlElement("comment")
      comment?: string | null;

      // @ts-expect-error -- an array field is never optional
      @XmlElement("line", { array: true })
      lines?: string[];
    }
    expect(recordOf(Order).fields).toHaveLength(5);
  });

  test("should accept every field type that options in a variable allow at compile time", () => {
    const options: ElementOptions = { type: () => Item };
    class Order {
      @XmlElement("item", options)
      item?: Item;

      @XmlElement("note", options)
      note?: string;
    }
    expect(recordOf(Order).fields).toHaveLength(2);
  });

  test("should reject a field name that is no valid XML name if no name is given", () => {
    expect(() => {
      class Order {
        @XmlElement()
        $ref?: string;
      }
      return Order;
    }).toThrow('@XmlElement on the field "$ref": "$ref" is no valid local name.');
  });
});
