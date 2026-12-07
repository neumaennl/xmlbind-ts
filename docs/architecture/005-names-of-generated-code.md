---
type: Architecture Decision Record
title: "ADR 005: Names of the generated code"
description: The decision how the generator names the generated code - one naming step between the component model and the classes, names in the case of TypeScript, anonymous types named after where they are, one folder per namespace, reserved names, fixed rules for collisions, and settings from command line options or a binding file that override every default, with the rejected alternatives.
tags: [adr, architecture, generator, naming, namespaces]
status: draft
generated: { by: human:neumaennl, at: 2026-12-05T21:43:19Z }
sources:
  - id: issue-306
    resource: https://github.com/neumaennl/xmlbind-ts/issues/306
    title: Read a schema into a component model (#306)
  - id: adr-003
    resource: 003-decorators-and-metadata.md
    title: "ADR 003: Decorators and metadata"
  - id: adr-004
    resource: 004-schema-component-model.md
    title: "ADR 004: Schema component model"
  - id: known-issues-240
    resource: https://github.com/neumaennl/xmlbind-ts/blob/2.4.0/docs/known-issues.md
    title: Known issues of version 2.4.0
  - id: code-generation-240
    resource: https://github.com/neumaennl/xmlbind-ts/blob/2.4.0/docs/code-generation.md
    title: Code generation of version 2.4.0
---

# ADR 005: Names of the generated code

**Status:** Accepted  
**Date:** 2026-12-03  
**Issue:** [#306](https://github.com/neumaennl/xmlbind-ts/issues/306)

## Context

The generator reads a schema into a model of its components ([ADR 004](004-schema-component-model.md)) and writes classes from it.[^adr-004] The generated code needs names that XSD does not give: names of classes, properties, files and folders.

The generator of 2.x chose names while it wrote each class:[^code-generation-240]

- Names kept the case of the schema. Characters not allowed in an identifier became `_`.
- Some references used the name before it was cleaned up, so names with hyphens gave code that did not compile.
- Properties were not checked for duplicates, and a type named `index`, `types` or `enums` overwrote a generated file.
- All classes went into one folder. Imported schemas were not read, so names of different namespaces never met.

These are known issues of 2.4.0.[^known-issues-240][^issue-306] With imports read, names of different namespaces do meet: UBL has 35 type names that occur in more than one namespace, such as `AmountType`.

The decorators keep the XML name of every element and attribute ([ADR 003](003-decorators-and-metadata.md)).[^adr-003] So the names of the generated code are free to follow TypeScript; nothing of the XML is lost.

## Decision

### One naming step

- The generator chooses every name in one step, between the model and the classes. The classes of [#307](https://github.com/neumaennl/xmlbind-ts/issues/307) only use the names.
- The names depend only on the model and the settings, not on the order of the documents or of their declarations. The same schema always gives the same names.
- Names are given to every component that can get a class: named types, anonymous types and global elements. Which of these components get a class is decided with the classes (#307). So a name does not change when that decision changes.
- The built-in types of XSD get no names; they become value types ([#304](https://github.com/neumaennl/xmlbind-ts/issues/304)).
- Enumeration members, and anonymous simple types that are not the type of an element or attribute, such as the item type of a list, get names only if the value conversion (#304) needs them. Their rules are then added to this ADR.

### The case of TypeScript

- Classes are in PascalCase, properties in camelCase.
- Names come from the local name. A name is split into words at `-`, `_`, `.` and at characters that are not allowed in an identifier. The capitals inside a word stay: `top-level-element` becomes `TopLevelElement`, the attribute `xml:lang` becomes the property `lang`.
- A property that starts with capitals lowers them, except the last one when a lowercase letter follows: `UBLVersionID` becomes `ublVersionID`, `URI` becomes `uri`, `IDType` becomes `idType`.
- A name that is empty or not a valid identifier after these rules is an error. A setting gives it a name. Reserved words count as valid here: they are handled as reserved names (below), and a property may be a reserved word, such as the attribute `class` of XHTML, because TypeScript allows it as a field name.

### Anonymous types

- A global element and its anonymous type share one name, the element's. A setting for one of them names both; two different settings for them are an error. If a type of the same namespace has this name too, the element's suffix `Element` applies (see Collisions).
- Any other anonymous type is named after where it is: the final name of the enclosing component, with its suffixes and settings, followed by the local name of its element or attribute, converted like a class name. The anonymous type of `street` in the type `address` becomes `AddressStreet`; if a setting names `address` `PostalAddress`, it becomes `PostalAddressStreet`.
- In a named model group or attribute group, the enclosing component is the group. Its declarations are one component, shared by every type that uses the group ([ADR 004](004-schema-component-model.md#the-components)). Groups get no names of their own, so the local name of the group, converted like a class name, takes the place of the final name.
- Anonymous types inside anonymous types repeat this: `AddressStreetNumber`.

### One folder per namespace

- The classes of each target namespace go into a folder of their own, like a package per namespace in JAXB. Components without a namespace go into the output folder itself. If all components that get names are in one namespace, they go into the output folder directly.
- **The folder name** is the last segment of the namespace URI that is not only a version, without a trailing version. The segments are separated by `/`, `:` and `#`; empty segments are skipped. A version is digits and dots, with an optional `v` in front; a trailing version follows a `-`. For example:
  - `urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2` gives `CommonBasicComponents`;
  - `urn:un:unece:uncefact:data:specification:CoreComponentTypeSchemaModule:2` gives `CoreComponentTypeSchemaModule`;
  - `http://www.w3.org/2001/XMLSchema` gives `XMLSchema`.
- **If several namespaces give the same folder,** the versions that were left out become subfolders of it, joined with `-` if a namespace has more than one: `http://uri.etsi.org/01903/v1.3.2#` and `http://uri.etsi.org/01903/v1.4.1#` give `01903/v1.3.2` and `01903/v1.4.1`. A namespace without a version stays in the folder itself. If they still collide, it is an error that names the namespaces.
- One file per class, named like the class.
- A file imports a class of another folder under an alias if another name in the file is the same, its own class or another import: the folder name, converted like a class name, followed by the class name. For a subfolder, the whole path is converted. A class of the output folder itself, which has no namespace, gets the prefix `NoNamespace`. An alias that starts with a digit, such as one from the folder `01903/v1.3.2`, gets the prefix `_`. In UBL, `AmountType` of `CommonBasicComponents` restricts `AmountType` of `UnqualifiedDataTypes` and imports it as `UnqualifiedDataTypesAmountType`.
- Folder and file names are compared without case, because Windows and macOS do not tell `Foo.ts` from `foo.ts`. Characters that a file system does not allow are left out. A folder name that Windows reserves for devices gets the suffix `_`, like a reserved class name.

### Fields of a restriction

- A restriction narrows the fields of its base under their names ([ADR 003](003-decorators-and-metadata.md#restrictions-are-subclasses)). So an element or attribute of a restriction whose counterpart in the base has the same qualified name ([ADR 004](004-schema-component-model.md#how-a-restriction-relates-to-its-base)) gets the name of the base's field, with its suffixes and settings. The rules of this ADR do not name it again, and a setting for it is an error: it belongs to the base's field.

### Reserved names

- A class name is never:
  - a reserved word of JavaScript or TypeScript;
  - a global of JavaScript, such as `String`, `Object` or `Date`, because the class would shadow it;
  - a name that the generated files import, such as `XmlElement`;
  - the name of a file that the generator writes besides the classes, such as `index`;
  - a name that Windows reserves for devices, such as `Con` or `Aux`, because the file could not be written there.
- A property name is never a name that a class field cannot have, such as `constructor`, or the name of a field that the generator adds itself, such as the field for a wildcard (#307).
- A reserved name gets the suffix `_`, as in 2.x, after the rules for collisions.

### Collisions

Fixed rules, in this order:

- A global element whose class name a type of the same namespace already uses gets the suffix `Element`. The class names are compared, not the XML names: `kitchen` and `Kitchen` collide.
- An attribute whose property name an element of the same class, or of a base class, already uses gets the suffix `Attribute`.
- A name that is still reserved gets the suffix `_` (see above). A type and a global element named `Date` give `Date_` and `DateElement`.
- Anything that still collides is an error that names both components.

### Settings override the defaults

- Every name and every folder that the rules give can be set explicitly, like the package name and the binding customizations of JAXB:
  - the folder of a namespace, also as a path, such as `etsi/xades/v1.3.2`;
  - the name of a class, a property or a file; a file name is a name in the folder of its namespace, not a path.
- The settings are an input of the naming step. The command line fills them from its options and from a binding file, as `xjc` does with its options and an `.xjb` file.
- A name from a setting is used as it is, and the rules above apply to the other names. A setting is an error if it refers to a component that does not exist, gives a name that is reserved or collides, gives a name that is not valid for what it names (an identifier, or a file or folder name without characters that a file system does not allow), or gives a folder outside the output folder, such as an absolute path or one with `..`. The generator does not change a name from a setting.
- The options, the format of the binding file and how it names a component, especially an anonymous one, are decided with the command line ([#307](https://github.com/neumaennl/xmlbind-ts/issues/307)).

## Reasons

- **One step for all names.** Collisions can only be found where all names are known. In 2.x, each part chose names on its own, and references used names that differed from the declarations.
- **The case of TypeScript.** Generated code is read and used like hand-written code. The XML names stay in the decorators, so the round trip does not depend on the names of the code.
- **Anonymous types named after where they are.** Two local elements with the same name in different types get different classes, and the name says where the type comes from.
- **One folder per namespace.** Type names repeat across namespaces in real schema sets, such as UBL. A folder per namespace keeps the names of the schema without suffixes.
- **The folder from the namespace URI.** Applications write these paths in their imports, so they should be short and readable. Without a version, the folders of UBL in the corpus need no settings. The prefixes of the schema documents are no help: many documents bind their own namespace only as the default namespace.
- **Fixed rules and errors instead of numbers.** A number depends on what else is in the schema, so a name could change when the schema gets a new component. An error with a setting keeps every name stable.
- **Settings for everything.** Schemas come from others and cannot be changed. A binding file keeps the names of a project with its schemas, outside the schema documents.

## Consequences

- The naming step needs the whole model before #307 writes a class.
- Generated names differ from those of 2.x. Applications that update must change their imports and property names.
- Adding a namespace to a schema set can move another namespace into a subfolder, if their folders collide. A setting pins the folder.
- A schema set whose names collide beyond the fixed rules needs settings before it can be generated.
- The command line and its binding file need a way to name any component, including anonymous ones (#307).

## Rejected alternatives

- **Keep the case of the schema,** as 2.x did. Generated code would mix the styles of the schemas it comes from.
- **Lower only the first letter** of a property. `UBLVersionID` would become `uBLVersionID`.
- **One folder for all namespaces,** with suffixes for names that occur in several of them. The suffixes depend on which namespaces are read together, and UBL would get many of them.
- **The whole namespace URI as a folder path,** like a Java package. It never collides, but gives paths such as `urn/oasis/names/specification/ubl/schema/xsd/CommonBasicComponents-2`.
- **Folders that follow the hierarchy of the namespace URIs,** with chains of folders that have only one child collapsed. The paths stay deeper than one folder, and whether a folder collapses depends on its siblings: a new namespace in the schema set can move other folders and break the imports of an application. Settings with paths give such a structure where a project wants it.
- **Folders only from settings.** Every schema set with more than one namespace would need settings first.
- **The prefix of the namespace as the folder.** Many schema documents bind their own namespace only as the default namespace, and prefixes differ between documents.
- **Number the names that collide** (`Name2`). A name could change when the schema gets a new component.

## Review

- **When the classes are decided** ([#307](https://github.com/neumaennl/xmlbind-ts/issues/307)): check that the fields the generator adds itself are reserved, and decide the options and the binding file.
- **When the value conversion is decided** ([#304](https://github.com/neumaennl/xmlbind-ts/issues/304)): check whether enumeration members or anonymous simple types inside other simple types need names.
- **When ordered content is decided** ([#305](https://github.com/neumaennl/xmlbind-ts/issues/305)): check whether its items need names of their own.

[^issue-306]: Read a schema into a component model (#306)

[^adr-003]: ADR 003: Decorators and metadata

[^adr-004]: ADR 004: Schema component model

[^known-issues-240]: Known issues of version 2.4.0

[^code-generation-240]: Code generation of version 2.4.0
