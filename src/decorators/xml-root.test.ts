import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlRoot } from "./xml-root.js";

describe("@XmlRoot", () => {
  test("should record the root elements in the order in which they are written", () => {
    @XmlRoot("order", { namespace: "urn:example" })
    @XmlRoot("draft")
    @XmlRoot("archived", { namespace: "" })
    class Order {}
    expect(recordOf(Order).roots).toEqual([
      { localName: "order", namespace: "urn:example" },
      { localName: "draft", namespace: undefined },
      { localName: "archived", namespace: undefined },
    ]);
  });

  test("should reject the same root element twice", () => {
    expect(() => {
      @XmlRoot("order", { namespace: "urn:example" })
      @XmlRoot("order", { namespace: "urn:example" })
      class Order {}
      return Order;
    }).toThrow('@XmlRoot("order") is used twice on the class Order.');
  });

  test("should allow the same local name in different namespaces", () => {
    @XmlRoot("order", { namespace: "urn:a" })
    @XmlRoot("order", { namespace: "urn:b" })
    class Order {}
    expect(recordOf(Order).roots).toHaveLength(2);
  });

  test("should reject an empty name", () => {
    expect(() => {
      @XmlRoot("")
      class Order {}
      return Order;
    }).toThrow('@XmlRoot on the class "Order": "" is no valid local name.');
  });
});
