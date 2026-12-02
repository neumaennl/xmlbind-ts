import { ClassRecord, ownRecord, recordIn } from "./records.js";

describe("recordIn()", () => {
  test("should create the record of a metadata object once", () => {
    const metadata: DecoratorMetadataObject = {};
    const record = recordIn(metadata);
    expect(record).toBeInstanceOf(ClassRecord);
    expect(record.fields).toEqual([]);
    expect(recordIn(metadata)).toBe(record);
  });

  test("should not use the record of the metadata object it inherits from", () => {
    const base: DecoratorMetadataObject = {};
    const derived: DecoratorMetadataObject = {};
    Object.setPrototypeOf(derived, base);
    const baseRecord = recordIn(base);
    expect(recordIn(derived)).not.toBe(baseRecord);
  });

  test("should keep the record hidden from the keys of the metadata object", () => {
    const metadata: DecoratorMetadataObject = {};
    recordIn(metadata);
    expect(Object.getOwnPropertySymbols(metadata).map((key) => key.description)).toEqual(["xmlbind-ts"]);
    expect(Object.getOwnPropertySymbols(metadata)[0]).not.toBe(Symbol.for("xmlbind-ts"));
  });
});

describe("ownRecord()", () => {
  test("should return undefined for a metadata object without a record", () => {
    expect(ownRecord({})).toBeUndefined();
  });

  test("should return undefined if only the metadata object it inherits from has a record", () => {
    const base: DecoratorMetadataObject = {};
    const derived: DecoratorMetadataObject = {};
    Object.setPrototypeOf(derived, base);
    recordIn(base);
    expect(ownRecord(derived)).toBeUndefined();
  });

  test("should return the record that recordIn() created", () => {
    const metadata: DecoratorMetadataObject = {};
    const record = recordIn(metadata);
    expect(ownRecord(metadata)).toBe(record);
  });
});
