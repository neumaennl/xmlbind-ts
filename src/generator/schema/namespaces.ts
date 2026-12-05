/**
 * The namespaces that the schema model knows by name.
 */

/** The namespace of XSD, of the elements of schema documents and of the built-in types. */
export const XSD_NAMESPACE = "http://www.w3.org/2001/XMLSchema";

/** The namespace of the attributes `xsi:type`, `xsi:nil` and the other instance attributes. */
export const XSI_NAMESPACE = "http://www.w3.org/2001/XMLSchema-instance";

/** The namespace of the prefix `xml`, of attributes such as `xml:base` and `xml:lang`. */
export const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";

/** The namespace of the attributes of conditional inclusion, such as `vc:minVersion`. */
export const VC_NAMESPACE = "http://www.w3.org/2007/XMLSchema-versioning";

/** The namespace of namespace declarations; the decorators know it as well. */
export { xmlnsNamespace as XMLNS_NAMESPACE } from "../../metadata/names.js";
