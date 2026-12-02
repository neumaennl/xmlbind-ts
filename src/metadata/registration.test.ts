import { recordOf } from "../../__tests__/test-utils/index.js";
import { classDecorator, fieldDecorator } from "./registration.js";
import type { FieldDecorator, MappingClassDecorator, PublicFieldContext } from "./registration.js";
import { baseMetadata, metadataOf } from "./symbol-metadata.js";

/**
 * A field decorator for string fields, made with the registration helper.
 *
 * @param name - The local name; the name of the field if omitted
 * @returns The decorator
 */
function Mark(name?: string): FieldDecorator<string | undefined> {
  return fieldDecorator("@Mark", (field) => ({
    kind: "attribute",
    field,
    localName: name ?? field,
    namespace: undefined,
  }));
}

describe("fieldDecorator()", () => {
  test("should record the fields of a class in the order of their declaration", () => {
    class Item {
      @Mark("b")
      second?: string;

      @Mark()
      first?: string;
    }
    expect(recordOf(Item).fields).toEqual([
      { kind: "attribute", field: "second", localName: "b", namespace: undefined },
      { kind: "attribute", field: "first", localName: "first", namespace: undefined },
    ]);
  });

  test("should record the fields of a subclass in its own metadata object", () => {
    class Base {
      @Mark()
      id?: string;
    }
    class Derived extends Base {
      @Mark()
      name?: string;
    }
    expect(recordOf(Base).fields.map((field) => field.field)).toEqual(["id"]);
    expect(recordOf(Derived).fields.map((field) => field.field)).toEqual(["name"]);
    expect(baseMetadata(metadataOf(Derived)!)).toBe(metadataOf(Base));
  });

  test("should accept mandatory fields and fields of narrower string types", () => {
    class Item {
      @Mark()
      id!: string;

      @Mark()
      color?: "red" | "blue";
    }
    expect(recordOf(Item).fields.map((field) => field.field)).toEqual(["id", "color"]);
  });

  test("should reject fields of another type at compile time", () => {
    class Item {
      // @ts-expect-error -- a number is not a string
      @Mark()
      count?: number;

      // @ts-expect-error -- null is not a string
      @Mark()
      note?: string | null;
    }
    expect(recordOf(Item).fields).toHaveLength(2);
  });

  test("should reject a second mapping decorator on the same field", () => {
    expect(() => {
      class Item {
        @Mark("a")
        @Mark("b")
        value?: string;
      }
      return Item;
    }).toThrow('@Mark on the field "value": the field already has a mapping decorator.');
  });

  test("should reject a static field", () => {
    expect(() => {
      class Item {
        // @ts-expect-error -- a static field
        @Mark()
        static value?: string;
      }
      return Item;
    }).toThrow('@Mark can only be used on public instance fields, not on the static field "value".');
  });

  test("should reject a method", () => {
    expect(() => {
      class Item {
        /**
         * A method, which cannot be mapped.
         *
         * @returns An empty string
         */
        // @ts-expect-error -- a method
        @Mark()
        value(): string {
          return "";
        }
      }
      return Item;
    }).toThrow(/^@Mark can only be used on public instance fields, not on the method (or accessor )?"value"\.$/);
  });

  test("should reject a field with a symbol as its name", () => {
    const key = Symbol("value");
    expect(() => {
      class Item {
        // @ts-expect-error -- a symbol as the name
        @Mark()
        [key]?: string;
      }
      return Item;
    }).toThrow("@Mark can only be used on public instance fields, not on the field Symbol(value).");
  });

  test("should reject a Stage 3 context without metadata", () => {
    const context: PublicFieldContext<string | undefined> = {
      kind: "field",
      name: "value",
      static: false,
      private: false,
      metadata: undefined,
      access: { has: () => true, get: () => undefined, set: () => undefined },
      addInitializer: () => undefined,
    };
    expect(() => {
      Mark()(undefined, context);
    }).toThrow('@Mark on the field "value" got no context.metadata. Stage 3 decorators need TypeScript 5.2 or later.');
  });

  test("should reject a legacy call without a class", () => {
    expect(() => {
      Reflect.apply(Mark(), undefined, [undefined, "value"]);
    }).toThrow('@Mark got no class for the field "value"; it must be used as a decorator.');
  });
});

/**
 * A class decorator, made with the registration helper, that records a root element.
 *
 * @param name - The local name of the root element
 * @returns The decorator
 */
function Root(name: string): MappingClassDecorator {
  return classDecorator("@Root", (record) => {
    record.roots.push({ localName: name, namespace: undefined });
  });
}

describe("classDecorator()", () => {
  test("should change the record in the own metadata object of the class", () => {
    @Root("base")
    class Base {}
    @Root("derived")
    class Derived extends Base {}
    expect(recordOf(Base).roots).toEqual([{ localName: "base", namespace: undefined }]);
    expect(recordOf(Derived).roots).toEqual([{ localName: "derived", namespace: undefined }]);
  });

  test("should pass the name of the class to the update", () => {
    const update = vi.fn();
    const Named = classDecorator("@Named", update);
    @Named
    class Item {}
    expect(update).toHaveBeenCalledWith(recordOf(Item), "Item");
  });

  test("should reject a class whose constructor needs arguments at compile time", () => {
    // @ts-expect-error -- the binder cannot create objects of this class
    @Root("item")
    class Item {
      /**
       * A constructor with an argument, which the binder cannot pass.
       *
       * @param id - The identifier
       */
      constructor(readonly id: string) {}
    }
    expect(recordOf(Item).roots).toHaveLength(1);
  });

  test("should reject a field", () => {
    expect(() => {
      class Item {
        // @ts-expect-error -- a field
        @Root("item")
        value?: string;
      }
      return Item;
    }).toThrow(/^@Root can only be used on classes, not on the (member|field) "?value"?\.$/);
  });

  test("should reject a Stage 3 context without metadata", () => {
    class Item {}
    const context: ClassDecoratorContext<typeof Item> = {
      kind: "class",
      name: "Item",
      metadata: undefined,
      addInitializer: () => undefined,
    };
    expect(() => {
      Root("item")(Item, context);
    }).toThrow('@Root on the class "Item" got no context.metadata. Stage 3 decorators need TypeScript 5.2 or later.');
  });
});
