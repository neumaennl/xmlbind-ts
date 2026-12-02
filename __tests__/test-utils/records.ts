import { ClassRecord, ownRecord } from "../../src/metadata/records.js";
import { findOwnMetadata } from "../../src/metadata/symbol-metadata.js";

/**
 * Returns what the decorators of xmlbind-ts recorded for a class itself, without its base classes.
 *
 * @param type - The class
 * @returns The record of the class; an empty record if its decorators recorded nothing
 */
export function recordOf(type: object): ClassRecord {
  const metadata = findOwnMetadata(type);
  return (metadata === undefined ? undefined : ownRecord(metadata)) ?? new ClassRecord();
}
