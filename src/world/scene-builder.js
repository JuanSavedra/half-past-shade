import * as THREE from 'three';
import { resolveStageCopy } from '../ui/stage-copy.js';
import { disposeObject3D } from '../app/dispose.js';
import { createLightFieldRenderer } from '../shadow/render.js';
import { getActiveDirectional } from '../shadow/style.js';
import { createStageScenery, getStandaloneBackdrop } from './stage-scenery.js';
import { createIslandBackdrop } from './island-backdrop.js';
import { createCameraRig } from './camera-rig.js';
import { createMechanismViews } from './mechanism-views/index.js';
import { createLampLightView } from './lamp-light-view.js';
import { createDialStage } from '../ui/clock-dial.js';
import { createEndingView } from './ending-view.js';
import { createExitBeacon } from '../fx/exit-beacon.js';

function createStageBackdrop(stage) {
  if (stage.inCampaign) return createIslandBackdrop(stage.history);
  const standalone = getStandaloneBackdrop(stage.level.theme);
  return standalone ? { root: standalone(), update() {} } : createIslandBackdrop([]);
}

/**
 * Builds the presentation of one loaded stage. Everything it owns lives below `root`, which is
 * added to the scene only once fully built and removed and disposed by `dispose()`.
 * @param {import('../app/scene-manager.js').StageData} stage
 * @param {{ scene: THREE.Scene, camera: THREE.OrthographicCamera, reducedMotion: boolean, hud: ReturnType<typeof import('../ui/hud.js').createHud>, hintsPort: import('../app/stage-hints.js').HintsPort, requestHint: () => void, announce: (text:string) => void, getControls: () => object, onControlsChange: (listener:()=>void) => ()=>void }} host
 */
export function buildLevelView(
  stage,
  { scene, camera, reducedMotion, hud, hintsPort, requestHint, announce, getControls, onControlsChange },
) {
  const root = new THREE.Group();
  let scenery, backdrop, shadowRenderer, cameraRig, mechanismViews, lampLight;
  let ending = null;
  let exitBeacon = null,
    beaconExit = stage.world.exit;
  try {
    scenery = createStageScenery(stage.world);
    backdrop = createStageBackdrop(stage);
    shadowRenderer = createLightFieldRenderer({
      bounds: stage.world.bounds,
      lamps: stage.world.lamps ?? [],
      voids: stage.world.voids ?? [],
    });
    root.add(scenery.root, backdrop.root, shadowRenderer.root);
    if (beaconExit) {
      exitBeacon = createExitBeacon(beaconExit, { reducedMotion });
      root.add(exitBeacon.root);
    }
    if (stage.world.ending) {
      ending = createEndingView(stage.world.ending, { camera, reducedMotion });
      root.add(ending.root);
    }
    lampLight = createLampLightView(stage.world.lamps ?? []);
    if (lampLight) root.add(lampLight.root);
    // Views receive the prepared specs the simulation evaluates.
    const mechanismSpecs = stage.world.mechanisms?.specs ?? [];
    if (mechanismSpecs.length > 0) {
      mechanismViews = createMechanismViews(mechanismSpecs, { level: stage.level });
      root.add(mechanismViews.root);
    }
    cameraRig = createCameraRig(camera, stage.level.camera, { bounds: stage.level.bounds, reducedMotion });
    const stageCopy = resolveStageCopy(stage.levelId);
    hud.mountLevel({
      level: stage.level,
      levelId: stage.levelId,
      stageCopy,
      cameraMode: cameraRig.mode,
      dial: createDialStage(stage.level, stage.compiled),
      hintsPort,
      requestHint,
      announce,
      getControls,
      onControlsChange,
    });
  } catch (error) {
    hud.unmountLevel();
    mechanismViews?.dispose();
    shadowRenderer?.dispose();
    ending?.dispose();
    for (const part of [scenery?.root, backdrop?.root, lampLight?.root]) if (part) root.add(part);
    disposeObject3D(root);
    throw error;
  }
  scene.add(root);
  let disposed = false;

  return {
    root,
    ending,
    cameraRig,
    update(frame) {
      const { session, deltaSeconds, instant } = frame;
      const exit = frame.exit ?? stage.world.exit;
      if (exit !== beaconExit) {
        exitBeacon?.setExit(exit);
        beaconExit = exit;
      }
      exitBeacon?.update({ phase: session.phase, deltaSeconds: frame.feedbackSeconds ?? deltaSeconds, instant });
      ending?.update({ player: session.player, deltaSeconds, instant, reunionProgress: frame.reunionProgress });
      shadowRenderer.setStyle(frame.shadowStyle);
      shadowRenderer.update(session.field, getActiveDirectional(session));
      lampLight?.update(session.lamps);
      backdrop.update(session.lighting);
      scenery.update(session.player, deltaSeconds, instant);
      cameraRig.update(session.player, deltaSeconds);
      mechanismViews?.update(session, deltaSeconds, instant);
      for (const view of scenery.views) view.update?.(frame);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const view of scenery.views) view.dispose?.();
      mechanismViews?.dispose();
      shadowRenderer.dispose();
      ending?.dispose();
      hud.unmountLevel();
      disposeObject3D(root);
    },
  };
}
