---
type: Architecture Decision Record
title: "ADR 003: Decorators and metadata"
description: The decision how the decorators of version 3 record the mapping of classes to XML - explicit types instead of design:type, classes that refer to each other, class and field decorators with their options, namespaces, one registration helper for legacy and Stage 3 decorators, the metadata in Symbol.metadata, restrictions as subclasses and the supported compiler setups, with the rejected alternatives.
tags: [adr, architecture, decorators, metadata, legacy-decorators, stage3-decorators, namespaces, inheritance]
status: draft
generated: { by: human:neumaennl, at: 2026-12-01T19:40:10Z }
sources:
  - id: issue-302
    resource: https://github.com/neumaennl/xmlbind-ts/issues/302
    title: Redesign the decorators and the metadata for version 3 (#302)
  - id: adr-001
    resource: 001-reimplementation.md
    title: "ADR 001: Reimplementation of xmlbind-ts as version 3"
  - id: known-issues-240
    resource: https://github.com/neumaennl/xmlbind-ts/blob/2.4.0/docs/known-issues.md
    title: Known issues of version 2.4.0
  - id: decorators-240
    resource: https://github.com/neumaennl/xmlbind-ts/blob/2.4.0/docs/decorators.md
    title: Decorators of version 2.4.0
  - id: ts-27519
    resource: https://github.com/microsoft/TypeScript/issues/27519
    title: "Design:type metadata for cyclic dependencies throw at runtime (TypeScript#27519)"
  - id: ts-19563
    resource: https://github.com/microsoft/TypeScript/issues/19563
    title: __metadata should register function that returns type instead of literal type (TypeScript#19563)
  - id: proposal-metadata
    resource: https://github.com/tc39/proposal-decorator-metadata
    title: Decorator Metadata proposal (TC39)
  - id: xsd-structures
    resource: https://www.w3.org/TR/xmlschema-1/
    title: "XML Schema Part 1: Structures (XSD 1.0)"
  - id: xsd11-structures
    resource: https://www.w3.org/TR/xmlschema11-1/
    title: "W3C XML Schema Definition Language (XSD) 1.1 Part 1: Structures"
---

# ADR 003: Decorators and metadata

**Status:** Proposed  
**Date:** 2026-11-30  
**Issue:** [#302](https://github.com/neumaennl/xmlbind-ts/issues/302)

## Context

Decorators record how the fields of a class map to XML. `unmarshal()` and `marshal()` read this mapping, and the generator writes classes with these decorators ([ADR 001](001-reimplementation.md#project)).[^adr-001]

ADR 001 sets the frame:[^adr-001]

- Legacy decorators (`experimentalDecorators`) and Stage 3 decorators both stay supported.
- Generated classes load under every supported compiler setup.
- A field binds exactly one qualified name. A class can set a default namespace for its fields.
- Arrays are never optional.
- An external validator that checks objects against their schema can be added later without changing the existing API.

The decorators of 2.4.0 had several [known issues](https://github.com/neumaennl/xmlbind-ts/blob/2.4.0/docs/known-issues.md):[^known-issues-240][^issue-302]

- `allMeta()` always returns an empty array.
- `@XmlEnum` has no effect, and enum objects as `type` are ignored.
- The metadata types are not exported.
- Each decorator repeats the same code for both kinds of decorators.
- Generated classes with circular references fail to load with `emitDecoratorMetadata`.
- `any` is used widely.

The two kinds of decorators differ in what they get:

- A legacy field decorator gets the prototype of the class and the name of the field. With `emitDecoratorMetadata`, the compiler also emits the declared type of the field as `design:type`.
- A Stage 3 field decorator gets a context object. It cannot reach the class, but it gets `context.metadata`, an object that becomes `Class[Symbol.metadata]`.[^proposal-metadata] It never gets a declared type.

## Decision

### Types are explicit

- The runtime does not read `design:type`. It does not use `reflect-metadata`.
- Every field states its type in the decorator, with the option `type`:
  - A function is always a lazy reference to a class: `type: () => Item`. The registry calls it at first use, when the class exists.
  - A value type is never a function. It is an object that describes an XSD type and its conversion. Which value types exist is decided by the part of version 3 that converts values ([#304](https://github.com/neumaennl/xmlbind-ts/issues/304)).
  - Without `type`, a field holds a string.
- The decorators are typed so that the compiler checks that `type` matches the declared type of the field, with both kinds of decorators.

### Classes that refer to each other

When an application sets `emitDecoratorMetadata`, the compiler emits `design:type` for every decorated field, whether or not the runtime reads it. The emitted code refers to the class of the field when the class is defined. If that class is in the same import cycle, it may not exist yet, and loading the module throws a `ReferenceError`. TypeScript treats this as a design limitation ([TypeScript#27519](https://github.com/microsoft/TypeScript/issues/27519)).[^ts-27519] Emitting a function instead of the class would solve it, but is an open suggestion ([TypeScript#19563](https://github.com/microsoft/TypeScript/issues/19563)).[^ts-19563]

- Fields are declared plainly, such as `item?: Item` or `item!: Item`, wherever possible.
- A field whose class is in the same import cycle as its own class is declared with a local type alias instead. For a type alias, the compiler emits `Object`. The alias has a comment that explains why:

  ```typescript
  import { Group } from "./Group.js";

  // Group and this class import each other. With emitDecoratorMetadata, the compiler
  // emits a reference to the type of each decorated field. It runs before Group exists
  // and throws a ReferenceError. For a type alias, it emits Object instead.
  // Upstream: microsoft/TypeScript#19563
  type GroupRef = Group;

  export class Particle {
    @XmlElement("group", { type: () => Group })
    group!: GroupRef;
  }
  ```

- The generator finds the import cycles of the classes it writes and uses the alias only there. Optional and mandatory fields keep their meaning.

### Class decorators

- **`@XmlType(options?)`** goes on any mapped class. Its options mirror `elementFormDefault` and `attributeFormDefault` of XSD:[^xsd-structures]
  - `elementNamespace` is the default namespace of the element fields declared in this class.
  - `attributeNamespace` is the default namespace of the attribute fields declared in this class.
  - The defaults do not apply to inherited fields. A subclass in another namespace keeps the namespaces of its base's fields.
- **`@XmlRoot(name, options?)`** marks a class as a root element. The option `namespace` gives its namespace.
  - The name is required.
  - `@XmlRoot` can be used several times on one class, for several global elements of the same XSD type. `unmarshal()` accepts each of them and tells which one it read. `marshal()` keeps the name of the source; for a new document of such a class, the caller gives the name. The binder ([#303](https://github.com/neumaennl/xmlbind-ts/issues/303)) decides the form.
- A class without `@XmlType` can be mapped if it has mapped fields. Its fields then have no namespace unless they set one.
- Preferred prefixes are not part of the mapping. They belong to the options of `marshal()`.

### Field decorators

| Decorator              | Maps                                                       | Options                                  |
| ---------------------- | ---------------------------------------------------------- | ---------------------------------------- |
| `@XmlElement(name?)`   | the field to child elements                                | `namespace`, `type`, `array`, `nillable` |
| `@XmlAttribute(name?)` | the field to an attribute                                  | `namespace`, `type`                      |
| `@XmlText()`           | the field to the text of an element without child elements | `type`                                   |
| `@XmlAnyElement()`     | the field to the child elements that no field maps         | none                                     |
| `@XmlAnyAttribute()`   | the field to the attributes that no field maps             | none                                     |

- Without a name, the XML name is the name of the field.
- A name must be a valid XML name without a prefix (an `NCName`). No element or attribute can be in the namespace of namespace declarations, `http://www.w3.org/2000/xmlns/`, and an attribute `xmlns` without a namespace cannot be mapped. The decorators check this when the class is defined, so that a wrong name, such as a field name with `$`, fails there.
- `namespace` overrides the default of the class. `namespace: ""` means no namespace, as in the DOM and in `xmlns=""`.
- `array: true` marks a field for an element that can occur more than once. The field is an array and never optional; the compiler checks both.
- `nillable` is recorded here. The value conversion defines its behavior.
- Mixed content and ordered content get decorators of their own, decided together with polymorphism ([#305](https://github.com/neumaennl/xmlbind-ts/issues/305)). `@XmlText()` is not used for mixed content.
- A mapped class may be abstract, as an abstract XSD type is. Its constructor takes no arguments; the compiler checks this for the class decorators.
- The decorators go only on public instance fields. Static fields, methods, getters and setters, `accessor` fields and `#private` fields are rejected, at compile time where the types allow it and otherwise with an `Error`.

### One registration helper

- One function detects the kind of decorator and records the field. All decorators use it.
- Stage 3 decorators record into `context.metadata`. TypeScript 5.2 is the first version that provides it, so version 3 requires TypeScript 5.2 or later.

### The metadata

- Both kinds of decorators keep the mapping in the same place: the decorator metadata object of the class, `Class[Symbol.metadata]`.[^proposal-metadata]
  - Stage 3 decorators get this object as `context.metadata`.
  - Legacy decorators reach the class through the prototype. The registration helper creates the metadata object there, the same way Stage 3 does: an own object whose prototype is the metadata object of the base class.
  - A class without decorators of its own shares the metadata object of its base. Reads therefore use own properties only.
  - The mapping is kept under a symbol private to xmlbind-ts, so other libraries that use the same object do not see or change it.
- JavaScript engines do not provide `Symbol.metadata` yet. When the library is loaded, it defines `Symbol.metadata` as `Symbol.for("Symbol.metadata")` if it is missing.
- The registry has no list of all mapped classes.
- The registry resolves the mapping of a class when it is used: it calls the lazy class references, adds the inherited fields and checks the result. It does not cache the result unless a measurement shows the need. A cache would be kept per class, because classes can share a metadata object.
- A class inherits the mapped fields of its base classes, base first, each in declaration order.
- Resolving throws an `Error` that names the class and the field if:
  - two fields bind the same qualified name;
  - a subclass maps an inherited field again;
  - a class has more than one `@XmlText()` field, or more than one wildcard field of a kind;
  - a class has `@XmlText()` and `@XmlElement` or `@XmlAnyElement()` fields;
  - a lazy class reference returns a class without a mapping;
  - a restriction does not fit its base (see below);
  - an attribute is the namespace declaration `xmlns`.
- `getMapping(cls)` returns the resolved mapping of a class as a frozen object. It and its types are exported. Each field mapping has a `kind`, such as `"element"` or `"attribute"`, so that new kinds can be added without breaking code that reads it.

### Restrictions are subclasses

A complex type derived by extension becomes a subclass of its base. A complex type derived by restriction becomes a subclass as well.

- A restriction keeps the fields of its base and can only make them more precise. It never gets a field structure of its own.
- It narrows the types of inherited fields with `declare`, which emits no code, so the initializers of the base stay:
  - `declare note?: never;` for content the restriction removes, or `declare notes: never[];` for an array field;
  - `declare name: string;` for content that becomes required;
  - `declare comment?: string;` without `null` for an element that is not nillable anymore;
  - `declare item: SpecialItem;` or `declare items: SpecialItem[];` for a narrower class or value type.
- Changes to the mapping of inherited fields go into a class decorator, `@XmlRestriction(options)`, because Stage 3 decorators are not allowed on `declare` fields. Its options name the removed fields, the new classes and the fields that are not nillable anymore, for example `@XmlRestriction({ removed: ["note"], types: { item: () => SpecialItem }, notNillable: ["comment"] })`. They are typed against the class, so the compiler checks that the declarations fit them.
- Content that the base matches only with a wildcard can be mapped by a new field of the restriction. Other new fields are errors, as in XSD.
- A narrower class must derive from the inherited one. TypeScript compares classes by their members, so the registry checks this when it resolves the mapping.
- A restriction needs a base class with a mapping.
- Where TypeScript cannot express a narrowing, the field keeps the type and the conversion of its base.

### Supported compiler setups

The decorators and the generated classes are tested with:

- `tsc` and `ts.transpileModule`: legacy decorators with and without `emitDecoratorMetadata`, and Stage 3 decorators;
- Oxc, which Vite and Vitest use: legacy decorators with and without `emitDecoratorMetadata`. Stage 3 decorators follow when Oxc lowers them.

Other compilers, such as SWC, Babel and esbuild, are not tested. Problems found with them are recorded as known issues.

## Reasons

### Explicit types

- **Both kinds behave the same.** Stage 3 decorators never get `design:type`, so they need `type` in any case. If the runtime also read `design:type`, a class could work with legacy decorators and fail with Stage 3.
- **`design:type` cannot choose the conversion.** A `number` field can hold an `xs:int`, an `xs:double` or an `xs:decimal`; `design:type` only says `Number`. For arrays it says `Array` and for unions `Object`, without the element type.
- **No polyfill.** Without `reflect-metadata`, the runtime has no dependency for metadata and runs in browsers as it is.
- **A function is a class, an object is a value type.** 2.x told a lazy reference from a class by calling it and catching the error.[^decorators-240] With value types as objects, the kind of `type` is clear without calling it.
- **The check moves to compile time.** With legacy decorators, 2.x threw a `TypeError` when `type` contradicted the declaration; with Stage 3 it could not check at all.[^decorators-240] Typed decorators check both kinds when the class is compiled.

### Classes that refer to each other

- The problem comes from the compiler, not from the runtime. Not reading `design:type` does not stop the compiler from emitting it.
- Of the declarations that avoid the reference, the type alias changes the least: the field keeps its meaning, and the alias is written once per module. `import("./Group.js").Group` on each field works as well, but is harder to read.
- The lazy `type: () => Group` cannot help, because the failing reference is in the emitted `design:type`, not in the decorator's options.

### Class decorators and namespaces

- XSD has separate defaults for local elements and local attributes, and most schemas qualify elements but not attributes. Two class defaults map this directly. One default for both would force every attribute of such a schema to set `namespace: ""`.
- Global declarations, such as `xml:lang`, are in their own namespace. The `namespace` of the field covers them.
- A subclass can be generated from a schema with another target namespace than its base. Its defaults therefore apply only to its own fields.
- Several global elements can have the same type. With one `@XmlRoot` per class, the generator would need a class per element. Substitution groups ([#305](https://github.com/neumaennl/xmlbind-ts/issues/305)) also work with global elements.
- Minifiers in browser bundles rename classes. A root name taken from the class name would change.

### One registration helper and one place for the metadata

- The decorators of 2.x repeated the same three branches each.[^known-issues-240] One helper removes this, and with it the fallback branch that only direct calls in tests reached.
- `Symbol.metadata` is the place the decorators standard provides for metadata.[^proposal-metadata] Using it for legacy decorators as well gives one storage and one way to read it. Classes compiled with different kinds of decorators, such as generated classes in a library and subclasses in an application, still share their metadata.
- TypeScript 5.0 and 5.1 provide no `context.metadata`. Supporting them would need a path that records fields only when the first object is created, so `getMapping()` would be empty until then. Covering it with tests would need an old TypeScript in the tests. TypeScript fixes only its newest version, and these two are from 2023.
- `Symbol.for("Symbol.metadata")` is the symbol that other polyfills use, so libraries agree on it.

### The registry

- Without a list of all classes, nothing keeps a class in memory that the application no longer uses. 2.x promised such a list with `allMeta()`, but could never fill it.
- Checking the mapping when it is resolved finds the errors that only the complete class shows, such as two fields with the same name, including inherited ones. Lazy class references can only be called then.
- An external validator needs to read the mapping. `getMapping()` and its exported types provide it. The `kind` lets the binder and later parts add kinds of fields without breaking such a validator.

### Restrictions as subclasses

- **XSD guarantees that it fits.** Every element that is valid for a restriction is also valid for its base.[^xsd-structures][^xsd11-structures] So the fields of the base can always hold the content of a restriction, and a narrowing that TypeScript cannot express can fall back to the base's type without being wrong.
- **What a restriction can do maps to a narrowing.** XSD 1.0 "Particle Valid (Restriction)" and "Derivation Valid (Restriction, Complex)", and the rules of XSD 1.1, allow a restriction to:[^xsd-structures][^xsd11-structures]

  | XSD restriction                                                             | In TypeScript                                        | In `@XmlRestriction`        |
  | --------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------- |
  | remove an optional element or attribute                                     | `declare opt?: never`, or `never[]` for an array     | optional: the removed field |
  | make an element or attribute required                                       | `declare req: string`                                | none                        |
  | narrow the occurrences of a repeated element                                | none; the field stays an array                       | none                        |
  | make an element not nillable                                                | `declare nil?: A` instead of `A \| null`             | the field in `notNillable`  |
  | add a fixed value or enumeration to a string                                | `declare code?: "x" \| "y"`                          | none                        |
  | narrow the type of an element to a restriction of it                        | `declare elem: SpecialA`                             | the new class               |
  | narrow a simple type                                                        | a narrower type where assignable                     | the new value type          |
  | keep only some branches of a choice, or replace a group by one of its parts | `never` for removed fields; narrower items of a list | optional                    |
  | make mixed content element-only or text-only                                | narrower items of the mixed field                    | optional                    |
  | declare an element or attribute that the base matches with a wildcard       | a new decorated field                                | none                        |
  | narrow or remove a wildcard or open content                                 | none, or `never`                                     | none                        |
  | change a default value                                                      | none                                                 | the new default             |

  Assertions, identity constraints, `final` and `block` do not change the fields. `xs:redefine` and `xs:override` replace a type instead of deriving from it, so they do not create subclasses.

- **Where TypeScript cannot narrow, the base's type stays.** This is the case:
  - for a simple type whose representation is not assignable to the base's, such as `xs:anySimpleType` as a `string` restricted to `xs:int` as a `number`;
  - for a wildcard item of an ordered field that the restriction binds to a class;
  - for TypeScript `enum` objects, because one `enum` is not assignable to another. String literal unions are.

  The value conversion can make the first case rare by giving the types along one line of the XSD type hierarchy the same representation where possible, and by using string literal unions for enumerations.

- **A common type.** The base class is the type of the base and of all its restrictions, which code can test with `instanceof`. With separate classes, code that handles a type and its restrictions has to spell out their union.
- **Polymorphism.** `xsi:type` and substitution groups ([#305](https://github.com/neumaennl/xmlbind-ts/issues/305)) can find derived types, restrictions included, through the class hierarchy.
- **No copied fields.** With separate classes, the generator copied the attributes of the base into each restriction. Two known issues of 2.4.0 came from this copying.[^known-issues-240]

### Supported compiler setups

- `tsc` is the reference. `ts.transpileModule` compiles file by file, as the tests do, and emits `design:type` differently.
- Oxc compiles TypeScript in Vite and Vitest, so every application built with them uses it. It handles legacy decorators but does not lower Stage 3 decorators yet. For a class in an import cycle, it emits a reference that also throws; for the type alias, it emits `Object`.
- Every further compiler multiplies the setups to test. Problems found with others are recorded instead.

## Consequences

- Fields without `type` hold strings. A class from 2.x that relied on `design:type` needs `type` on such fields.
- `String`, `Number`, `Boolean` and `Date` are no longer valid values of `type`.
- `@XmlEnum`, `allowStringFallback`, `allMeta()` and the class name as the default root name are dropped.
- Applications need TypeScript 5.2 or later.
- The tests are type-checked with both kinds of decorators, because some errors are now found only by the compiler.
- Loading the library defines `Symbol.metadata`. The package must not declare `"sideEffects": false`, or bundlers may drop this.
- The type alias for import cycles is a workaround for TypeScript. It has a known issue and a test in `__tests__/upstream-behavior.test.ts` that fails when TypeScript changes the emitted metadata.
- The binder must treat a field with the value `undefined` like a missing value. With `useDefineForClassFields`, the default for current targets, every declared field is an own property of each object, even without an initializer.
- A narrowed field type and `@XmlRestriction` must agree. An entry that does not match the declared type does not compile, but a missing entry is not found: `unmarshal()` would then create an object of the base's class for a field declared with a subclass. The generator writes both; the documentation of the decorators warns about it.
- TypeScript lets code assign a value of the base's type to a narrowed field through a reference of the base's type. `marshal()` reports such a value as a binding problem.
- A restriction cannot change the structure of its base. A choice that the restriction turns into a fixed sequence stays an ordered field.

## Rejected alternatives

- **Read `design:type` where it exists.** Classes would behave differently with legacy and Stage 3 decorators, and the runtime would need `reflect-metadata`. `design:type` cannot choose a conversion anyway.
- **Declare fields in a way that avoids the reference everywhere,** such as `item?: Item | undefined`, `import("./Item.js").Item` or a type alias for every class. `| undefined` changes the meaning of mandatory fields and forces checks on every use. The other forms are harder to read where no cycle exists.
- **Put mutually dependent classes into one module.** The class declared first still refers to one that does not exist yet.
- **`String`, `Number`, `Boolean` and `Date` as types.** A class reference and such a type are both functions, so the runtime could tell them apart only by calling them.
- **A `WeakMap` from class to mapping.** Stage 3 decorators cannot reach the class, so their data would be in `Class[Symbol.metadata]` first and be copied into the map: two places for the same data.
- **A cache in the metadata object.** A class without decorators of its own shares the metadata object of its base, so it would get the cached mapping of its base.
- **Supporting TypeScript 5.0 and 5.1** through `context.addInitializer()`. See the reasons above.
- **One default namespace for all fields of a class.** It does not match XSD, where elements and attributes have separate defaults.
- **Root name defaulting to the class name.** Minifiers rename classes.
- **`@XmlText()` for mixed content.** 2.x joined the text of mixed content into one string and lost its order and whitespace.[^known-issues-240] Mixed content gets a decorator of its own.
- **`@XmlEnum`.** It had no effect in 2.x.[^known-issues-240] Enumerations are value types.
- **`allowStringFallback`.** It made a field hold either a number or the original string. Unions of types such as `number | "unbounded"` are value types.
- **Restrictions as separate classes,** as in 2.x. They copy the fields of the base, give a type and its restrictions no common type, and leave `xsi:type` without a class hierarchy.

## Review

- **When TypeScript changes how it emits `design:type`,** for example by emitting functions ([TypeScript#19563](https://github.com/microsoft/TypeScript/issues/19563)): check whether the type alias is still needed. The upstream test fails then.
- **When Oxc lowers Stage 3 decorators:** add Stage 3 with Oxc to the supported setups.
- **When a JavaScript engine provides `Symbol.metadata`:** check that the library uses it and stops defining it.
- **When TypeScript deprecates `experimentalDecorators`,** or the decorators proposal changes how metadata works: review the registration helper.
- **When the value conversion and ordered content are decided** ([#304](https://github.com/neumaennl/xmlbind-ts/issues/304), [#305](https://github.com/neumaennl/xmlbind-ts/issues/305)): check the limits of restrictions as subclasses against the representations they choose.

[^issue-302]: Redesign the decorators and the metadata for version 3 (#302)

[^adr-001]: ADR 001: Reimplementation of xmlbind-ts as version 3

[^known-issues-240]: Known issues of version 2.4.0

[^decorators-240]: Decorators of version 2.4.0

[^ts-27519]: Design:type metadata for cyclic dependencies throw at runtime (TypeScript#27519)

[^ts-19563]: \_\_metadata should register function that returns type instead of literal type (TypeScript#19563)

[^proposal-metadata]: Decorator Metadata proposal (TC39)

[^xsd-structures]: XML Schema Part 1: Structures (XSD 1.0)

[^xsd11-structures]: W3C XML Schema Definition Language (XSD) 1.1 Part 1: Structures
