export const screens = ['summitDeparture'];
export const presentation = { hud: 'hidden' };

/** The shared jump is a cinematic beat; all navigation waits for the credits. */
export function mount(_root, props, api) {
  api.announce(props.copy.ending.departureLive);
  return {
    update() {},
    nav: () => true,
    unmount() {},
  };
}
