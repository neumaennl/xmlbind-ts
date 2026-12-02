import { recordOf } from "../../__tests__/test-utils/index.js";
import { XmlElement } from "./xml-element.js";
import { XmlRestriction } from "./xml-restriction.js";

class Item {
  id = "";
}
class SpecialItem extends Item {
  special = true;
}

class Order {
  @XmlElement("note")
  note?: string;

  @XmlElement("item", { type: () => Item })
  item?: Item;

  @XmlElement("entry", { type: () => Item, array: true })
  entries: Item[] = [];

  @XmlElement("comment", { nillable: true })
  comment?: string | null;
}

describe("@XmlRestriction", () => {
  test("should record the removed and the narrowed fields", () => {
    const special = (): typeof SpecialItem => SpecialItem;
    @XmlRestriction({ removed: ["note"], types: { item: special } })
    class SpecialOrder extends Order {
      declare note?: never;
      declare item: SpecialItem;
    }
    expect(recordOf(SpecialOrder).restriction).toEqual({
      removed: ["note"],
      types: new Map([["item", special]]),
      notNillable: [],
    });
  });

  test("should record an empty restriction without changes", () => {
    @XmlRestriction({})
    class SameOrder extends Order {}
    expect(recordOf(SameOrder).restriction).toEqual({ removed: [], types: new Map(), notNillable: [] });
  });

  test("should accept array fields and fields that are not nillable anymore at compile time", () => {
    @XmlRestriction({ removed: ["entries"], notNillable: ["comment"] })
    class ShortOrder extends Order {
      declare entries: never[];
      declare comment?: string;
    }
    @XmlRestriction({ types: { entries: () => SpecialItem } })
    class SpecialEntries extends Order {
      declare entries: SpecialItem[];
    }
    expect(recordOf(ShortOrder).restriction?.notNillable).toEqual(["comment"]);
    expect(recordOf(SpecialEntries).restriction?.types.size).toBe(1);
  });

  test("should reject a field that is still nillable at compile time", () => {
    // @ts-expect-error -- comment can still be null
    @XmlRestriction({ notNillable: ["comment"] })
    class StillNillable extends Order {}
    expect(recordOf(StillNillable).restriction?.notNillable).toEqual(["comment"]);
  });

  test("should reject a removed field that is not declared as never at compile time", () => {
    // @ts-expect-error -- note still has the type string
    @XmlRestriction({ removed: ["note"] })
    class SpecialOrder extends Order {}
    expect(recordOf(SpecialOrder).restriction?.removed).toEqual(["note"]);
  });

  test("should reject a narrowed field that is not declared with the new class at compile time", () => {
    // @ts-expect-error -- item is declared as SpecialItem, but the restriction gives Item
    @XmlRestriction({ types: { item: () => Item } })
    class WrongOrder extends Order {
      declare item: SpecialItem;
    }
    // @ts-expect-error -- item still has the type Item
    @XmlRestriction({ types: { item: () => SpecialItem } })
    class UndeclaredOrder extends Order {}
    expect(recordOf(WrongOrder).restriction?.types.size).toBe(1);
    expect(recordOf(UndeclaredOrder).restriction?.types.size).toBe(1);
  });

  test("should reject a second @XmlRestriction on the same class", () => {
    expect(() => {
      @XmlRestriction({})
      @XmlRestriction({})
      class SameOrder extends Order {}
      return SameOrder;
    }).toThrow("@XmlRestriction is used twice on the class SameOrder.");
  });
});
