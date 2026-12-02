import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlAnyAttribute } from "./xml-any-attribute.js";

describe("@XmlAnyAttribute", () => {
  test("should record the field as the wildcard for attributes", () => {
    class Item {
      @XmlAnyAttribute()
      other?: object;
    }
    expect(recordOf(Item).fields).toEqual([{ kind: "anyAttribute", field: "other" }]);
  });

  test("should only accept object fields at compile time", () => {
    class Item {
      // @ts-expect-error -- the attributes are an object
      @XmlAnyAttribute()
      other?: string;
    }
    expect(recordOf(Item).fields).toHaveLength(1);
  });
});
