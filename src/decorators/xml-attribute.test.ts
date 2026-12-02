import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlAttribute } from "./xml-attribute.js";

describe("@XmlAttribute", () => {
  test("should use the name of the field if no name is given", () => {
    class Item {
      @XmlAttribute()
      sku?: string;
    }
    expect(recordOf(Item).fields).toEqual([
      { kind: "attribute", field: "sku", localName: "sku", namespace: undefined },
    ]);
  });

  test("should record the name and the namespace that are given", () => {
    class Item {
      @XmlAttribute("lang", { namespace: "http://www.w3.org/XML/1998/namespace" })
      language?: string;

      @XmlAttribute("code", { namespace: "" })
      code?: string;
    }
    expect(recordOf(Item).fields).toEqual([
      {
        kind: "attribute",
        field: "language",
        localName: "lang",
        namespace: "http://www.w3.org/XML/1998/namespace",
      },
      { kind: "attribute", field: "code", localName: "code", namespace: "" },
    ]);
  });

  test("should only accept string fields at compile time", () => {
    class Item {
      // @ts-expect-error -- attributes are strings until value types exist
      @XmlAttribute()
      count?: number;
    }
    expect(recordOf(Item).fields).toHaveLength(1);
  });

  test("should reject a name with a prefix and the namespace of namespace declarations", () => {
    expect(() => {
      class Item {
        @XmlAttribute("xs:lang")
        lang?: string;
      }
      return Item;
    }).toThrow('@XmlAttribute on the field "lang": "xs:lang" is no valid local name.');
    expect(() => {
      class Item {
        @XmlAttribute("p", { namespace: "http://www.w3.org/2000/xmlns/" })
        prefix?: string;
      }
      return Item;
    }).toThrow('@XmlAttribute on the field "prefix": no element or attribute can be in the namespace');
  });
});
