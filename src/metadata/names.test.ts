import { checkName, checkNamespace, isNCName } from "./names.js";

const xmlns = "http://www.w3.org/2000/xmlns/";

describe("checkName()", () => {
  test.each(["a", "_a", "a-b.c1", "\u{E9}l\u{E9}ment", "a\u{B7}b", "a\u{200D}b", "a\u{301}b", "\u{10000}x"])(
    "should accept the local name %s",
    (name): void => {
      expect(() => {
        checkName("@Test", 'the field "x"', name, undefined);
      }).not.toThrow();
    }
  );

  test.each(["", "xs:lang", "a b", "$ref", "1a", "-a", ".a", "a\u{D7}b"])(
    "should reject the local name %j",
    (name): void => {
      expect(() => {
        checkName("@Test", 'the field "x"', name, undefined);
      }).toThrow(
        `@Test on the field "x": "${name}" is no valid local name. A local name is an XML name without a prefix; the namespace is an option of its own.`
      );
    }
  );

  test("should check the namespace as well", () => {
    expect(() => {
      checkName("@Test", 'the field "x"', "a", xmlns);
    }).toThrow(`@Test on the field "x": no element or attribute can be in the namespace ${xmlns}.`);
  });
});

describe("checkNamespace()", () => {
  test("should accept other namespaces and no namespace", () => {
    expect(() => {
      checkNamespace("@Test", 'the class "X"', "urn:example");
      checkNamespace("@Test", 'the class "X"', "");
      checkNamespace("@Test", 'the class "X"', undefined);
    }).not.toThrow();
  });

  test("should reject the namespace of namespace declarations", () => {
    expect(() => {
      checkNamespace("@Test", 'the class "X"', xmlns);
    }).toThrow(`@Test on the class "X": no element or attribute can be in the namespace ${xmlns}.`);
  });
});

describe("isNCName()", () => {
  test("should accept a name without a colon and reject other texts", () => {
    expect(isNCName("a-b.c1")).toBe(true);
    expect(isNCName("xs:lang")).toBe(false);
    expect(isNCName("")).toBe(false);
  });
});
