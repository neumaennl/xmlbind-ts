---
okf_version: "0.2"
---

# Overview

- [Architecture](architecture.md) - What xmlbind-ts is responsible for and what belongs to the application, and the structure of the code of version 3 so far.

# Architecture decisions

- [ADR 001: Reimplementation of xmlbind-ts as version 3](architecture/001-reimplementation.md) - The decision to replace 2.x by a reimplementation as version 3.0.0 instead of fixing its known issues one by one, with the principles that version 3 follows, its parts and their order, how the branch starts, and the rejected alternatives.
- [ADR 002: slimdom as the XML library](architecture/002-xml-library.md) - The decision to parse and write XML with slimdom, to support XML 1.0 only, and to get the source ranges of the nodes through a pull request to slimdom, with the measurements of the candidates and the rejected alternatives.
- [ADR 003: Decorators and metadata](architecture/003-decorators-and-metadata.md) - The decision how the decorators of version 3 record the mapping of classes to XML - explicit types instead of design:type, classes that refer to each other, class and field decorators with their options, namespaces, one registration helper for legacy and Stage 3 decorators, the metadata in Symbol.metadata, restrictions as subclasses and the supported compiler setups, with the rejected alternatives.

# Library

- [Decorators](decorators.md) - The decorators that map classes and fields to XML - what each one means, names and namespaces, field types and what the compiler checks, inheritance and restrictions, classes that refer to each other, reading the mapping, and the two kinds of TypeScript decorators.

# Working on the library

- [Development guidelines](development-guidelines.md) - Rules for everyone who changes the library or the generator - code size, code quality, formatting and ESLint, TypeScript, the Node version, TSDoc, tests, documentation and the knowledge bundle, what to check before committing, and commits.
- [Testing](testing.md) - How xmlbind-ts is tested - running the tests, where the tests are, the two Vitest projects for legacy and Stage 3 decorators, the test utilities and resources, the corpus of real documents, the kinds of tests, coverage, CI, and what the tests do not cover.
- [Build and release](build-and-release.md) - How the package is built, linted, packaged and published - the npm scripts, the TypeScript configurations, the module format and the package contents, GitHub Packages, the Node.js version and its scripts, the structure of the scripts, CI, code scanning with CodeQL, the locked GitHub Actions, Dependabot, and the changelog.

# Maintenance

- [Known issues](known-issues.md) - Problems found in the library, the generator and the project setup that are not fixed yet, with links to GitHub issues where they exist.

# Agent instructions

The folder `agent-instructions/` holds instructions for AI coding agents that [`AGENTS.md`](../AGENTS.md) refers to. They are plain files without front matter: they tell agents how to work, rather than describing the code, and are not part of the knowledge bundle.
