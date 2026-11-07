import * as THREE from 'three';
import { INTERACT_PROMPT } from '../config.js';
import { formatBindingText } from '../input/binding-labels.js';
import { COPY } from '../ui/copy.js';
import { createInteractPrompt, resolveInteractPrompt } from './interact-prompt.js';
import { createTimeVignette, resolveTimeFeedback } from './time-vignette.js';

/**
 * The persistent DOM feedback over the canvas while a stage steps: the time tint and the lamp prompt projected
 * above its lamp. Presentation only; it reads the session and never changes it.
 * @param {HTMLCanvasElement} canvas @param {THREE.Camera} camera
 */
export function createGameplayFeedback(canvas, camera) {
  // Creation order keeps the DOM order: canvas, time vignette, then the prompt above it.
  const interactPrompt = createInteractPrompt(canvas);
  const timeVignette = createTimeVignette(canvas);
  const promptPoint = new THREE.Vector3();
  let canvasRect = canvas.getBoundingClientRect();
  let promptLabel = '',
    promptBindings = null,
    promptDevice = null;

  function reset() {
    timeVignette.reset();
    interactPrompt.reset();
  }

  return {
    reset,
    /** Rebuilds the prompt label on the next update, e.g. after a stage load. */
    invalidateLabel() {
      promptBindings = null;
    },
    /** Refreshes the cached canvas rectangle after a resize. */
    measure() {
      canvasRect = canvas.getBoundingClientRect();
    },
    /**
     * @param {{ session: import('../types.js').Session, timeDirection: number,
     *   events: import('../types.js').SessionEvent[], deltaSeconds: number, instant: boolean,
     *   bindings: import('../input/bindings.js').BindingMap, inputDevice: string }} frame
     */
    update({ session, timeDirection, events, deltaSeconds, instant, bindings, inputDevice }) {
      timeVignette.update({ ...resolveTimeFeedback(session, timeDirection, events), deltaSeconds, instant });
      const target = resolveInteractPrompt(session, timeDirection, events);
      let visible = false,
        left = 0,
        top = 0;
      if (target) {
        promptPoint.set(target.x, target.h + INTERACT_PROMPT.headOffset, target.y).project(camera);
        left = canvasRect.left + ((promptPoint.x + 1) * canvasRect.width) / 2;
        top = canvasRect.top + ((1 - promptPoint.y) * canvasRect.height) / 2 + INTERACT_PROMPT.screenOffsetY;
        visible =
          promptPoint.z >= -1 &&
          promptPoint.z <= 1 &&
          left >= canvasRect.left &&
          left <= canvasRect.right &&
          top >= canvasRect.top &&
          top <= canvasRect.bottom;
      }
      if (promptBindings !== bindings || promptDevice !== inputDevice) {
        promptLabel = formatBindingText(COPY.interactPrompt, bindings, COPY.bindings, { device: inputDevice });
        promptBindings = bindings;
        promptDevice = inputDevice;
      }
      interactPrompt.update({ visible, label: promptLabel, left, top });
    },
    dispose() {
      timeVignette.dispose();
      interactPrompt.dispose();
    },
  };
}
