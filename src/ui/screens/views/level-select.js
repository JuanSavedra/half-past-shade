import { h, ornament, setText } from '../dom.js';
import { buildCastleMapModel, mapNavDelta, stepMapFocus } from '../../castle-map.js';
import { resolveStageCopy } from '../../stage-copy.js';
import { continueStageId, getActiveProfile, isStageCompleted, isStageUnlocked } from '../../../game/progress.js';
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
  const copy = props.copy.levelSelect;
  const chart = h('div', { class: 'castle-map-chart' });
  const art = ornament('castleMap');
  art.classList.add('castle-map-art');
  const pathGroup = document.createElementNS(SVG_NS, 'g');
  pathGroup.setAttribute('class', 'castle-map-path');
  art.querySelector('svg').append(pathGroup);
  const list = h('ol', { class: 'castle-map-nodes', 'aria-label': copy.mapLabel });
  chart.append(art, list);
  const detailNumber = h('p', { class: 'screen-eyebrow' });
  const detailName = h('h2');
  const detailChapter = h('p', { class: 'castle-map-chapter' });
  const detailState = h('p', { class: 'castle-map-state' });
  const detailHint = h('p', { class: 'castle-map-hint' });
  const detail = h(
    'aside',
    { class: 'castle-map-detail' },
    detailNumber,
    detailName,
    detailChapter,
    detailState,
    detailHint,
  );
  const continueButton = h(
    'button',
    { type: 'button', class: 'menu-button', dataset: { focusKey: 'continue' } },
    copy.continue,
  );
  const back = h(
    'button',
    {
      type: 'button',
      class: 'menu-button',
      dataset: { focusKey: 'back' },
      on: { click: () => api.dispatch({ type: 'back' }) },
    },
    copy.back,
  );
  const panel = h(
    'div',
    { class: 'panel castle-map', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'castle-map-title' },
    h(
      'header',
      { class: 'castle-map-heading' },
      h('h1', { id: 'castle-map-title' }, copy.title),
      ornament('flourish'),
      h('p', {}, copy.subtitle),
    ),
    h('div', { class: 'castle-map-body' }, chart, detail),
    h('footer', { class: 'castle-map-actions' }, continueButton, back),
  );
  root.append(panel);

  function stageCopy(id) {
    const text = resolveStageCopy(id, currentProps.copy);
    if (import.meta.env.DEV && text.name === id && !missingCopy.has(id)) {
      missingCopy.add(id);
      console.warn(`Missing stage copy for "${id}"`);
    }
    return text;
  }
  const numberLabel = (node) =>
    node.number === 0 ? copy.prologue : copy.stageNumber.replace('{number}', String(node.number));
  const choose = (id) => api.dispatch({ type: 'chooseStage', stageId: id });
  const resume = () => {
    const id = continueStageId(getActiveProfile(currentProps.save), currentProps.order);
    if (id !== null) choose(id);
  };
  continueButton.addEventListener('click', resume);
  disposers.push(() => continueButton.removeEventListener('click', resume));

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
    setText(detailState, copy.states[node.state]);
    detailState.dataset.state = node.state;
    setText(detailHint, node.state === 'locked' ? copy.lockedHint : '');
    detailHint.hidden = node.state !== 'locked';
  }
  function focus(id) {
    buttons.get(id)?.focus({ preventScroll: true });
    buttons.get(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function makeModel(next) {
    const profile = getActiveProfile(next.save);
    return buildCastleMapModel({
      order: next.order,
      numberOf: (id) => levelRegistry.getEntry(id).number,
      isUnlocked: (id) => isStageUnlocked(profile, next.order, id),
      isCompleted: (id) => isStageCompleted(profile, id),
      currentStageId: next.state.returnTo === 'paused' ? next.state.stageId : null,
      rememberedFocusId: next.focusKey,
    });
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
      node.id === 'summit' ? ornament('castleMark') : h('span', { class: 'castle-map-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'castle-map-number', 'aria-hidden': 'true' }, node.number),
      h('span', { class: 'castle-map-node-name', 'aria-hidden': 'true' }, stageCopy(node.id).name),
    );
    button.style.left = `${node.x}%`;
    button.style.top = `${(node.y / 140) * 100}%`;
    const onClick = () => choose(node.id);
    const onFocus = () => describe(node.id);
    const onPointer = (event) => {
      if (event.pointerType !== 'touch') focus(node.id);
    };
    button.addEventListener('click', onClick);
    button.addEventListener('focus', onFocus);
    button.addEventListener('pointerenter', onPointer);
    disposers.push(() => {
      button.removeEventListener('click', onClick);
      button.removeEventListener('focus', onFocus);
      button.removeEventListener('pointerenter', onPointer);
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
    const id = continueStageId(getActiveProfile(next.save), next.order);
    continueButton.disabled = id === null;
    continueButton.setAttribute(
      'aria-label',
      id === null ? copy.continue : copy.continueAria.replace('{name}', stageCopy(id).name),
    );
    describe(focusedId ?? model.initialFocusId);
  }
  update(props);
  focus(model.initialFocusId);
  return {
    update,
    nav(nav) {
      if (nav.back) return false;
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
      for (const dispose of disposers) dispose();
      panel.remove();
    },
  };
}
