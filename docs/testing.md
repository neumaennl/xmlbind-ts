---
type: Testing Strategy
title: Testing
description: How xmlbind-ts is tested - running the tests, where the tests are, the two Vitest projects for legacy and Stage 3 decorators, the test utilities and resources, the corpus of real documents, the kinds of tests, coverage, CI, and what the tests do not cover.
tags: [testing, vitest, decorators, coverage, ci, layout]
status: draft
generated: { by: human:neumaennl, at: 2026-12-02T09:21:43Z }
sources:
  - id: manifest
    resource: ../package.json
    title: Package manifest (test scripts)
  - id: vitest-config
    resource: ../vitest.config.ts
    title: Vitest configuration
  - id: test-utils
    resource: ../__tests__/test-utils/index.ts
    title: Test utilities
  - id: compiler-target
    resource: ../__tests__/test-utils/compiler-target.ts
    title: Compiler target of the tests
  - id: decorator-mode
    resource: ../__tests__/test-utils/decorator-mode.ts
    title: Decorator mode of a test run
  - id: scripts-helpers
    resource: ../scripts/__tests__/testHelpers.ts
    title: Helpers for the tests of the scripts
  - id: eslint
    resource: ../eslint.config.mjs
    title: ESLint configuration
  - id: ci
    resource: ../.github/workflows/ci.yml
    title: CI workflow
  - id: corpus
    resource: ../__tests__/corpus/README.md
    title: Corpus of real documents
---

# Purpose

