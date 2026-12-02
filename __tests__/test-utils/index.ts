// fallow-ignore-file unused-export unused-type -- the tests of later parts of version 3 use these helpers; remove this comment when they do

/**
 * Test utilities and helpers for xmlbind-ts tests.
 */

export { withTmpDir } from "./temp-dir.js";
export { compilerTarget } from "./compiler-target.js";
export type { CompilerTarget } from "./compiler-target.js";
export { expectStringsOnConsecutiveLines, expectStringsOnSameLine } from "./assertions.js";
export { decoratorMode, detectDecoratorMode } from "./decorator-mode.js";
export type { DecoratorMode } from "./decorator-mode.js";
export { recordOf } from "./records.js";
