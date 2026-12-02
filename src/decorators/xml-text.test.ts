import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlText } from "./xml-text.js";

describe("@XmlText", () => {
  test("should record the field as the text of the element", () => {
    class Item {
      @XmlText()
      description?: string;
    }
    expect(recordOf(Item).fields).toEqual([{ kind: "text", field: "description" }]);
  });

  test("should only accept string fields at compile time", () => {
    class Item {
      // @ts-expect-error -- the text is a string
      @XmlText()
      count?: number;
    }
    expect(recordOf(Item).fields).toHaveLength(1);
  });
});
