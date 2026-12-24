import {
  DESCRIPTION_LINK_ELEMENT_NAME,
  DESCRIPTION_LINK_URL_PATTERN,
  DESCRIPTION_MARKUP_TYPE,
  DROPPED_DESCRIPTION_ELEMENT_NAMES,
  KEPT_DESCRIPTION_ELEMENT_NAMES,
} from './media_description_constants';
import { EXTERNAL_LINK_REL, EXTERNAL_LINK_TARGET } from '../../../kernel/view/external_link_constants';

/** A new link to a web page, or null when the address is anything else. */
function create_description_link(link_url: string | null): HTMLAnchorElement | null {
  if (link_url === null || !DESCRIPTION_LINK_URL_PATTERN.test(link_url)) {
    return null;
  }
  const link_element = document.createElement(DESCRIPTION_LINK_ELEMENT_NAME);
  link_element.href = link_url;
  link_element.target = EXTERNAL_LINK_TARGET;
  link_element.rel = EXTERNAL_LINK_REL;
  return link_element;
}

/** A new element without the attributes of the parsed one, or null when only its content is kept. */
function create_description_element(parsed_element: Element): Element | null {
  if (parsed_element.localName === DESCRIPTION_LINK_ELEMENT_NAME) {
    return create_description_link(parsed_element.getAttribute('href'));
  }
  return KEPT_DESCRIPTION_ELEMENT_NAMES.has(parsed_element.localName) ? document.createElement(parsed_element.localName) : null;
}

function copy_description_node(parsed_node: Node): Node[] {
  if (parsed_node.nodeType === Node.TEXT_NODE) {
    return [document.importNode(parsed_node)];
  }
  if (!(parsed_node instanceof Element) || DROPPED_DESCRIPTION_ELEMENT_NAMES.has(parsed_node.localName)) {
    return [];
  }
  const child_copies = Array.from(parsed_node.childNodes).flatMap(copy_description_node);
  const element_copy = create_description_element(parsed_node);
  if (element_copy === null) {
    return child_copies;
  }
  element_copy.append(...child_copies);
  return [element_copy];
}

/** The nodes that show an AniList description. It is parsed in an inert document and only new, allowed nodes are returned. */
export function build_description_nodes(description: string): Node[] {
  const parsed_document = new DOMParser().parseFromString(description, DESCRIPTION_MARKUP_TYPE);
  return Array.from(parsed_document.body.childNodes).flatMap(copy_description_node);
}
