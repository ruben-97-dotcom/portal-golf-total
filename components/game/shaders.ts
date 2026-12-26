/** GLSL for banen, vannet, himmelen, trærne og nedbøren. Alle deler lys og dis, så været gjelder likt overalt. */
const LIGHT = /* glsl */ `
uniform vec3 uSun, uSunColor, uAmbient, uFog;
uniform float uSight, uWet, uSnow, uTime, uCover;
uniform sampler2D uNoise;
vec3 haze(vec3 c, vec3 world) {
  float d = length(world - cameraPosition) / uSight;
  return mix(c, uFog, 1. - exp(-d * d * 2.4 - d * .35));
}
float clouds(vec3 world) {
  float n = texture2D(uNoise, world.xz * .0011 + uTime * vec2(.0021, .0012)).g;
  float some = smoothstep(.08, .3, uCover) * (1. - smoothstep(.6, .85, uCover));
  return 1. - some * .55 * smoothstep(.5, .62, n);
}
`;
const OUT = /* glsl */ `
  #include <colorspace_fragment>
`;

export const TERRAIN_V = /* glsl */ `
uniform highp sampler2D uHeight;
uniform vec2 uGrid, uSize;
attribute vec2 tile;
attribute float drop;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vec2 cell = min(tile + position.xy, uGrid - 1.);
  float h = texelFetch(uHeight, ivec2(cell), 0).r;
  vUv = cell / (uGrid - 1.);
  vWorld = vec3((vUv.x - .5) * uSize.x, h - drop * 12., (vUv.y - .5) * uSize.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

export const TERRAIN_F = /* glsl */ `
uniform sampler2D uMap, uMask, uNormal;
varying vec3 vWorld;
varying vec2 vUv;
${LIGHT}
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  vec3 m = texture2D(uMask, vUv).rgb;
  vec2 s = (texture2D(uNormal, vUv).rg - .5) * 2.54;
  float dist = length(vWorld - cameraPosition);
  float near = 1. - smoothstep(10., 140., dist);
  float fine = texture2D(uNoise, vWorld.xz * .55).r - .5;
  float mid = texture2D(uNoise, vWorld.xz * .07).r - .5;
  float big = texture2D(uNoise, vWorld.xz * .009).g - .5;
  float fairway = smoothstep(.42, .56, m.r), green = smoothstep(.76, .86, m.r);
  float sand = smoothstep(.42, .58, m.g), road = smoothstep(.22, .34, m.b) * (1. - fairway);
  float amount = mix(mix(1.1, .42, smoothstep(.1, .25, m.r)), .3, fairway);
  amount = mix(mix(amount, .14, green), .3, max(sand, road));
  c *= 1. + amount * (fine * near * .9 + mid * .55 + big * .35);
  c = mix(c, c * vec3(1.1, 1.22, .95), green * .7);
  c = mix(c, vec3(.76, .67, .47) * (1. + fine * .25), sand);
  // Kanten på greenen og fairwayen skal kunne ses, også langt unna.
  float edge = smoothstep(.62, .72, m.r) * (1. - smoothstep(.76, .84, m.r));
  c *= 1. - edge * .12;
  vec3 n = normalize(vec3(-s.x + fine * near * .22 * amount, 1., -s.y + mid * near * .3 * amount));
  c = mix(c, c * .66, uWet * (1. - sand * .3));
  float cover = uSnow * smoothstep(-.42, .1, mid * .7 + big + n.y * .5 - .42 + uSnow * .35);
  c = mix(c, vec3(.84, .88, .93), cover * .9);
  float d = max(dot(n, uSun), 0.) * clouds(vWorld);
  c *= uAmbient * (.72 + .28 * n.y) + uSunColor * d;
  gl_FragColor = vec4(haze(c, vWorld), 1.);
  ${OUT}
}`;

export const FAR_V = /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vWorld = position;
  vN = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}`;
export const FAR_F = /* glsl */ `
uniform sampler2D uMap;
uniform float uReach;
varying vec3 vWorld;
varying vec3 vN;
${LIGHT}
void main() {
  vec3 c = texture2D(uMap, vWorld.xz / (2. * uReach) + .5).rgb;
  float mid = texture2D(uNoise, vWorld.xz * .03).r - .5;
  c *= 1. + mid * .4;
  c = mix(c, vec3(.84, .88, .93), uSnow * .7);
  c *= 1. - uWet * .25;
  c *= uAmbient + uSunColor * max(dot(normalize(vN), uSun), 0.) * clouds(vWorld);
  gl_FragColor = vec4(haze(c, vWorld), 1.);
  ${OUT}
}`;

