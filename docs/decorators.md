---
type: Reference
title: Decorators
description: The decorators that map classes and fields to XML - what each one means, names and namespaces, field types and what the compiler checks, inheritance and restrictions, classes that refer to each other, reading the mapping, and the two kinds of TypeScript decorators.
tags: [decorators, metadata, mapping, restrictions, legacy-decorators, stage3-decorators, public-api]
status: draft
generated: { by: human:neumaennl, at: 2026-12-02T07:21:01Z }
sources:
  - id: adr-003
    resource: architecture/003-decorators-and-metadata.md
    title: "ADR 003: Decorators and metadata"
  - id: entry
    resource: ../src/index.ts
    title: Package entry point
---

# Purpose

The decorators describe how a class maps to XML. They only record this mapping; the binder reads it to read and write documents. This document describes what each decorator means and which rules apply. [ADR 003](architecture/003-decorators-and-metadata.md) gives the reasons for the design.[^adr-003]

# Overview

| Decorator                        | Goes on | Means                                                             |
| -------------------------------- | ------- | ----------------------------------------------------------------- |
| `@XmlRoot(name, options?)`       | a class | the class can be a root element of this name; several are allowed |
| `@XmlType(options?)`             | a class | the default namespaces of the fields that the class declares      |
| `@XmlRestriction(options)`       | a class | the class is an XSD restriction of its base class                 |
| `@XmlElement(name?, options?)`   | a field | child elements of one name                                        |
| `@XmlAttribute(name?, options?)` | a field | an attribute                                                      |
| `@XmlText()`                     | a field | the text of an element without child elements                     |
| `@XmlAnyElement()`               | a field | the child elements that no other field maps                       |
| `@XmlAnyAttribute()`             | a field | the attributes that no other field maps                           |

The decorators are always written with parentheses, `@XmlText()`.[^entry]

```typescript
@XmlRoot("order", { namespace: "urn:example:orders" })
@XmlType({ elementNamespace: "urn:example:orders" })
class Order {
  @XmlAttribute("id")
  id?: string;

  @XmlElement("item", { type: () => Item, array: true })
  items: Item[] = [];

  @XmlElement("note", { nillable: true })
  note?: string | null;
}
```

# Names and namespaces

- A field without a name in its decorator uses the name of the field. A root element always needs a name.
- A name is a local name, a valid XML name without a prefix. The namespace is given separately. Invalid names are rejected when the class is defined.
- `@XmlType` sets a default namespace for the element fields and one for the attribute fields of the class, like `elementFormDefault` and `attributeFormDefault` in XSD.
- A field can set its own namespace; `""` means no namespace. Without a namespace and without a default, a field has none.
- The defaults apply only to the fields that the class declares itself. Inherited fields keep the namespaces of their own class.

# Field types

Each field states the type of its value in its decorator; the declared type of the field is not read.

- An element field holds the text of the element, or with `type: () => Item` an object of a class. The class is given as a function, so that it can be declared later.
- Attribute and text fields hold strings. Value types, such as numbers and dates, come with the value conversion.
- `array: true` means that the element can occur more than once. The field is then an array, which is never optional.
- `nillable: true` allows nil elements, which the field holds as `null`.

The compiler checks the declaration of each field against its decorator: the type of the value, `null` only where elements are nillable, and arrays that are not optional. A decorator on a static field, a method or a private field is an error as well. The check is strictest when the options are written in the decorator itself.

# Inheritance

A subclass inherits the mapped fields of its base class, and its own fields follow the inherited ones. This is how an XSD extension is mapped. A subclass cannot map an inherited field again. It does not inherit the root elements of its base class. A mapped class can be abstract.

# Restrictions

An XSD restriction is mapped as a subclass with `@XmlRestriction`. It keeps the fields of its base and can only make them more precise:

- remove fields (`removed`);
- narrow the class of element fields to a class that derives from it (`types`);
- make nillable element fields not nillable (`notNillable`).

The class declares these changes with `declare`, which narrows the type of an inherited field without changing it at runtime. The compiler checks that the declarations fit the options.

```typescript
@XmlRestriction({ removed: ["note"], types: { items: () => SpecialItem } })
class SpecialOrder extends Order {
  declare note?: never;
  declare items: SpecialItem[];
}
```

A restriction can map new fields only for elements or attributes that a wildcard of its base matches. Where TypeScript cannot express a narrowing, the field keeps the type of its base. [ADR 003](architecture/003-decorators-and-metadata.md#restrictions-as-subclasses) shows how each kind of XSD restriction is mapped.[^adr-003]

# Classes that refer to each other

Because classes are given as functions, two classes can refer to each other.

With legacy decorators and `emitDecoratorMetadata`, the compiler still emits a reference to the declared class of each decorated field. In an import cycle, loading such a module fails. A field whose class is in the same import cycle is therefore declared with a local type alias of the class, with a comment that says why. [Known issues](known-issues.md#classes-in-an-import-cycle-need-a-type-alias-with-emitdecoratormetadata) describes the workaround and when it can go.

# Reading the mapping

`getMapping(cls)` returns the mapping of a class: its root elements and its fields, with those of its base classes first. Each field has a kind, such as element or attribute, and later versions can add kinds. The mapping cannot be changed.[^entry]

`getMapping()` checks the mapping as a whole and throws an error if it does not fit together, for example two fields with the same name, a text field together with element fields, a class reference to a class without a mapping, or a restriction that does not fit its base.

# Legacy and Stage 3 decorators

The decorators work as legacy decorators (`experimentalDecorators`) and as Stage 3 decorators, and behave the same in both. Stage 3 decorators need TypeScript 5.2 or later. TypeScript's `private` keyword is the one difference: with legacy decorators, a decorated `private` field does not compile; with Stage 3 decorators, it does.

Both kinds keep the mapping in the decorator metadata object of the class, `Class[Symbol.metadata]`. JavaScript engines do not provide `Symbol.metadata` yet, so loading the library defines it.

[^adr-003]: ADR 003: Decorators and metadata

[^entry]: Package entry point
