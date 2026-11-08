import backgroundUrl from '../assets/menu-background.png';
import { MENU_ATMOSPHERE } from '../config.js';

/** Image backdrop with cosmetic wind and restrained pointer parallax. */
export function createMenuBackground(canvas) {
  const config = MENU_ATMOSPHERE;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const image = document.createElement('img');
  image.className = 'menu-background';
  image.src = backgroundUrl;
  image.alt = '';
  image.draggable = false;
  image.style.setProperty('--menu-overscan', `${config.overscanPixels}px`);
  const leaves = document.createElement('div');
  leaves.className = 'menu-leaves';
  leaves.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < config.leafCount; index++) {
    const leaf = document.createElement('span');
    leaf.className = 'menu-leaf';
    const blade = document.createElement('span');
    blade.className = 'menu-leaf-blade';
    leaf.append(blade);
    const variation = ((index * 73 + 19) % 101) / 101;
    const seconds = config.leafMinSeconds + variation * (config.leafMaxSeconds - config.leafMinSeconds);
    leaf.style.left = `${-22 + ((index * 41) % 119)}vw`;
    leaf.style.setProperty(
      '--leaf-size',
      `${config.leafMinSize + variation * (config.leafMaxSize - config.leafMinSize)}px`,
    );
    leaf.style.setProperty('--leaf-color', config.leafColors[index % config.leafColors.length]);
    leaf.style.setProperty('--leaf-seconds', `${seconds}s`);
    leaf.style.setProperty('--leaf-delay', `${-seconds * ((index * 0.618) % 1)}s`);
    leaf.style.setProperty('--leaf-drift', `${18 + variation * 24}vw`);
    leaf.style.setProperty('--leaf-turn', `${120 + variation * 240}deg`);
    leaves.append(leaf);
  }
  canvas.style.display = 'none';
  canvas.after(image, leaves);
  let visible = true;
  let frame = null;
  let previousTime = null;
  let x = 0,
    y = 0,
    targetX = 0,
    targetY = 0;
  const canMove = () => visible && !document.hidden && !reducedMotion.matches;
  function reset() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previousTime = null;
    x = y = targetX = targetY = 0;
    image.style.removeProperty('transform');
  }
  function update(time) {
    frame = null;
    if (!canMove()) return;
    const seconds = previousTime === null ? 1 / 60 : Math.min((time - previousTime) / 1000, 0.05);
    previousTime = time;
    const blend = 1 - Math.exp(-config.parallaxEase * seconds);
    x += (targetX - x) * blend;
    y += (targetY - y) * blend;
    const settled = Math.abs(targetX - x) + Math.abs(targetY - y) < config.settlePixels;
    if (settled) {
      x = targetX;
      y = targetY;
    }
    image.style.transform = `translate3d(${x.toFixed(3)}px, ${y.toFixed(3)}px, 0)`;
    if (!settled) frame = requestAnimationFrame(update);
    else previousTime = null;
  }
  function schedule() {
    if (canMove() && frame === null) frame = requestAnimationFrame(update);
  }
  function pointerMove(event) {
    if (event.pointerType !== 'mouse' || !canMove()) return;
    targetX = (Math.max(0, Math.min(event.clientX / window.innerWidth, 1)) * 2 - 1) * -config.parallaxPixels;
    targetY = (Math.max(0, Math.min(event.clientY / window.innerHeight, 1)) * 2 - 1) * -config.parallaxPixels;
    schedule();
  }
  function recenter() {
    targetX = targetY = 0;
    schedule();
  }
  function pointerOut(event) {
    if (event.relatedTarget === null) recenter();
  }
  function syncMotion() {
    leaves.classList.toggle('is-paused', document.hidden);
    leaves.hidden = !visible || reducedMotion.matches;
    if (!canMove()) reset();
  }
  window.addEventListener('pointermove', pointerMove, { passive: true });
  window.addEventListener('pointerout', pointerOut);
  window.addEventListener('blur', recenter);
  window.addEventListener('resize', recenter);
  document.addEventListener('visibilitychange', syncMotion);
  reducedMotion.addEventListener('change', syncMotion);
  syncMotion();
  return {
    setVisible(nextVisible) {
      if (nextVisible === visible) return;
      visible = nextVisible;
      image.hidden = !visible;
      canvas.style.display = visible ? 'none' : '';
      syncMotion();
    },
    dispose() {
      reset();
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('pointerout', pointerOut);
      window.removeEventListener('blur', recenter);
      window.removeEventListener('resize', recenter);
      document.removeEventListener('visibilitychange', syncMotion);
      reducedMotion.removeEventListener('change', syncMotion);
      leaves.remove();
      image.remove();
      canvas.style.removeProperty('display');
    },
  };
}
