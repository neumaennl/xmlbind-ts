/**
 * The types of the mapping of classes to XML, as `getMapping()` returns it.
 */

/**
 * A class that can be mapped: a class whose constructor takes no arguments. It may be abstract,
 * as an abstract XSD type is; the binder creates objects only of classes that are not abstract,
 * with `new` and no arguments.
 */
export type Constructor<T extends object = object> = abstract new () => T;

/**
 * A reference to a class that is resolved when the mapping is first used, so that classes can
 * refer to each other: `() => Item`.
 */
export type ClassReference<T extends object = object> = () => Constructor<T>;

/**
 * The qualified name of an element or attribute.
 */
export interface QName {
  /** The namespace URI, or `null` for no namespace, as in the DOM. */
  readonly namespace: string | null;
  /** The local name, without a prefix. */
  readonly localName: string;
}

/**
 * A field that is mapped to an attribute.
 */
export interface AttributeMapping {
  /** Tells the kinds of field mappings apart. */
  readonly kind: "attribute";
  /** The name of the field. */
  readonly field: string;
  /** The qualified name of the attribute. */
  readonly name: QName;
}

/**
 * A field that is mapped to child elements of one qualified name.
 */
export interface ElementMapping {
  /** Tells the kinds of field mappings apart. */
  readonly kind: "element";
  /** The name of the field. */
  readonly field: string;
  /** The qualified name of the elements. */
  readonly name: QName;
  /** The class of the value of an element, or `undefined` if the value is the text of the element. */
  readonly type: Constructor | undefined;
  /** Whether the element can occur more than once; the field then holds an array. */
  readonly array: boolean;
  /** Whether an element can be nil (`xsi:nil="true"`); the field, or an entry of the array, is then `null`. */
  readonly nillable: boolean;
}

/**
 * A field that is mapped to the text of an element without child elements.
 */
export interface TextMapping {
  /** Tells the kinds of field mappings apart. */
  readonly kind: "text";
  /** The name of the field. */
  readonly field: string;
}

/**
 * A field that is mapped to the child elements that no other field maps.
 */
export interface AnyElementMapping {
  /** Tells the kinds of field mappings apart. */
  readonly kind: "anyElement";
  /** The name of the field. */
  readonly field: string;
}

/**
 * A field that is mapped to the attributes that no other field maps.
 */
export interface AnyAttributeMapping {
  /** Tells the kinds of field mappings apart. */
  readonly kind: "anyAttribute";
  /** The name of the field. */
  readonly field: string;
}

/**
 * A mapped field. The kinds are told apart by `kind`; later versions can add kinds.
 */
export type FieldMapping = AttributeMapping | ElementMapping | TextMapping | AnyElementMapping | AnyAttributeMapping;

/**
 * The resolved mapping of a class: its own fields and the fields it inherits.
 */
export interface ClassMapping {
  /** The class. */
  readonly type: Constructor;
  /** The root elements that the class is mapped to with `@XmlRoot`, in the order of the decorators. */
  readonly roots: readonly QName[];
  /** The mapped fields, those of the base classes first, each in the order of their declaration. */
  readonly fields: readonly FieldMapping[];
}
