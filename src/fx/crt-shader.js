export const CRT_VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Static display texture only: no time uniform, jitter, rolling, or flashing.
export const CRT_FRAGMENT_SHADER = `
uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uScanlineIntensity;
uniform float uScanlinePeriod;
uniform float uVignetteStrength;
uniform float uVignetteStart;
uniform float uAberration;
uniform float uColorLevels;
uniform float uDitherStrength;
uniform float uDitherScale;
varying vec2 vUv;
float bayer4(vec2 pixel) {
  vec2 p = mod(floor(pixel), 4.0);
  mat4 bayer = mat4(0.0,8.0,2.0,10.0, 12.0,4.0,14.0,6.0,
                    3.0,11.0,1.0,9.0, 15.0,7.0,13.0,5.0);
  return bayer[int(p.y)][int(p.x)] / 16.0;
}
void main() {
  vec3 rgb = texture2D(tScene, vUv).rgb;
  if (uAberration > 0.0) {
    rgb.r = texture2D(tScene, vUv + vec2(uAberration, 0.0)).r;
    rgb.b = texture2D(tScene, vUv - vec2(uAberration, 0.0)).b;
  }
  gl_FragColor = vec4(rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 c = gl_FragColor.rgb;
  if (uColorLevels >= 2.0) {
    float levels = uColorLevels - 1.0;
    float dither = (bayer4(gl_FragCoord.xy / uDitherScale) - 0.5) * uDitherStrength;
    c = clamp(floor(c * levels + 0.5 + dither) / levels, 0.0, 1.0);
  }
  float scanline = 0.5 + 0.5 * cos(6.2831853 * gl_FragCoord.y / uScanlinePeriod);
  c *= 1.0 - uScanlineIntensity * (1.0 - scanline);
  float radius = length(vUv - 0.5) * 1.41421356;
  c *= 1.0 - uVignetteStrength * smoothstep(uVignetteStart, 1.0, radius);
  gl_FragColor = vec4(c, 1.0);
}`;
