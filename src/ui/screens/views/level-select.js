import { h, ornament, setText } from '../dom.js';
import { profileHeading } from '../profile-presentation.js';
import castleUrl from '../../../assets/castle-map.png';
import { buildCastleMapModel, mapNavDelta, stepMapFocus, CASTLE_MAP_FINAL_NODE } from '../../castle-map.js';
import { resolveStageCopy } from '../../stage-copy.js';
import { countCompletedStages, isStageCompleted, isStageUnlocked } from '../../../game/progress.js';
import { profileIdOf, slotOfProfileId } from '../../../app/save-effects.js';
import { levelRegistry } from '../../../level/registry.js';

export const screens = ['levelSelect'];
export const presentation = { hud: 'hidden' };
const missingCopy = new Set();
const SVG_NS = 'http://www.w3.org/2000/svg';

export function mount(root, props, api) {
  let currentProps = props;
  let model;
  let focusedId;
  const buttons = new Map();
  const paths = [];
  const disposers = [];
  const tabs = new Map();
  let tabDisposers = [];
  let tabSignature = '';
  let viewedProfileId = null;
  const copy = props.copy.levelSelect;
  const tabList = h('div', {
    class: 'castle-map-profile-tabs',
    role: 'tablist',
    'aria-label': copy.profilesLabel,
    'aria-orientation': 'horizontal',
  });
  const empty = h('p', { class: 'castle-map-empty' }, copy.emptyState);
  const profileStrip = h('div', { class: 'castle-map-profile-strip' }, tabList, empty);
  const chart = h('div', { class: 'castle-map-chart' });
  const art = h('img', { class: 'castle-map-art', src: castleUrl, alt: '', draggable: 'false' });
  const route = document.createElementNS(SVG_NS, 'svg');
  route.setAttribute('class', 'castle-map-route');
  route.setAttribute('viewBox', '0 0 100 140');
  route.setAttribute('preserveAspectRatio', 'none');
  route.setAttribute('aria-hidden', 'true');
  const pathGroup = document.createElementNS(SVG_NS, 'g');
  pathGroup.setAttribute('class', 'castle-map-path');
  route.append(pathGroup);
  const list = h('ol', { class: 'castle-map-nodes', 'aria-label': copy.mapLabel });
  chart.append(art, route, list);
  const detailNumber = h('p', { class: 'screen-eyebrow' });
  const detailName = h('h2');
  const detailChapter = h('p', { class: 'castle-map-chapter' });
  const detailDescription = h('p', { class: 'castle-map-description' });
  const detailState = h('p', { class: 'castle-map-state' });
  const detailProgress = h('span', { class: 'castle-map-progress' });
  const detailHint = h('p', { class: 'castle-map-hint' });
  const detail = h(
    'aside',
    { class: 'castle-map-detail' },
    detailNumber,
    detailName,
    detailChapter,
    ornament('flourish'),
    detailDescription,
    h('div', { class: 'castle-map-info' }, detailState, h('p', {}, h('span', {}, copy.progress), detailProgress)),
    detailHint,
  );
  const play = h(
    'button',
    { type: 'button', class: 'menu-button castle-map-play', dataset: { focusKey: 'play-stage' } },
    ornament('titlePlay'),
    h('span', {}, copy.play),
  );
  const back = h(
    'button',
    {
      type: 'button',
      class: 'menu-button profile-back',
      dataset: { focusKey: 'back' },
      on: { click: () => api.dispatch({ type: 'back' }) },
    },
    ornament('profileBack'),
    copy.back,
  );
  const body = h('div', { class: 'castle-map-body', id: 'castle-map-page' }, chart, detail);
  const panel = h(
    'div',
    { class: 'panel castle-map', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'castle-map-title' },
    h(
      'div',
      { class: 'castle-map-heading' },
      profileHeading('castle-map-title', copy.title),
      h('p', {}, copy.subtitle),
      profileStrip,
    ),
    body,
  );
  detail.append(h('footer', { class: 'castle-map-actions' }, play, back));
  root.append(panel);

  function stageCopy(id) {
    const text = resolveStageCopy(id, currentProps.copy);
    if (import.meta.env.DEV && text.name === id && !missingCopy.has(id)) {
      missingCopy.add(id);
      console.warn(`Missing stage copy for "${id}"`);
    }
    return text;
  }
  const numberLabel = (node) => copy.stageNumber.replace('{number}', String(node.number));
  const choose = (id) => api.dispatch({ type: 'chooseStage', stageId: id });
  const playSelected = () => {
    if (focusedId) choose(focusedId);
  };
  play.addEventListener('click', playSelected);
  disposers.push(() => play.removeEventListener('click', playSelected));

  function describe(id) {
    const node = model.nodes.find((candidate) => candidate.id === id);
    if (!node) return;
    focusedId = id;
    for (const [key, button] of buttons) {
      button.tabIndex = key === id ? 0 : -1;
      button.dataset.focused = String(key === id);
    }
    const text = stageCopy(id);
    setText(detailNumber, numberLabel(node));
    setText(detailName, text.name);
    setText(detailChapter, text.chapter);
    detailChapter.hidden = !text.chapter;
    setText(detailDescription, text.area);
    setText(detailState, copy.states[node.state]);
    detailState.dataset.state = node.state;
    const showHint = node.state === 'locked' && mapProfile(currentProps) !== null;
    setText(detailHint, showHint ? copy.lockedHint : '');
    detailHint.hidden = !showHint;
    play.disabled = node.state === 'locked';
    play.setAttribute('aria-label', copy.playAria.replace('{name}', text.name));
  }
  function focus(id) {
    buttons.get(id)?.focus({ preventScroll: true });
    buttons.get(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function makeModel(next) {
    const profile = mapProfile(next);
    return buildCastleMapModel({
      order: next.order,
      numberOf: (id) => levelRegistry.getEntry(id).number,
      isUnlocked: (id) => profile !== null && isStageUnlocked(profile, next.order, id),
      isCompleted: (id) => isStageCompleted(profile, id),
      rememberedFocusId: viewedProfileId === next.state.mapProfileId ? (focusedId ?? next.focusKey) : null,
    });
  }
  function mapProfile(next) {
    const slot = slotOfProfileId(next.state.mapProfileId);
    return slot === null ? null : next.save.slots[slot];
  }
  function selectTab(id, moveFocus = true) {
    api.dispatch({ type: 'viewMapProfile', profileId: id });
    if (moveFocus) focusTab(id);
  }
  function focusTab(id) {
    const tab = tabs.get(id);
    tab?.focus({ preventScroll: true });
    if (!tab) return;
    const bounds = tab.getBoundingClientRect();
    const viewport = tabList.getBoundingClientRect();
    if (bounds.left < viewport.left) tabList.scrollLeft += bounds.left - viewport.left;
    else if (bounds.right > viewport.right) tabList.scrollLeft += bounds.right - viewport.right;
  }
  function updateTabs(next) {
    const profiles = next.save.slots.flatMap((profile, slot) =>
      profile === null ? [] : [{ profile, slot, id: profileIdOf(slot) }],
    );
    const signature = profiles.map(({ id }) => id).join(',');
    if (signature !== tabSignature) {
      for (const dispose of tabDisposers) dispose();
      tabDisposers = [];
      tabList.replaceChildren();
      tabs.clear();
      for (const { id, slot } of profiles) {
        const tab = h(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: 'menu-button castle-map-profile-tab',
            id: `castle-map-${id}`,
            'aria-controls': body.id,
            dataset: { focusKey: `map-profile-${id}`, profileId: id },
          },
          h('span', { class: 'castle-map-profile-slot' }, next.copy.profile.slotLabel.replace('{n}', String(slot + 1))),
          h('span', { class: 'castle-map-profile-name' }),
        );
        const click = () => selectTab(id, false);
        const keydown = (event) => {
          if (!['Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          selectTab(event.key === 'Home' ? profiles[0].id : profiles.at(-1).id);
        };
        tab.addEventListener('click', click);
        tab.addEventListener('keydown', keydown);
        tabDisposers.push(() => {
          tab.removeEventListener('click', click);
          tab.removeEventListener('keydown', keydown);
        });
        tabs.set(id, tab);
        tabList.append(tab);
      }
      tabSignature = signature;
    }
    for (const { id, slot, profile } of profiles) {
      const tab = tabs.get(id);
      const selected = id === next.state.mapProfileId;
      setText(tab.querySelector('.castle-map-profile-name'), profile.name);
      tab.title = profile.name;
      tab.setAttribute(
        'aria-label',
        `${next.copy.profile.slotLabel.replace('{n}', String(slot + 1))}: ${profile.name}`,
      );
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    tabList.hidden = profiles.length === 0;
    empty.hidden = profiles.length > 0;
    body.setAttribute('role', profiles.length ? 'tabpanel' : 'group');
    if (profiles.length && tabs.has(next.state.mapProfileId))
      body.setAttribute('aria-labelledby', tabs.get(next.state.mapProfileId).id);
    else body.removeAttribute('aria-labelledby');
  }

  model = makeModel(props);
  for (const node of model.nodes) {
    const button = h(
      'button',
      {
        type: 'button',
        class: 'castle-map-node',
        tabindex: '-1',
        dataset: {
          focusKey: node.id,
          stageId: node.id,
          align: node.x < 30 ? 'left' : node.x > 65 ? 'right' : 'center',
        },
      },
      node.id === CASTLE_MAP_FINAL_NODE
        ? ornament('castleMark')
        : h('span', { class: 'castle-map-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'castle-map-number', 'aria-hidden': 'true' }, node.number),
      h('span', { class: 'castle-map-node-name', 'aria-hidden': 'true' }, stageCopy(node.id).name),
    );
    if (node.id === CASTLE_MAP_FINAL_NODE) button.dataset.final = 'true';
    button.style.left = `${node.x}%`;
    button.style.top = `${(node.y / 140) * 100}%`;
    const onClick = () => focus(node.id);
    const onFocus = () => describe(node.id);
    const onKeyDown = (event) => {
      if (!['Enter', 'Space'].includes(event.code)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) choose(node.id);
    };
    button.addEventListener('click', onClick);
    button.addEventListener('focus', onFocus);
    button.addEventListener('keydown', onKeyDown);
    disposers.push(() => {
      button.removeEventListener('click', onClick);
      button.removeEventListener('focus', onFocus);
      button.removeEventListener('keydown', onKeyDown);
    });
    buttons.set(node.id, button);
    list.append(h('li', {}, button));
  }
  for (let index = 1; index < model.nodes.length; index++) {
    const path = document.createElementNS(SVG_NS, 'polyline');
    pathGroup.append(path);
    paths.push(path);
  }

  function update(next) {
    currentProps = next;
    model = makeModel(next);
    if (viewedProfileId !== next.state.mapProfileId) focusedId = model.initialFocusId;
    viewedProfileId = next.state.mapProfileId;
    updateTabs(next);
    for (const node of model.nodes) {
      const button = buttons.get(node.id);
      button.dataset.state = node.state;
      setText(button.querySelector('.castle-map-node-name'), stageCopy(node.id).name);
      button.setAttribute('aria-disabled', String(node.state === 'locked'));
      button.setAttribute('aria-label', `${stageCopy(node.id).name}, ${numberLabel(node)}, ${copy.states[node.state]}`);
    }
    paths.forEach((path, index) => {
      const from = model.nodes[index];
      const to = model.nodes[index + 1];
      path.setAttribute('points', `${from.x},${from.y} ${to.x},${to.y}`);
      path.dataset.state = to.state;
    });
    setText(
      detailProgress,
      copy.progressCount
        .replace('{done}', String(countCompletedStages(mapProfile(next), next.order)))
        .replace('{total}', String(next.order.length)),
    );
    describe(focusedId ?? model.initialFocusId);
  }
  update(props);
  if (tabs.size) focusTab(props.state.mapProfileId);
  else back.focus({ preventScroll: true });
  return {
    update,
    nav(nav) {
      if (nav.back) return false;
      const active = document.activeElement;
      if (tabList.contains(active)) {
        const ids = [...tabs.keys()];
        if (nav.horizontal) selectTab(ids[(ids.indexOf(viewedProfileId) + nav.horizontal + ids.length) % ids.length]);
        else if (nav.vertical > 0 || nav.confirm) focus(focusedId);
        return true;
      }
      if (active === play || active === back) {
        if (nav.vertical < 0) focus(focusedId);
        else if (nav.vertical > 0) {
          if (active === play) back.focus({ preventScroll: true });
          else if (tabs.size) focusTab(viewedProfileId);
          else focus(focusedId);
        }
        return Boolean(nav.vertical);
      }
      if (active?.dataset.stageId === model.nodes[0].id) {
        if (nav.horizontal < 0 && tabs.size) {
          focusTab(viewedProfileId);
          return true;
        }
        if (nav.vertical > 0) {
          (play.disabled ? back : play).focus({ preventScroll: true });
          return true;
        }
      }
      const delta = mapNavDelta(nav);
      if (delta) {
        focus(stepMapFocus(model.nodes, focusedId, delta));
        return true;
      }
      // The host filters aria-disabled buttons; map choices always reach the flow for its locked announcement.
      if (nav.confirm && document.activeElement?.dataset.stageId) {
        choose(document.activeElement.dataset.stageId);
        return true;
      }
      return false;
    },
    unmount() {
      for (const dispose of tabDisposers) dispose();
      for (const dispose of disposers) dispose();
      panel.remove();
    },
  };
}
