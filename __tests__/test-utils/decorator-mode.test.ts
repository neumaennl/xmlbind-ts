import { decoratorMode, detectDecoratorMode } from "./decorator-mode.js";

describe("detectDecoratorMode()", () => {
  test("should find the decorator mode of the Vitest project that runs the test", () => {
    expect(detectDecoratorMode()).toBe(decoratorMode);
  });
});
