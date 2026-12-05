import { parseXmlDocument } from "slimdom";

import { collapse, collapsedAttribute } from "./values.js";

describe("collapse()", () => {
  test("should remove white space at both ends and replace each run of it with one space", () => {
    expect(collapse(" \t\r\n a \t\r\n b  c \n")).toBe("a b c");
    expect(collapse("a")).toBe("a");
    expect(collapse(" \t ")).toBe("");
  });
});

describe("collapsedAttribute()", () => {
  test("should give the collapsed value of an attribute, or null if there is none", () => {
    const element = parseXmlDocument('<e a="  x   y "/>').documentElement!;
    expect(collapsedAttribute(element, "a")).toBe("x y");
    expect(collapsedAttribute(element, "b")).toBeNull();
  });
});
