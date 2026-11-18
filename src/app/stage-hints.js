import { HINTS } from '../config.js';
import { createHintState, stepHints, revealNextHint, getHintView } from '../game/hints.js';
import { formatBindingText } from '../input/binding-labels.js';
import { resolveStageCopy } from '../ui/stage-copy.js';
import { COPY } from '../ui/copy.js';

/**
 * @typedef {object} HintsPort
 * @property {() => {view:import('../game/hints.js').HintView, texts:readonly string[]}} get
 * @property {() => void} revealNext
 * @property {() => void} requestOpen
 * @property {() => boolean} consumeOpenRequest
 * @property {() => boolean} isNoticeEnabled
 */

/**
 * Progressive hints for one loaded stage attempt, independent of world resets and saved progress.
 * @param {string} levelId
 * @param {{ getBindings: () => import('../input/bindings.js').BindingMap, isNoticeEnabled: () => boolean }} deps
 * @returns {{ port: HintsPort, step: (events: readonly {type:string}[]) => void }}
 */
export function createStageHints(levelId, { getBindings, isNoticeEnabled }) {
  let state = createHintState();
  let openRequested = false;
  const texts = resolveStageCopy(levelId).hints ?? [];
  const rules = { offerAfterDeaths: HINTS.offerAfterDeaths, available: texts.length };
  // The HUD reads the view every frame; hint texts are formatted again only when the bindings or language change.
  let formattedFor = null,
    formattedCopy = null,
    formatted = [];
  function formattedTexts() {
    const bindings = getBindings();
    if (formattedFor !== bindings || formattedCopy !== COPY) {
      formatted = resolveStageCopy(levelId).hints.map((text) =>
        formatBindingText(text, bindings, COPY.bindings, { allSlots: true, separator: COPY.pause.keyJoin }),
      );
      formattedFor = bindings;
      formattedCopy = COPY;
    }
    return formatted;
  }
  return {
    port: {
      get: () => ({ view: getHintView(state, rules), texts: formattedTexts() }),
      revealNext() {
        state = revealNextHint(state, rules);
      },
      requestOpen() {
        openRequested = true;
      },
      consumeOpenRequest() {
        const requested = openRequested;
        openRequested = false;
        return requested;
      },
      isNoticeEnabled,
    },
    step(events) {
      state = stepHints(state, events);
    },
  };
}