const SKY_COLOR = /* glsl */ `
uniform vec3 uTop, uCloud;
vec3 sky(vec3 d) {
  float up = max(d.y, 0.);
  vec3 c = mix(uFog, uTop, pow(smoothstep(0., .75, up), .62));
  vec2 p = d.xz / (up + .16);
  float n = texture2D(uNoise, p * .045 + uTime * .0006).g * .62 + texture2D(uNoise, p * .15 + uTime * .001).g * .28 + texture2D(uNoise, p * .5).r * .1;
  float edge = mix(.74, .22, uCover);
  float k = smoothstep(edge, edge + .2, n) * smoothstep(.0, .16, up);
  vec3 shade = uCloud * mix(1., .8, smoothstep(edge + .1, edge + .42, n));
  return mix(c, shade, k * mix(.9, .75, uCover));
}`;

export const WATER_F = /* glsl */ `
uniform vec3 uDeep;
uniform float uWind;
varying vec3 vWorld;
varying vec3 vN;
${LIGHT}
${SKY_COLOR}
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  float calm = 1. / (1. + dist * .006);
  vec2 p = vWorld.xz;
  vec2 a = texture2D(uNoise, p * .045 + uTime * vec2(.011, .006)).rg - .5;
  vec2 b = texture2D(uNoise, p * .13 - uTime * vec2(.009, .015)).gr - .5;
  vec3 n = normalize(vec3((a + b) * (.1 + uWind * .028) * calm, 1.).xzy);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y);
  float f = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
  vec3 c = uDeep * (uAmbient * .8 + uSunColor * .35);
  c = mix(c, sky(r), clamp(f * 1.1 + .06, 0., 1.));
  c += uSunColor * pow(max(dot(r, uSun), 0.), 240.) * (1. - uCover) * 1.6;
  gl_FragColor = vec4(haze(c, vWorld), 1.);
  ${OUT}
}`;

export const SKY_V = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.);
  gl_Position = p.xyww;
}`;
export const SKY_F = /* glsl */ `
varying vec3 vDir;
${LIGHT}
${SKY_COLOR}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = sky(d);
  float s = max(dot(d, uSun), 0.);
  c += uSunColor * (pow(s, 1400.) * 2.5 + pow(s, 14.) * .16) * (1. - smoothstep(.5, .95, uCover));
  gl_FragColor = vec4(c, 1.);
  ${OUT}
}`;

/** Trærne er flate bilder som alltid snur seg mot kameraet: fire retninger og tre høyder over horisonten per art. */
export const TREE_V = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iTree;
uniform vec2 uArt[8];
uniform vec3 uFocus;
uniform float uTime, uWind;
varying vec2 vTile, vQ;
varying vec3 vWorld;
varying float vTone;
void main() {
  vec2 art = uArt[int(iTree.y + .5)];
  float s = iTree.x;
  vec3 c = iPos + vec3(0., art.x * .5 * s, 0.);
  vec3 d = cameraPosition - c;
  float away = length(d);
  d /= max(away, .001);
  // Trær mellom kameraet og ballen eller bilen viker, så man ser det man holder på med.
  vec2 line = uFocus.xz - cameraPosition.xz, q = iPos.xz - cameraPosition.xz;
  float t = clamp(dot(q, line) / max(dot(line, line), 1.), 0., 1.);
  float width = art.y * s * .5;
  s *= smoothstep(width + .3, width + 2.2, length(q - line * t));
  vec3 r = normalize(cross(vec3(0., 1., 0.), d) + vec3(1e-5, 0., 0.));
  vec3 u = cross(d, r);
  float sway = sin(uTime * 1.7 + iPos.x * .3 + iPos.z * .21) * uWind * .012 * s * max(position.y, 0.);
  vec3 w = c + (r * (position.x * iTree.w * s * art.y + sway) + u * position.y * s * art.y);
  float yaw = mod(floor((atan(-d.z, d.x) - iTree.z) / 1.5707963 + 8.5), 4.);
  float up = degrees(asin(clamp(d.y, -1., 1.)));
  float row = up < 20. ? 0. : up < 50. ? 1. : 2.;
  vTile = vec2(mod(iTree.y, 2.) * 4. + yaw, floor(iTree.y / 2.) * 3. + row);
  vQ = vec2(position.x * .5 + .5, .5 - position.y * .5);
  vTone = fract(iTree.z * 7.31);
  vWorld = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
export const TREE_F = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vTile, vQ;
varying vec3 vWorld;
varying float vTone;
${LIGHT}
void main() {
  vec4 t = texture2D(uAtlas, (floor(vTile + .5) + clamp(vQ, .01, .99)) / vec2(8., 12.));
  vec2 px = fwidth(vQ) * 112.;
  float a = t.a * (1. + max(0., log2(max(px.x, px.y))) * .28);
  a = clamp((a - .4) / max(fwidth(a), .1) + .5, 0., 1.);
  if (a < .3) discard;
  float up = 1. - vQ.y;
  vec3 c = t.rgb * (1.15 + vTone * .45);
  c = mix(c, vec3(.82, .86, .91), uSnow * smoothstep(.25, .8, up) * .55);
  c *= 1. - uWet * .22;
  c *= (uAmbient * .95 + uSunColor * .62 * clouds(vWorld)) * mix(.62, 1.12, smoothstep(.1, .85, up));
  gl_FragColor = vec4(haze(c, vWorld), a);
  ${OUT}
}`;

