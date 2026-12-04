/* WebGL1 shaders for the atmospheric visualizer. Loops use constant bounds, squares are written as x * x (never pow), and smoothstep edges always ascend (reversed edges are undefined in GLSL), so Metal/ANGLE cannot produce NaN or garbage. */
const noise = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
float fbm(vec2 p){ float v = 0.0, a = 0.52; mat2 m = rot(0.58); for (int i = 0; i < 4; i++) { v += a * noise(p); p = m * p * 2.02 + vec2(1.7, 9.2); a *= 0.5; } return v; }
vec2 curl(vec2 p, vec2 drift){ float e = 0.02; return vec2(fbm(p + vec2(0.0, e) + drift) - fbm(p - vec2(0.0, e) + drift), -(fbm(p + vec2(e, 0.0) + drift) - fbm(p - vec2(e, 0.0) + drift))) / (2.0 * e); }
float sampleMistFFT(sampler2D fft, float x){
  float a = texture2D(fft, vec2(clamp(x - 0.03, 0.01, 0.99), 0.5)).r;
  float b = texture2D(fft, vec2(clamp(x,        0.01, 0.99), 0.5)).r;
  float c = texture2D(fft, vec2(clamp(x + 0.03, 0.01, 0.99), 0.5)).r;
  return a * 0.25 + b * 0.50 + c * 0.25;
}`;

export const vertexShader = `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** Pass 1: advects three mist densities (deep, mid, wispy) through a curl-noise velocity field into a ping-pong framebuffer; for colour powder, kicks throw dense grainy clumps into one channel each. */
export const advectShader = `precision highp float; varying vec2 vUv;
uniform sampler2D uPrev; uniform sampler2D uFFT; uniform vec2 uRes; uniform vec2 uCenter;
uniform float uTime, uDt, uMode, uBass, uMid, uHigh, uKick, uForce, uFlow, uDecay, uSoft, uSeed, uInit;
uniform vec4 uBurst[6]; // colour powder throws: uv x, uv y, age in seconds (< 0 = unused), colour channel 0..2
${noise}
float smokeTuft(vec2 p, vec2 center, float radius, float t, float seed){
  vec2 d = p - center;
  float warp = (fbm(p * 3.8 + vec2(seed * 4.1 + uSeed * 5.0, t * 0.45)) - 0.5) * radius * 1.45;
  float dist = length(d) + warp;
  float core = exp(-(dist * dist) / (radius * radius * 0.45));
  float breakup = smoothstep(0.26, 0.82, fbm(p * 5.2 + vec2(-t * 0.35, seed * 7.3)));
  return core * (0.48 + 0.52 * breakup);
}
void main(){
  vec2 uv = vUv; float aspect = uRes.x / uRes.y; vec2 p = (uv - 0.5) * vec2(aspect, 1.0); float t = uTime;
  float bass = uBass * uForce, mid = uMid * uForce, high = uHigh * uForce, flux = uKick * uForce;

  if (uInit > 0.5) {
    float n1 = fbm(p * 2.5 + vec2(1.2 + uSeed * 4.0, 0.4));
    float n2 = fbm(p * 3.8 + vec2(4.7, 2.1 + uSeed * 3.0));
    vec2 dp = rot(0.58) * p;
    float dBand = dp.y + (n1 - 0.5) * 0.55;
    float band = exp(-(dBand * dBand) / 0.048);
    vec3 seed = vec3(
      band * smoothstep(0.26, 0.82, n1) * 0.78,
      band * smoothstep(0.36, 0.85, n2) * 0.68,
      band * smoothstep(0.48, 0.90, n2) * 0.48
    );
    gl_FragColor = vec4(seed, 1.0);
    return;
  }

  vec2 vel = vec2(0.0);
  if (uMode < 0.5) {
    vec2 drift1 = vec2(t * 0.14 + uSeed * 3.1, -t * 0.10 + uSeed * 1.7);
    vec2 drift2 = vec2(t * 0.22 + uSeed * 2.3, -t * 0.16 + uSeed * 1.1);
    vec2 bigSwirl  = curl(p * 1.55, drift1) * (0.16 + 0.62 * mid + 0.32 * bass);
    vec2 fineSwirl = curl(p * 3.50, drift2) * (0.05 + 0.34 * high);
    vec2 blastC = (uCenter - 0.5) * vec2(aspect, 1.0);
    vec2 fromC = p - blastC;
    float distC = length(fromC) + 0.001;
    vec2 dirOut = fromC / distC;
    float dRing = distC - 0.22;
    float waveEnv = exp(-(dRing * dRing) * 2.4) + 0.45 * exp(-distC * 1.8);
    vec2 bassPush = dirOut * waveEnv * (0.22 * bass + 0.95 * flux);
    vel = bigSwirl + fineSwirl + bassPush + vec2(0.07, 0.045);
  } else if (uMode > 2.5) {
    // Colour powder, thrown up like at a colour run: each throw rises as a buoyant plume that churns into billows,
    // then hangs and drifts; the air keeps a slow swirl driven by the music.
    vel = curl(p * 2.2, vec2(t * 0.08 + uSeed * 2.0, -t * 0.06)) * (0.08 + 0.30 * mid + 0.20 * high) + vec2(0.03, 0.02);
    for (int i = 0; i < 6; i++) {
      vec4 b = uBurst[i];
      if (b.z < 0.0 || b.z > 3.0) continue;
      vec2 src = (b.xy - 0.5) * vec2(aspect, 1.0) + vec2(sin(b.x * 40.0) * 0.12 * b.z, 0.62 * b.z / (1.0 + b.z));
      vec2 d = p - src; float r2 = dot(d, d);
      float reach = 0.13 + b.z * 0.26;
      float shell = exp(-r2 / (reach * reach));
      float lift = exp(-b.z * 1.1) * (0.55 + 0.5 * flux);
      vel += vec2(sin(b.x * 40.0) * 0.18, 1.0) * shell * lift + curl(p * 4.2 + b.xy * 9.0, vec2(b.z * 0.5, -b.z * 0.3)) * shell * (0.35 + 0.9 * exp(-b.z * 0.8));
    }
  } else {
    float freqX = pow(clamp(uv.x, 0.02, 0.96), 1.2) * 0.78 + 0.02;
    float localSpec = sampleMistFFT(uFFT, freqX) * uForce;
    float upSpeed = 0.14 + localSpec * 0.95 + bass * 0.25 + flux * 0.55;
    vec2 drift = vec2(t * 0.16 + uSeed * 2.7, -t * 0.12 + uSeed * 1.3);
    vec2 swirl = curl(p * 2.0, drift) * (0.16 + 0.48 * mid + 0.28 * high);
    float expand = (uv.x - 0.5) * (0.12 + 0.28 * bass) * uv.y;
    vel = vec2(swirl.x + expand, upSpeed + swirl.y * 0.45);
  }

  vec2 uvVel = (vel * vec2(1.0 / aspect, 1.0)) * uDt * (0.52 * uFlow);
  float maxStep = 0.036;
  float stepLen = length(uvVel);
  if (stepLen > maxStep) uvVel *= (maxStep / stepLen);

  vec2 prevUv = uv - uvVel;
  float inBounds = step(0.002, prevUv.x) * step(prevUv.x, 0.998) * step(0.002, prevUv.y) * step(prevUv.y, 0.998);
  vec3 prev = texture2D(uPrev, clamp(prevUv, 0.001, 0.999)).rgb * inBounds;
  vec3 m = max(prev * uDecay - vec3(0.0024), 0.0);

  vec3 e = vec3(0.0);
  float wScale = mix(0.82, 1.35, uSoft);
  float k = clamp(uDt * 60.0, 0.25, 2.0);
  if (uMode < 0.5) {
    vec2 c1 = vec2(sin(t * 0.42 + uSeed) * 0.48, cos(t * 0.33) * 0.28);
    vec2 c2 = vec2(cos(t * 0.36 + 2.1) * 0.52, sin(t * 0.47 + 1.1) * 0.30);
    vec2 c3 = vec2(sin(t * 0.55 + 4.2) * 0.36, cos(t * 0.51 + 2.7) * 0.24);
    e.r += smokeTuft(p, c1, 0.14 * wScale, t, 1.0) * (0.26 + 0.16 * min(bass, 1.5));
    e.g += smokeTuft(p, c2, 0.12 * wScale, t, 2.0) * (0.24 + 0.16 * min(mid, 1.5));
    e.b += smokeTuft(p, c3, 0.095 * wScale, t, 3.0) * (0.22 + 0.16 * min(high, 1.5));
    vec2 dp = rot(0.58) * p;
    float nLine = fbm(vec2(dp.x * 2.2 - t * 0.22, dp.y * 2.4 + t * 0.12));
    float dLine = abs(dp.y + (nLine - 0.5) * 0.55);
    float wisp = exp(-(dLine * dLine) / (0.0055 * wScale)) * smoothstep(0.45, 0.85, nLine);
    e.r += wisp * 0.15;
    e.g += wisp * 0.13;
  } else if (uMode > 2.5) {
    for (int i = 0; i < 6; i++) {
      vec4 b = uBurst[i];
      if (b.z < 0.0 || b.z > 0.45) continue;   // released over ~0.45 s from a rising point, so it trails a plume
      vec2 src = (b.xy - 0.5) * vec2(aspect, 1.0) + vec2(sin(b.x * 40.0) * 0.12 * b.z, 0.62 * b.z / (1.0 + b.z));
      vec2 d = p - src;
      float rad = 0.08 + b.z * 0.18;
      float n = fbm(p * 7.5 + b.xy * 13.0 + vec2(b.z * 2.0, 0.0));
      float dist = length(d * vec2(1.0, 0.8)) + (n - 0.5) * rad * 1.5;
      float clumps = smoothstep(0.36, 0.72, fbm(p * 13.0 + b.xy * 5.0 + vec2(0.0, b.z * 2.0)));
      float puff = (1.0 - smoothstep(rad * 0.25, rad, dist)) * (0.35 + 0.65 * clumps) * (1.0 - b.z / 0.45);
      vec3 channel = b.w < 0.5 ? vec3(1.0, 0.0, 0.0) : (b.w < 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
      e += channel * puff * 0.5;
    }
  } else {
    float freqX = pow(clamp(uv.x, 0.02, 0.96), 1.2) * 0.78 + 0.02;
    float spec = sampleMistFFT(uFFT, freqX);
    float dyB = max(uv.y - 0.06, 0.0);
    float bottomBand = exp(-(dyB * dyB) / (0.007 * wScale));
    float nSmoke = fbm(vec2(uv.x * 7.5 + uSeed, t * 0.55));
    float nFine  = fbm(vec2(uv.x * 13.0 + 3.1, -t * 0.7));
    float plumeMask = smoothstep(0.30, 0.78, nSmoke) * bottomBand;
    e.r = plumeMask * (0.34 + 0.25 * spec);
    e.g = plumeMask * smoothstep(0.30, 0.80, nFine) * (0.26 + 0.34 * spec);
    e.b = plumeMask * smoothstep(0.44, 0.85, nFine) * (0.16 + 0.36 * spec);
  }
  e *= k;
  gl_FragColor = vec4(clamp(m + e * (1.0 - m * 0.92), 0.0, 1.0), 1.0);
}`;

