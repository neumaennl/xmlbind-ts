/**
 * The entry of the generator `xsd2ts`. The runtime (`src/index.ts`) does not import it.
 */

export { type Catalog, type UriRewrite } from "./schema/catalog.js";
export { createFileLoader } from "./schema/file-loader.js";
export { loadSchemaSet, type SchemaDocument, type SchemaSet } from "./schema/schema-set.js";
export type { LoadedResource, Loader, Problem, Severity } from "./schema/types.js";
