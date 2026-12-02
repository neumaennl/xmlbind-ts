import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlType } from "./xml-type.js";

describe("@XmlType", () => {
  test("should record the default namespaces of the class", () => {
    @XmlType({ elementNamespace: "urn:elements", attributeNamespace: "urn:attributes" })
    class Item {}
    expect(recordOf(Item).defaults).toEqual({ elementNamespace: "urn:elements", attributeNamespace: "urn:attributes" });
  });

  test("should record no default namespaces without options", () => {
    @XmlType()
    class Item {}
    expect(recordOf(Item).defaults).toEqual({ elementNamespace: undefined, attributeNamespace: undefined });
  });

  test("should accept an abstract class", () => {
    @XmlType({ elementNamespace: "urn:elements" })
    abstract class Shape {}
    expect(recordOf(Shape).defaults?.elementNamespace).toBe("urn:elements");
  });

  test("should reject a second @XmlType on the same class", () => {
    expect(() => {
      @XmlType({ elementNamespace: "urn:a" })
      @XmlType({ elementNamespace: "urn:b" })
      class Item {}
      return Item;
    }).toThrow("@XmlType is used twice on the class Item.");
  });

  test("should reject the namespace of namespace declarations", () => {
    expect(() => {
      @XmlType({ attributeNamespace: "http://www.w3.org/2000/xmlns/" })
      class Item {}
      return Item;
    }).toThrow('@XmlType on the class "Item": no element or attribute can be in the namespace');
  });
});
