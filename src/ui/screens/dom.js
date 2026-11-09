import * as ornaments from '../ornaments.js';

/** Creates DOM with text children; markup is accepted only by ornament(). */
export function h(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'on') for (const [event, listener] of Object.entries(value)) element.addEventListener(event, listener);
    else if (key === 'dataset') Object.assign(element.dataset, value);
    else if (key === 'class') element.className = value;
    else if (key === 'hidden' || key === 'disabled') element[key] = Boolean(value);
    else if (value !== null && value !== undefined) element.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return element;
}

export function ornament(name) {
  if (!Object.hasOwn(ornaments, name)) throw new Error(`Unknown ornament: ${name}`);
  const element = h('span', { class: 'screen-ornament', 'aria-hidden': 'true' });
  element.innerHTML = ornaments[name];
  return element;
}

export function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}
