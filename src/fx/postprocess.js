import * as THREE from 'three';
import { CRT, CRT_LIMITS } from '../config.js';
import { CRT_VERTEX_SHADER, CRT_FRAGMENT_SHADER } from './crt-shader.js';

/** One optional pass. Off uses the original renderer directly and owns no GPU resources.
 * @param {THREE.WebGLRenderer} renderer @param {import('../config/crt.js').CrtConfig} [params]
 */
export function createPostprocess(renderer, params = CRT) {
  const clamp = (value, min, max, fallback) =>
    THREE.MathUtils.clamp(Number.isFinite(value) ? value : fallback, min, max);
  const config = {
    resolutionScale: clamp(params.resolutionScale, CRT_LIMITS.minResolutionScale, 1, CRT.resolutionScale),
    samples: Math.floor(clamp(params.samples, 0, renderer.capabilities.maxSamples ?? 0, CRT.samples)),
    scanlineIntensity: clamp(params.scanlineIntensity, 0, CRT_LIMITS.scanlineIntensity, CRT.scanlineIntensity),
    scanlinePeriodCss: Math.max(
      2,
      Number.isFinite(params.scanlinePeriodCss) ? params.scanlinePeriodCss : CRT.scanlinePeriodCss,
    ),
    vignetteStrength: clamp(params.vignetteStrength, 0, CRT_LIMITS.vignetteStrength, CRT.vignetteStrength),
    vignetteStart: clamp(params.vignetteStart, 0, 0.99, CRT.vignetteStart),
    aberrationPx: clamp(params.aberrationPx, 0, CRT_LIMITS.aberrationPx, CRT.aberrationPx),
    colorLevels:
      params.colorLevels === 0
        ? 0
        : Math.floor(
            Math.max(
              CRT_LIMITS.minColorLevels,
              Number.isFinite(params.colorLevels) ? params.colorLevels : CRT.colorLevels,
            ),
          ),
    ditherStrength: clamp(params.ditherStrength, 0, 1, CRT.ditherStrength),
  };
  let enabled = false,
    disposed = false;
  let width = 1,
    height = 1,
    pixelRatio = 1;
  let target = null,
    pass = null;
  const outputSize = () => ({
    x: Math.max(1, Math.floor(width * pixelRatio)),
    y: Math.max(1, Math.floor(height * pixelRatio)),
  });
  const targetSize = () => ({
    x: Math.max(1, Math.floor(width * pixelRatio * config.resolutionScale)),
    y: Math.max(1, Math.floor(height * pixelRatio * config.resolutionScale)),
  });
  function updateUniforms() {
    if (!pass) return;
    const size = outputSize(),
      uniforms = pass.material.uniforms;
    uniforms.uResolution.value.set(size.x, size.y);
    uniforms.uScanlinePeriod.value = Math.max(2, Math.round(config.scanlinePeriodCss * pixelRatio));
    uniforms.uAberration.value = config.aberrationPx / size.x;
  }
  function allocate() {
    if (target) return;
    const size = targetSize();
    const halfFloat =
      renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    target = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: true,
      samples: renderer.capabilities.isWebGL2 ? config.samples : 0,
      minFilter: config.resolutionScale < 1 ? THREE.NearestFilter : THREE.LinearFilter,
      magFilter: config.resolutionScale < 1 ? THREE.NearestFilter : THREE.LinearFilter,
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const material = new THREE.ShaderMaterial({
      name: 'Subtle CRT',
      vertexShader: CRT_VERTEX_SHADER,
      fragmentShader: CRT_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
      uniforms: {
        tScene: { value: target.texture },
        uResolution: { value: new THREE.Vector2() },
        uScanlineIntensity: { value: config.scanlineIntensity },
        uScanlinePeriod: { value: 2 },
        uVignetteStrength: { value: config.vignetteStrength },
        uVignetteStart: { value: config.vignetteStart },
        uAberration: { value: 0 },
        uColorLevels: { value: config.colorLevels },
        uDitherStrength: { value: config.ditherStrength },
        uDitherScale: { value: 1 / config.resolutionScale },
      },
    });
    const scene = new THREE.Scene(),
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const triangle = new THREE.Mesh(geometry, material);
    triangle.frustumCulled = false;
    scene.add(triangle);
    pass = { scene, camera, material, geometry };
    updateUniforms();
  }
  function release() {
    target?.dispose();
    target = null;
    pass?.geometry.dispose();
    pass?.material.dispose();
    pass = null;
  }
  return {
    render(scene, camera) {
      if (disposed) return;
      if (!enabled) {
        renderer.render(scene, camera);
        return;
      }
      allocate();
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
      renderer.render(pass.scene, pass.camera);
    },
    /** Builds every shader program `render` will need, including hidden objects, for the current target. */
    compile(scene, camera) {
      if (disposed) return;
      if (!enabled) {
        renderer.compile(scene, camera);
        return;
      }
      allocate();
      const previous = renderer.getRenderTarget();
      try {
        // Programs rendered into the pass target skip tone mapping, so compile them against that target.
        renderer.setRenderTarget(target);
        renderer.compile(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
      renderer.compile(pass.scene, pass.camera);
    },
    setSize(nextWidth, nextHeight, ratio) {
      if (disposed) return;
      width = Math.max(1, Number.isFinite(nextWidth) ? nextWidth : 1);
      height = Math.max(1, Number.isFinite(nextHeight) ? nextHeight : 1);
      pixelRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
      const size = targetSize();
      target?.setSize(size.x, size.y);
      updateUniforms();
    },
    setEnabled(next) {
      if (disposed || enabled === Boolean(next)) return;
      enabled = Boolean(next);
      if (!enabled) release();
    },
    isEnabled: () => enabled && !disposed,
    dispose() {
      if (disposed) return;
      disposed = true;
      enabled = false;
      release();
    },
  };
}