/** Regn og snø i en boks rundt kameraet. */
/**
 * Rutenettet på greenen. Alt løftes litt mot kameraet i dybden, så bakken ikke spiser strekene. Kulene ruller fra `position`
 * til `to`, fortere jo brattere det er.
 */
const LIFT = /* glsl */ `
vec4 lifted(vec3 p) {
  vec4 v = viewMatrix * vec4(p, 1.);
  vec4 c = projectionMatrix * v;
  vec4 n = projectionMatrix * (v + vec4(0., 0., min(.35, -v.z * .1), 0.));
  c.z = n.z / n.w * c.w;
  return c;
}`;
export const GRID_V = /* glsl */ `
attribute vec3 other;
attribute vec3 tint;
attribute float side;
uniform vec2 uSize;
varying vec3 vC;
varying float vA;
${LIFT}
void main() {
  vC = tint;
  vec4 a = lifted(position);
  vec4 b = lifted(other);
  // Streker som går bak kameraet, tegnes ikke.
  if (a.w < .4 || b.w < .4) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 along = (b.xy / b.w - a.xy / a.w) * uSize;
  vec2 n = normalize(vec2(-along.y, along.x) + 1e-5);
  // Tykkelsen i CSS-piksler: litt tynnere langt borte.
  a.xy += n * side * mix(1.15, .6, smoothstep(4., 24., a.w)) * 2. / uSize * a.w;
  gl_Position = a;
  vA = 1. - smoothstep(30., 70., a.w);
}`;
export const GRID_F = /* glsl */ `
varying vec3 vC;
varying float vA;
void main() { gl_FragColor = vec4(vC, vA * .8); }`;
export const BEAD_V = /* glsl */ `
attribute vec3 to;
attribute vec3 tint;
attribute vec2 run;
uniform float uTime, uPx;
varying vec3 vC;
varying float vA;
${LIFT}
void main() {
  float t = fract(run.x + uTime * run.y);
  vC = tint;
  gl_Position = lifted(mix(position, to, t));
  float d = gl_Position.w;
  vA = (1. - smoothstep(30., 70., d)) * smoothstep(0., .12, t) * (1. - smoothstep(.88, 1., t)) * step(.001, run.y);
  gl_PointSize = uPx * clamp(70. / d, 4., 12.);
}`;
export const BEAD_F = /* glsl */ `
varying vec3 vC;
varying float vA;
void main() {
  float r = length(gl_PointCoord - .5);
  gl_FragColor = vec4(mix(vec3(1.), vC, smoothstep(.12, .4, r)), vA * (1. - smoothstep(.4, .5, r)));
}`;
export const FALL_V = /* glsl */ `
attribute vec3 seed;
attribute float tail;
uniform float uTime, uSpeed, uLength, uSnowy;
uniform vec3 uBlow;
varying float vA;
void main() {
  vec3 box = vec3(36., 22., 36.);
  vec3 fall = vec3(uBlow.x, -uSpeed, uBlow.z);
  vec3 p = seed * box + fall * uTime * (.85 + seed.y * .3);
  p.x += uSnowy * sin(uTime * 1.3 + seed.z * 40.) * .5;
  p = mod(p - cameraPosition + box * .5, box) - box * .5 + cameraPosition;
  p -= normalize(fall) * uLength * tail;
  vec4 v = viewMatrix * vec4(p, 1.);
  vA = smoothstep(.5, 2.5, -v.z) * (1. - smoothstep(10., 18., -v.z)) * (1. - tail * .8);
  gl_Position = projectionMatrix * v;
  gl_PointSize = uSnowy * clamp(46. / -v.z, 1.5, 9.);
}`;
export const FALL_F = /* glsl */ `
uniform float uSnowy;
varying float vA;
void main() {
  float a = vA * mix(.34, .85, uSnowy);
  if (uSnowy > .5) a *= 1. - smoothstep(.25, .5, length(gl_PointCoord - .5));
  gl_FragColor = vec4(.93, .96, 1., a);
}`;