This document describes how xmlbind-ts and its scripts are tested, and what the tests do not cover. Version 3 is reimplemented in parts ([ADR 001](architecture/001-reimplementation.md)); each part writes the tests of the behavior it implements and adds them here. The rules for writing tests are in the [development guidelines](development-guidelines.md#tests).

# Running the tests

| Command                                       | What it does                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm test`                                    | builds the library and type-checks the scripts and the tests (`pretest`), then runs all tests once |
| `npm test -- --coverage`                      | the same, with a coverage report; fails if the coverage is below the thresholds                    |
| `npx vitest run scripts/node-version.test.ts` | runs one test file, without `pretest`                                                              |
| `npx vitest`                                  | runs the tests in watch mode                                                                       |

The scripts are defined in `package.json`.[^manifest] The tests import the library from `src/`, not from `dist/`.

# Where the tests are

A unit test sits next to its module. It has the name of the module, with `.test.ts` instead of `.ts`:

| Module                    | Unit test                      |
| ------------------------- | ------------------------------ |
| `scripts/lib/versions.ts` | `scripts/lib/versions.test.ts` |
| `src/<module>.ts`         | `src/<module>.test.ts`         |

This makes a module without a unit test easy to see. When a module is moved or renamed, its test is right next to it, so it is easy to move or rename as well.

The `__tests__/` folders hold only what is not the unit test of one module:

- test helpers and test resources (see [Utilities and resources](#utilities-and-resources));
- integration tests (see [Kinds of tests](#kinds-of-tests));
- `upstream-behavior.test.ts`, the tests of the workarounds for dependencies (see [Documentation](development-guidelines.md#documentation) in the development guidelines).

`__tests__/` at the root is for the library, `scripts/__tests__/` for the scripts.

The tools treat a test file the same, wherever it is:

- Vitest runs every `*.test.ts` file (see [Two Vitest projects](#two-vitest-projects)).
- The build leaves out the test files in `src/`, and `tsconfig.test.json` includes them (see [TypeScript configurations](build-and-release.md#typescript-configurations)).
- ESLint applies the rules of the tests to every `*.test.ts` file and to all files in `__tests__/` folders (see [ESLint](build-and-release.md#eslint)).
- Coverage and the check of anonymous types leave out test files and `__tests__/` folders (see [Coverage](#coverage) and [Anonymous types](build-and-release.md#anonymous-types)).

# Two Vitest projects

The configuration defines two projects, which run the same test files:[^vitest-config]

| Project             | Decorators                                                        |
| ------------------- | ----------------------------------------------------------------- |
| `legacy-decorators` | legacy, with `experimentalDecorators` and `emitDecoratorMetadata` |
| `stage3-decorators` | Stage 3                                                           |

Every behavior that depends on decorators is therefore tested in both modes, because both kinds stay supported ([ADR 001](architecture/001-reimplementation.md#principles)). The `stage3-decorators` project leaves out the tests of the scripts, which use no decorators.

Both projects compile TypeScript with their own plugin, which calls `ts.transpileModule` for each file with the target of `tsconfig.target.json` (see [Build and release](build-and-release.md#typescript-configurations)) and the decorator options of the project.[^compiler-target] Vite's own compiler, Oxc, is switched off (`oxc: false`), because it does not lower Stage 3 decorators. The plugin only removes types; it does not type-check (see [Type checks](#type-checks)).

Further settings:

- `include` is `**/*.test.ts`. It covers the unit tests next to their modules and the tests in `__tests__/` folders.
- `exclude` adds the local drafts in `.drafts/` to Vitest's defaults, because Vitest does not read `.git/info/exclude`, where Git excludes them.
- `globals: true` makes `describe`, `test`, `expect` and `vi` available without imports, and `restoreMocks: true` restores mocks after each test.
- Besides the console output, the results are written to `test-results/vitest-junit.xml` and `test-results/vitest-results.json`.

`__tests__/test-utils/decorator-mode.ts` exports the mode of the current project (`decoratorMode`), so that a test can check what differs between the modes. For example, TypeScript creates the metadata object of a class itself only for Stage 3 decorators; for legacy decorators, xmlbind-ts creates it. `detectDecoratorMode()` checks how a file was actually compiled; its test verifies that each project compiles in its mode.[^decorator-mode]

# Type checks

`npm run typecheck`, which `npm test` runs first, type-checks `src/` and `__tests__/` twice: with legacy decorators (`tsconfig.test.json`) and with Stage 3 decorators (`tsconfig.test-stage3.json`).[^manifest] The types of the decorators make the compiler check how a decorator is used, for example that `@XmlAttribute()` is on a string field ([ADR 003](architecture/003-decorators-and-metadata.md)). A test of such a check declares the wrong use with a `// @ts-expect-error` comment that gives the reason. The comment fails the type check if the compiler does not report the error, in either mode. Some errors are reported in one mode only; such a case is tested at runtime instead.

# Utilities and resources

`__tests__/test-utils/index.ts` exports the helpers for the tests of the library. Some of them are not used yet; until they are, fallow is told not to report them (see [Unused code](build-and-release.md#unused-code)).[^test-utils]

| Helper                                           | Purpose                                                                                                                                                                                              |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `withTmpDir(callback)`                           | runs the callback with a new temporary folder and deletes it afterwards; returns a promise, which the test must await; ESLint reports a call without `await` (see [Lint](build-and-release.md#lint)) |
| `compilerTarget()`                               | returns `target` and `lib` of `tsconfig.target.json`, for the projects that tests compile with `tsc`                                                                                                 |
| `expectStringsOnSameLine(line, strings)`         | checks that strings occur on one line in this order                                                                                                                                                  |
| `expectStringsOnConsecutiveLines(text, strings)` | checks that strings occur on successive lines in this order                                                                                                                                          |
| `decoratorMode`, `detectDecoratorMode()`         | see [Two Vitest projects](#two-vitest-projects)                                                                                                                                                      |

The names of assertion helpers start with `expect`. The ESLint rule `vitest/expect-expect` counts calls of such functions as assertions, so tests that use only them are not reported as tests without an assertion.[^eslint]

`scripts/__tests__/testHelpers.ts` has the helpers for the tests of the scripts:[^scripts-helpers]

- it stubs `fetch`;
- it makes standard input look like a terminal or not;
- it provides fixtures of the Node.js release schedule, the Node.js releases and the versions of `@types/node`.

Larger XSD and XML snippets are kept in `__tests__/test-resources/`:

| File                         | Content                                                 |
| ---------------------------- | ------------------------------------------------------- |
| `compositor-occurrences.xsd` | compositors and groups with `minOccurs` and `maxOccurs` |
| `example.xsd`                | a small example schema                                  |

## Corpus of real documents

`__tests__/corpus/` holds real-world documents for the round trip: an unchanged document must come back with exactly its source text. Documents written by others combine features in ways that tests of single features do not.[^corpus]

- **Sources.** The schemas for schemas of XSD 1.0 and 1.1 and other schemas and documents of the W3C, a selection from the W3C XML Schema test suite, and the UBL invoice schemas with example invoices.
- **Byte for byte.** The files stay exactly as published, with their encoding, byte order mark and line endings. Git does not convert their line endings, and Prettier and fallow skip them.
- **Paths as published.** Each source keeps its folder structure, so that the schemas find what they include and import.
- **README.** `__tests__/corpus/README.md` lists each document with its origin, the schema its classes come from and what it exercises, and the licences of the sources. A new document is added there.

The test of the round trip is not written yet (see [What the tests do not cover](#what-the-tests-do-not-cover)).

# Kinds of tests

- **Unit tests** test one module or class. They import that module and call what it exports. A module exports nothing only for its tests (see [Code quality](development-guidelines.md#code-quality)). What the module imports may be mocked, so that the test depends only on the unit, or used as it is.
- **Integration tests** test several modules together. Each module is tested by its unit tests first; an integration test only checks what the modules do together, such as the round trip of a whole document, and does not repeat the cases of the unit tests. A test that reaches a module only through another module is an integration test of both, even if it is meant to test the inner one; to test that module as a unit, call it directly.
- **Script tests** are the unit tests of the scripts. They check the Node.js version scripts with stubbed network access, and the check of anonymous types on files in a temporary folder.

The parts of version 3 add the kinds of tests they need. The tests of 2.x at the tag `2.4.0` are a list of cases to look at, not code to port ([ADR 001](architecture/001-reimplementation.md#how-the-branch-starts)).

# Coverage

Coverage is measured with V8 (`@vitest/coverage-v8`) for the TypeScript files in `src/` and `scripts/`, except type declarations, test files and `__tests__` folders. Both Vitest projects contribute to the same report. The reports are a text table in the output, `coverage-summary.json` and `coverage-final.json` for CI (see [CI](#ci)), and an HTML report (`coverage/index.html`), all in `coverage/`.[^vitest-config]

The threshold is 85% for lines, statements, functions and branches (`coverage.thresholds` in `vitest.config.ts`). A run with coverage below one of them fails, also in CI.

# CI

CI runs the tests with coverage on every push to `main` or `reimplementation` and every pull request into `main`, after linting and building.[^ci] [Build and release](build-and-release.md#ci) describes the workflow.

- **Report.** The job summary has a section "Vitest" with the test report that `dorny/test-reporter` creates from the JUnit file, with the tests per file and the message of each failing test. `dorny/test-reporter` writes it into the job summary of the run (`use-actions-summary`, its default since version 2), not as a check of its own. The coverage report follows it.
- **Coverage.** `davelosert/vitest-coverage-report-action` shows the totals against the thresholds, which it reads from `vitest.config.ts` (`vite-config-path`), and the coverage of the files changed in a pull request, with their uncovered lines. On pull requests from this repository it also keeps one comment with this report up to date; pull requests from forks get none, because their workflow runs have no write access. For the files of a pull request, Vitest writes the coverage reporter `json` (`coverage/coverage-final.json`) besides `json-summary`.[^vitest-config]
- **Annotations.** In GitHub Actions, Vitest also adds its `github-actions` reporter, which marks the line of each failing test in the run and in the changed files of a pull request. Its own job summary is off, because the report steps write one.[^vitest-config]

# What the tests do not cover

- **Round trips of real documents.** The [corpus](#corpus-of-real-documents) exists, but no test unmarshals and marshals its documents yet. The test needs `unmarshal()`, `marshal()` and classes generated for the documents (see [Round trips are not tested with real documents](known-issues.md#round-trips-are-not-tested-with-real-documents)).

[^manifest]: Package manifest (test scripts)

[^vitest-config]: Vitest configuration

[^test-utils]: Test utilities

[^compiler-target]: Compiler target of the tests

[^decorator-mode]: Decorator mode of a test run

[^scripts-helpers]: Helpers for the tests of the scripts

[^ci]: CI workflow

[^eslint]: ESLint configuration

[^corpus]: Corpus of real documents
