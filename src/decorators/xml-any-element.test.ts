import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlAnyElement } from "./xml-any-element.js";

describe("@XmlAnyElement", () => {
  test("should record the field as the wildcard for elements", () => {
    class Item {
      @XmlAnyElement()
      other: object[] = [];
    }
    expect(recordOf(Item).fields).toEqual([{ kind: "anyElement", field: "other" }]);
  });

  test("should only accept array fields at compile time", () => {
    class Item {
      // @ts-expect-error -- the elements are an array
      @XmlAnyElement()
      other?: string;
    }
    expect(recordOf(Item).fields).toHaveLength(1);
  });
});
