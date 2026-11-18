import { COPY } from '../copy.js';
import { createAnnouncer } from '../announcer.js';
import { menuFor } from './menu-list.js';

/** Owns the one mounted screen, its focus memory, and the shared live region. */
export function createScreenHost({
  root,
  registry,
  api,
  setBackdrop,
  getProps = () => ({}),
  announcer: sharedAnnouncer,
  inputModality,
}) {
  const announcer = sharedAnnouncer ?? createAnnouncer(root);
  const focusMemory = new Map();
  let mounted = null;
  let lastScreen = null;
  const screenApi = { ...api, announce: announcer.say };
  function remember(event) {
    if (mounted && event.target.dataset?.focusKey) focusMemory.set(mounted.screen, event.target.dataset.focusKey);
  }
  root.addEventListener('focusin', remember);

  function unmount() {
    if (!mounted) return;
    try {
      mounted.instance.unmount();
    } catch (error) {
      console.error(error);
    }
    mounted.element.remove();
    mounted = null;
  }

  return {
    render(state) {
      const module = registry.get(state.screen);
      // Viewless screens (playing, the immunity lap) change state every frame through timers: nothing to render.
      if (!mounted && !module && lastScreen === state.screen) return;
      const props = {
        state,
        copy: COPY,
        hasView: registry.has,
        focusKey: focusMemory.get(state.screen) ?? null,
        ...getProps(),
      };
      if (mounted?.module === module && module && mounted.copy === COPY) {
        mounted.screen = state.screen;
        mounted.instance.update(props);
        return;
      }
      unmount();
      lastScreen = state.screen;
      if (module) {
        const element = document.createElement('section');
        element.className = 'screen';
        element.dataset.screen = state.screen;
        root.append(element);
        try {
          mounted = {
            screen: state.screen,
            module,
            copy: COPY,
            element,
            instance: module.mount(element, props, screenApi),
          };
        } catch (error) {
          console.error(error);
          element.remove();
          mounted = null;
        }
      }
      setBackdrop({ hudVisible: !mounted || module.presentation?.hud === 'inert', inert: Boolean(mounted) });
      if (!mounted) api.focusGame();
    },
    handleNav(nav) {
      if (!mounted || (!nav.vertical && !nav.horizontal && !nav.confirm && !nav.back)) return;
      if (mounted.instance.nav?.(nav)) return;
      if (nav.back) {
        api.dispatch({ type: 'back' });
        return;
      }
      if (nav.vertical) menuFor(mounted.element.querySelector('.menu'))?.move(nav.vertical);
      const active = document.activeElement;
      if (
        nav.confirm &&
        active instanceof HTMLButtonElement &&
        !active.disabled &&
        active.getAttribute('aria-disabled') !== 'true' &&
        mounted.element.contains(active)
      )
        active.click();
    },
    handleMenuIntent(intent, { source = 'gamepad' } = {}) {
      if (!intent.vertical && !intent.horizontal && !intent.confirm && !intent.back) return;
      inputModality?.setMode(source);
      const active = document.activeElement;
      if (
        !intent.back &&
        !intent.vertical &&
        intent.horizontal &&
        active instanceof HTMLInputElement &&
        active.type === 'range' &&
        mounted?.element.contains(active)
      ) {
        if (intent.horizontal > 0) active.stepUp();
        else active.stepDown();
        active.dispatchEvent(new Event('input', { bubbles: true }));
        active.dispatchEvent(new Event('change', { bubbles: true }));
      } else this.handleNav(intent);
    },
    announce: announcer.say,
    dispose() {
      unmount();
      if (!sharedAnnouncer) announcer.dispose();
      root.removeEventListener('focusin', remember);
    },
  };
}
