import { expect, it, vi } from "vitest";
import { PadControllerState } from "./pads";
import { AtmosphereRenderer } from "./renderer";
import type { AudioSignals } from "./types";

const makeSignals = (change: Partial<AudioSignals> = {}): AudioSignals => ({
  spectrum: new Float32Array(64),
  waveform: new Float32Array(128),
  rms: 0.25,
  bass: 0.2,
  mids: 0.2,
  treble: 0.2,
  transient: 0,
  onset: 0,
  live: true,
  ...change,
});

it("maps bass and treble energy to distinct pad rows and triggers tactile press, flash, and afterglow", () => {
  const pads = new PadControllerState();
  const bassSpec = new Float32Array(64);
  bassSpec[0] = 0.9;
  bassSpec[1] = 0.85;
  pads.step(1 / 60, makeSignals({ spectrum: bassSpec, bass: 0.9, mids: 0.05, treble: 0.02, transient: 1, onset: 0.85 }), 1, false);

  expect(pads.glow[0]).toBeGreaterThan(0.5);
  expect(pads.glow[0]).toBeGreaterThan(pads.glow[15] + 0.4);
  expect(pads.press[0]).toBeGreaterThan(0.5);
  expect(pads.flash[0]).toBeGreaterThan(0.5);

  const quiet = makeSignals({ spectrum: new Float32Array(64), bass: 0, mids: 0, treble: 0, rms: 0, transient: 0, onset: 0 });
  for (let i = 0; i < 8; i++) pads.step(0.016, quiet, 1, false);
  expect(pads.glow[0]).toBeGreaterThan(pads.press[0]);
  expect(pads.press[0]).toBeGreaterThan(pads.flash[0]);

  pads.reset();
  const trebleSpec = new Float32Array(64);
  for (let i = 57; i < 64; i++) trebleSpec[i] = 0.85;
  pads.step(1 / 60, makeSignals({ spectrum: trebleSpec, bass: 0.02, mids: 0.05, treble: 0.9 }), 1, false);
  expect(pads.glow[15]).toBeGreaterThan(pads.glow[0] + 0.4);
});

it("decays smoothly back to an idle resting grid when audio pauses", () => {
  const pads = new PadControllerState();
  const full = new Float32Array(64).fill(0.8);
  pads.step(0.016, makeSignals({ spectrum: full, bass: 0.8, mids: 0.8, treble: 0.8, transient: 1, onset: 1 }), 1, false);
  expect(pads.glow[0]).toBeGreaterThan(0.5);

  for (let i = 0; i < 30; i++) {
    pads.step(0.05, makeSignals({ spectrum: full, live: false }), 1, false);
  }
  expect(pads.glow[0]).toBeLessThan(0.02);
  expect(pads.press[0]).toBeLessThan(0.01);
  expect(pads.flash[0]).toBeLessThan(0.01);
});

it("keeps reduced motion calm with zero strobe flash and bounded press", () => {
  const pads = new PadControllerState();
  const spec = new Float32Array(64).fill(0.95);
  for (let i = 0; i < 10; i++) {
    pads.step(0.05, makeSignals({ spectrum: spec, bass: 1, mids: 1, treble: 1, transient: 1, onset: 1 }), 1.5, true);
  }
  for (let i = 0; i < 16; i++) {
    expect(pads.flash[i]).toBe(0);
    expect(pads.press[i]).toBeLessThanOrEqual(0.2);
    expect(pads.glow[i]).toBeGreaterThan(0.1);
    expect(pads.glow[i]).toBeLessThanOrEqual(0.65);
  }
});

it("links the pads WebGL program lazily, uploads 16-pad uniform arrays, and disposes all programs", () => {
  const floats = new Map<string, number>();
  const vectors = new Map<string, Float32Array>();
  const activeUniforms = ["uRes", "uTime", "uMotion", "uColA", "uColB", "uColC", "uColD", "uGlow[0]", "uPress[0]", "uFlash[0]"];
  let programs = 0;
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ACTIVE_UNIFORMS: 5,
    ARRAY_BUFFER: 6,
    STATIC_DRAW: 7,
    FLOAT: 8,
    TRIANGLES: 9,
    TEXTURE_2D: 10,
    TEXTURE_MIN_FILTER: 11,
    TEXTURE_MAG_FILTER: 12,
    TEXTURE_WRAP_S: 13,
    TEXTURE_WRAP_T: 14,
    LINEAR: 15,
    CLAMP_TO_EDGE: 16,
    UNPACK_ALIGNMENT: 17,
    FRAMEBUFFER: 18,
    drawingBufferWidth: 960,
    drawingBufferHeight: 960,
    createShader: () => ({}),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: () => true,
    createProgram: () => ({ id: ++programs }),
    createBuffer: () => ({}),
    createTexture: () => ({}),
    attachShader: vi.fn(),
    bindAttribLocation: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: (_: unknown, param: number) => (param === 5 ? activeUniforms.length : true),
    getActiveUniform: (_: unknown, index: number) => ({ name: activeUniforms[index] }),
    getUniformLocation: (_: unknown, name: string) => name,
    deleteShader: vi.fn(),
    useProgram: vi.fn(),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    pixelStorei: vi.fn(),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    bindFramebuffer: vi.fn(),
    isContextLost: () => false,
    viewport: vi.fn(),
    uniform2f: vi.fn(),
    uniform3f: vi.fn(),
    uniform1f: (name: string, value: number) => floats.set(name, value),
    uniform4fv: (name: string, value: Float32Array) => vectors.set(name, Float32Array.from(value)),
    drawArrays: vi.fn(),
    deleteTexture: vi.fn(),
    deleteFramebuffer: vi.fn(),
    deleteBuffer: vi.fn(),
    deleteProgram: vi.fn(),
  };

  const renderer = new AtmosphereRenderer({ getContext: () => gl } as unknown as HTMLCanvasElement);
  expect(programs).toBe(2);

  const pads = new PadControllerState();
  pads.step(0.016, makeSignals({ spectrum: new Float32Array(64).fill(0.7), bass: 0.7, transient: 1, onset: 0.9 }), 1, false);
  renderer.drawPads({
    time: 1.5,
    motion: 1,
    colours: [[0.2, 0.9, 0.8], [0.4, 0.6, 1], [0.6, 0.4, 1], [0.95, 0.45, 0.75]],
    glow: pads.glow,
    press: pads.press,
    flash: pads.flash,
  });

  expect(programs).toBe(3);
  expect(floats.get("uMotion")).toBe(1);
  expect(vectors.get("uGlow[0]")).toHaveLength(16);
  expect(vectors.get("uPress[0]")).toHaveLength(16);
  expect(vectors.get("uFlash[0]")).toHaveLength(16);
  expect(Array.from(vectors.get("uGlow[0]")!).every(Number.isFinite)).toBe(true);

  renderer.dispose();
  expect(gl.deleteProgram).toHaveBeenCalledTimes(3);
});
