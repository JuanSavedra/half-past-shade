import { h, ornament } from './dom.js';

/** Shared decorative frame; headings and controls remain real, accessible DOM. */
export function profileHeading(id, title) {
  return h(
    'header',
    { class: 'profile-heading' },
    ornament('profileSun'),
    h('h2', { id }, title),
    ornament('flourish'),
  );
}

export function profileFooter(button) {
  return h('footer', { class: 'profile-footer' }, ornament('profileBranch'), button, ornament('profileBranch'));
}
