# Corpus of real documents

The round-trip test unmarshals each document of this folder and marshals it again without changes. The result must be exactly the source text. The documents were written by others, for other purposes, so they combine features in ways that the tests written for single features do not.

## Rules

- **Byte for byte.** The files are kept exactly as they were downloaded: encoding, byte order mark, line endings and all. Git does not convert their line endings (`.gitattributes`), and Prettier does not format them (`.prettierignore`). Their licences do not allow changes either.
- **Paths as published.** Each source keeps its own folder structure, so that the relative `schemaLocation` of `xs:include` and `xs:import` still resolve. Files from `www.w3.org` are kept under `www.w3.org/` with the path of their URL. A `schemaLocation` such as `http://www.w3.org/2001/xml.xsd` therefore maps to a file of this folder.
- **Real documents only.** Documents written for single features belong to the tests of those features.
- **Well-formed and valid.** Every document is well-formed XML 1.0. Each source says how its documents were checked for validity.
- **Classes.** The classes of a schema document are generated from the schema for schemas. The classes of an instance document are generated from its schema, given in the tables below.
- **Adding a document.** Add it to the table of its source with what it exercises, and keep the licence of the source in [Licences](#licences).

## Sources

### `www.w3.org/`: schemas and a specification of the W3C

Downloaded from `https://www.w3.org/` on 2026-12-02, with the path of the URL.

| Document                                 | Classes from                      | What it exercises                                                                                                                |
| ---------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `2001/XMLSchema.xsd`                     | schema for schemas 1.0 (itself)   | document type with an internal subset and parameter entities; comments; XHTML in `xs:documentation`; large schema                |
| `2009/XMLSchema/XMLSchema.xsd`           | schema for schemas 1.1 (itself)   | the same for XSD 1.1, with `xs:assert`, `xs:alternative`, `xs:override` and `xs:openContent` in the content model                |
| `2001/xml.xsd`                           | schema for schemas 1.0            | processing instruction; spaces around `=`; XHTML in `xs:documentation`                                                           |
| `XML/2008/06/xlink.xsd`                  | schema for schemas 1.0            | CR LF line endings; CDATA section; namespace declarations below the root                                                         |
| `2002/08/xhtml/xhtml1-strict.xsd`        | schema for schemas 1.0            | large schema with many groups and attribute groups; imports `2001/xml.xsd` by its URL                                            |
| `TR/2002/REC-xhtml1-20020801/index.html` | `2002/08/xhtml/xhtml1-strict.xsd` | the XHTML 1.0 specification itself: mixed content throughout; character references; document type; both styles of empty elements |

The current version of the XHTML 1.0 specification (`https://www.w3.org/TR/xhtml1/`) is not well-formed, so the dated version is used.

### `xsdtests/`: the W3C XML Schema test suite

A selection from [`w3c/xsdtests`](https://github.com/w3c/xsdtests), commit `7bc3365c652a322f3d762021b3879eb92dae7e30` (2026-04-01). The test suite marks each schema and instance document as valid or invalid; only valid ones are taken. The selection covers each lexical feature at least once.

| Documents                                                                      | Classes from                                                | What it exercises                                                                                                                                      |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `common/xsts.xsd`                                                              | schema for schemas 1.0                                      | the schema of the test suite: processing instructions; CDATA section; spaces around `=`; long comments; imports `xlink.xsd` and `xml.xsd` by their URL |
| `wgMeta/IRI.testSet`                                                           | `common/xsts.xsd`                                           | processing instruction before the root; line breaks and spaces inside the start tag; XHTML with a default namespace below the root                     |
| `wgData/iri/*.xsd`                                                             | schema for schemas 1.1                                      | document type with general entities that are used in attribute values; character references; processing instructions                                   |
| `wgData/iri/*-valid-*.xml`                                                     | `wgData/iri/ElementDeclarations.xsd`                        | small instance documents                                                                                                                               |
| `msData/additional/test78000a.xsd`, `test78000b.xsd`, `test78000.xml`          | schema for schemas 1.0; the instance from `test78000a.xsd`  | CR LF line endings; single quotes; default and prefixed namespace declarations below the root                                                          |
| `ibmData/mixed/assertions/whitespace/test3.xsd`, `test3.xml`                   | schema for schemas 1.1; the instance from `test3.xsd`       | `xs:assert`; `standalone` in the XML declaration; spaces around `=`                                                                                    |
| `ibmData/valid/S3_12/s3_12v11.xsd`, `s3_12v11.xml`                             | schema for schemas 1.1; the instance from `s3_12v11.xsd`    | `xs:alternative`                                                                                                                                       |
| `ibmData/valid/S3_3_4/s3_3_4v05.xsd`, `s3_3_4v05.xml`                          | schema for schemas 1.0; the instance from `s3_3_4v05.xsd`   | UTF-16 with a byte order mark; CR LF line endings; document type in the instance                                                                       |
| `msData/datatypes/Facets/anyURI/anyURI_a002.xsd`, `anyURI_a002.xml`            | schema for schemas 1.0; the instance from `anyURI_a002.xsd` | `xs:import` and `xs:redefine` with a `schemaLocation` that does not exist, which is allowed; non-ASCII characters in names                             |
| `msData/element/QFE1700f.xsd`, `QFE1700f1.xml`                                 | schema for schemas 1.0; the instance from `QFE1700f.xsd`    | `xsi:nil` and `xsi:type`                                                                                                                               |
| `msData/additional/fixed1.xsd`, `fixed1c.xml`                                  | schema for schemas 1.0; the instance from `fixed1.xsd`      | a character reference in an attribute with a fixed value                                                                                               |
| `msData/complexType/ctZ013.xsd`, `ctZ013a.xml`                                 | schema for schemas 1.0; the instance from `ctZ013.xsd`      | UTF-8 with a byte order mark                                                                                                                           |
| `saxonData/Complex/complex012.xsd`, `complex012.v1.xml` to `complex012.v6.xml` | schema for schemas 1.0; the instances from `complex012.xsd` | `xsi:nil` in several forms; a processing instruction in a nil element                                                                                  |

### `ubl-2.4/`: Universal Business Language 2.4 of OASIS

From the release package `https://docs.oasis-open.org/ubl/os-UBL-2.4/UBL-2.4.zip` (release date 2024-06-20), downloaded on 2026-12-02: the schemas that an invoice needs and the example invoices. The examples are published as valid instances of UBL 2.

| Documents                                             | Classes from                      | What it exercises                                                                                                                                                                                                                                   |
| ----------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xsd/maindoc/UBL-Invoice-2.4.xsd`, `xsd/common/*.xsd` | schema for schemas 1.0            | a large set of schemas with many imports, documentation in elements of another namespace (`ccts`), the XML Signature and XAdES schemas, a document type in `UBL-xmldsig-core-schema-2.4.xsd`; `UBL-CommonAggregateComponents-2.4.xsd` is about 3 MB |
| `xml/UBL-Invoice-2.1-Example.xml`                     | `xsd/maindoc/UBL-Invoice-2.4.xsd` | a typical invoice                                                                                                                                                                                                                                   |
| `xml/UBL-Invoice-2.0-Example-NS1.xml` to `-NS4.xml`   | `xsd/maindoc/UBL-Invoice-2.4.xsd` | the same invoice with other prefixes, a default namespace for different namespaces, and several prefixes for one namespace                                                                                                                          |
| `xml/UBL-Invoice-2.0-Enveloped.xml`                   | `xsd/maindoc/UBL-Invoice-2.4.xsd` | an enveloped XML Signature in an extension: content of other namespaces in a wildcard, namespace declarations below the root                                                                                                                        |

## Licences

The documents are not part of the package. They keep the licences of their sources, which allow copies without changes, with the notices below.

### W3C

The files in `www.w3.org/` are copyright © World Wide Web Consortium, published under the [W3C Document License](https://www.w3.org/copyright/document-license-2023/). Each file is at the URL that its path gives, for example `https://www.w3.org/2001/XMLSchema.xsd` for `www.w3.org/2001/XMLSchema.xsd`. The status of the XHTML 1.0 specification is stated in the document itself.

The files in `xsdtests/` are, as `xsdtests/00COPYRIGHT` says, copyright © World Wide Web Consortium 2006, 2007, made available under the terms of the [W3C Document Notice and License](https://www.w3.org/Consortium/Legal/copyright-documents-19990405.html).

### OASIS

The files in `ubl-2.4/` are copyright © OASIS Open 2001-2024. All Rights Reserved.

> All capitalized terms in the following text have the meanings assigned to them in the OASIS Intellectual Property Rights Policy (the "OASIS IPR Policy"). The full Policy may be found at the OASIS website: [https://www.oasis-open.org/policies-guidelines/ipr/].
>
> This document and translations of it may be copied and furnished to others, and derivative works that comment on or otherwise explain it or assist in its implementation may be prepared, copied, published, and distributed, in whole or in part, without restriction of any kind, provided that the above copyright notice and this section are included on all such copies and derivative works. However, this document itself may not be modified in any way, including by removing the copyright notice or references to OASIS, except as needed for the purpose of developing any document or deliverable produced by an OASIS Technical Committee (in which case the rules applicable to copyrights, as set forth in the OASIS IPR Policy, must be followed) or as required to translate it into languages other than English.
>
> The limited permissions granted above are perpetual and will not be revoked by OASIS or its successors or assigns.
>
> This document and the information contained herein is provided on an "AS IS" basis and OASIS DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTY THAT THE USE OF THE INFORMATION HEREIN WILL NOT INFRINGE ANY OWNERSHIP RIGHTS OR ANY IMPLIED WARRANTIES OF MERCHANTABILITY OR FITNESS FOR A PARTICULAR PURPOSE. OASIS AND ITS MEMBERS WILL NOT BE LIABLE FOR ANY DIRECT, INDIRECT, SPECIAL OR CONSEQUENTIAL DAMAGES ARISING OUT OF ANY USE OF THIS DOCUMENT OR ANY PART THEREOF.