/** Pass 2: maps mist densities onto the palette with ridge lighting (fog), or draws the kaleido prism directly; adds vignette and dither. */
export const displayShader = `precision highp float; varying vec2 vUv;
uniform sampler2D uMist; uniform sampler2D uFFT; uniform vec2 uRes; uniform vec2 uTexel;
uniform float uMode, uSoft, uTime, uPhase, uSeed, uGain, uBass, uMid, uHigh;
uniform vec3 uColA, uColB, uColC, uColD;
${noise}
void main(){
  vec2 uv = vUv;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  vec3 bg = vec3(0.014, 0.016, 0.036) + uColA * 0.04;
  vec3 col = bg;

  if (uMode < 1.5 || uMode > 2.5) {
    vec2 px = uTexel * mix(0.6, 2.2, uSoft);
    vec3 mCenter = texture2D(uMist, uv).rgb;
    vec3 mBlur = (
      texture2D(uMist, clamp(uv + vec2( px.x,  px.y), 0.001, 0.999)).rgb +
      texture2D(uMist, clamp(uv + vec2(-px.x,  px.y), 0.001, 0.999)).rgb +
      texture2D(uMist, clamp(uv + vec2( px.x, -px.y), 0.001, 0.999)).rgb +
      texture2D(uMist, clamp(uv + vec2(-px.x, -px.y), 0.001, 0.999)).rgb
    ) * 0.25;
    vec3 m = mix(mCenter, mBlur, uSoft * 0.55);

    vec2 gStep = uTexel * 2.4;
    vec3 mR = texture2D(uMist, clamp(uv + vec2( gStep.x, 0.0), 0.001, 0.999)).rgb;
    vec3 mL = texture2D(uMist, clamp(uv + vec2(-gStep.x, 0.0), 0.001, 0.999)).rgb;
    vec3 mU = texture2D(uMist, clamp(uv + vec2(0.0,  gStep.y), 0.001, 0.999)).rgb;
    vec3 mD = texture2D(uMist, clamp(uv + vec2(0.0, -gStep.y), 0.001, 0.999)).rgb;

    float dC = m.r * 0.5 + m.g * 0.35 + m.b * 0.25;
    float gx = ((mR.r - mL.r) + (mR.g - mL.g)) * 0.5;
    float gy = ((mU.r - mD.r) + (mU.g - mD.g)) * 0.5;
    float lightDot = clamp((-gx * 0.7 + gy * 0.7) * 4.5, -0.35, 0.65);

    col = mix(bg,  uColA, smoothstep(0.04, 0.85, m.r) * 0.86);
    col = mix(col, uColB, smoothstep(0.06, 0.82, m.g) * 0.84);
    col = mix(col, uColC, smoothstep(0.10, 0.80, m.b) * 0.74);
    float crest = smoothstep(0.55, 0.95, m.b * 0.65 + m.g * 0.45);
    col = mix(col, uColD, crest * 0.32);
    col *= (1.0 + lightDot * 0.55 * smoothstep(0.05, 0.35, dC));
    if (uMode > 2.5) {
      // powder: fine static grain and denser, more saturated clumps
      float grain = hash(floor(gl_FragCoord.xy * 0.7));
      col *= 0.86 + 0.28 * grain * smoothstep(0.02, 0.40, dC);
      col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 1.18);
    }
  } else {
    float folds = 5.0 + floor(fract(uSeed * 1.37) * 3.0);
    float r = length(p);
    float ang = atan(p.y, p.x) + uPhase * 0.14;
    float sector = 6.2831853 / folds;
    ang = mod(ang, sector);
    ang = abs(ang - sector * 0.5);

    float spec = sampleMistFFT(uFFT, clamp(r * 0.85 + 0.02, 0.02, 0.92)) * uGain;
    vec2 kp = vec2(cos(ang), sin(ang)) * (r * (1.85 - min(0.42, uBass * 0.22 * uGain)));

    vec2 w1 = vec2(
      fbm(kp + vec2(uPhase * 0.18 + uSeed * 3.0, -uTime * 0.12)),
      fbm(kp + vec2(-uTime * 0.14 + 2.4, uPhase * 0.16 + uSeed * 2.1))
    );
    vec2 w2 = vec2(
      fbm(kp * 1.35 + (1.6 + 0.65 * uMid * uGain) * w1 + vec2(spec * 0.45, uSeed)),
      fbm(kp * 1.35 + (1.6 + 0.65 * uMid * uGain) * w1 + vec2(4.1, -uPhase * 0.15))
    );

    float f1 = fbm(kp * 1.2 + 1.5 * w2);
    float f2 = fbm(kp * 2.3 - 1.4 * w1 + vec2(uPhase * 0.12, uHigh * 0.4 * uGain));

    float edgeSharp = mix(1.0, 0.35, uSoft);
    float bandA = smoothstep(0.18, 0.82, sin((f1 * 5.2 + uPhase * 0.35) * 1.6) * 0.5 + 0.5);
    float bandB = smoothstep(0.22, 0.80, cos((f2 * 4.6 - uPhase * 0.28 + spec * 1.4) * 1.5) * 0.5 + 0.5);

    vec3 mix1 = mix(uColA, uColB, bandA);
    vec3 mix2 = mix(uColC, uColD, bandB);
    col = mix(mix1, mix2, smoothstep(0.25, 0.78, f1 * 0.6 + f2 * 0.4));

    float valley = smoothstep(0.22, 0.62, f1 * 0.55 + f2 * 0.45 + spec * 0.18);
    col = mix(vec3(0.015, 0.015, 0.032), col, mix(0.25, 1.0, valley));

    float ribbonCrest = exp(-abs(f1 - 0.55) * (18.0 * edgeSharp + 4.0)) * (0.25 + 0.35 * min(uHigh * uGain, 1.2));
    col += mix(uColC, uColD, 0.5) * ribbonCrest * 0.55;
  }

  float vig = 1.0 - dot(p * 0.54, p * 0.54);
  col *= clamp(vig + 0.28, 0.38, 1.05);
  col += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
