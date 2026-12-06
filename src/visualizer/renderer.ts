import { advectShader, displayShader, padsShader, vertexShader } from "./shaders";
import { simulationSize } from "./render-quality";

export interface PadsFrame {
 time: number; motion: number;
 colours: readonly (readonly [number, number, number])[];
 glow: Float32Array; press: Float32Array; flash: Float32Array;
}

export interface RenderFrame {
 mode: 0 | 1 | 2 | 3; time: number; dt: number; bass: number; mid: number; high: number; kick: number; phase: number;
 seed: number; gain: number; decay: number; force: number; flow: number; softness: number; center: [number, number];
 colours: readonly (readonly [number, number, number])[]; fft: Uint8Array;
 /** Colour powder throws, 6 × (x, y, age, channel); age < 0 = empty. */
 bursts: Float32Array;
}
interface Program { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> }

/** Two-pass atmospheric renderer: fog advection into ping-pong framebuffers, then a display pass to the canvas. */
export class AtmosphereRenderer {
 private gl: WebGLRenderingContext; private advect: Program; private display: Program; private pads: Program | null = null; private buffer: WebGLBuffer; private fftTexture: WebGLTexture;
 private textures: WebGLTexture[] = []; private framebuffers: WebGLFramebuffer[] = []; private read = 0; private simWidth = 1; private simHeight = 1; private needsInit = true;
 constructor(private canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: "low-power", preserveDrawingBuffer: false });
  if (!gl) throw new Error("WebGL unavailable");
  this.gl = gl;
  this.advect = this.link(advectShader); this.display = this.link(displayShader);
  const buffer = gl.createBuffer(); const fft = gl.createTexture();
  if (!buffer || !fft) throw new Error("Graphics resources unavailable");
  this.buffer = buffer; this.fftTexture = fft;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  this.configure(fft);
 }
 private link(fragment: string): Program {
  const gl = this.gl; const program = gl.createProgram(); if (!program) throw new Error("Graphics resources unavailable");
  const compile = (type: number, source: string) => {
   const shader = gl.createShader(type); if (!shader) throw new Error("Shader allocation failed");
   gl.shaderSource(shader, source); gl.compileShader(shader);
   if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error("Visualizer shader unsupported");
   return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, vertexShader), frag = compile(gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vertex); gl.attachShader(program, frag); gl.bindAttribLocation(program, 0, "aPos"); gl.linkProgram(program);
  gl.deleteShader(vertex); gl.deleteShader(frag);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Visualizer linking failed");
  const uniforms: Program["uniforms"] = {}; const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) { const info = gl.getActiveUniform(program, i); if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name); }
  return { program, uniforms };
 }
 private configure(texture: WebGLTexture) {
  const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
 }
 /** Sets the canvas pixel size and rebuilds the fog simulation targets for it. */
 resize(width: number, height: number) {
  if (this.canvas.width === width && this.canvas.height === height && this.textures.length) return;
  this.canvas.width = width; this.canvas.height = height;
  const gl = this.gl; this.releaseTargets();
  const size = simulationSize(width, height); this.simWidth = size.width; this.simHeight = size.height;
  for (let i = 0; i < 2; i++) {
   const texture = gl.createTexture(), framebuffer = gl.createFramebuffer(); if (!texture || !framebuffer) throw new Error("Graphics resources unavailable");
   this.configure(texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.simWidth, this.simHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
   gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
   this.textures.push(texture); this.framebuffers.push(framebuffer);
  }
  this.clear();
 }
 /** Empties the fog and requests a fresh atmospheric seed on the next fog frame. */
 clear() {
  const gl = this.gl;
  for (const framebuffer of this.framebuffers) { gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  this.needsInit = true;
 }
 draw(f: RenderFrame) {
  const gl = this.gl; if (gl.isContextLost()) throw new Error("Graphics context lost");
  if (!this.textures.length) return;
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fftTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, f.fft.length, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, f.fft);
  if (f.mode !== 2) {   // the prism draws directly; the fog modes (smoke, mist, powder) advect first
   const { program, uniforms: u } = this.advect; gl.useProgram(program);
   gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[1 - this.read]); gl.viewport(0, 0, this.simWidth, this.simHeight);
   gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.textures[this.read]); gl.uniform1i(u.uPrev, 0); gl.uniform1i(u.uFFT, 1);
   gl.uniform2f(u.uRes, this.simWidth, this.simHeight); gl.uniform2f(u.uCenter, f.center[0], f.center[1]);
   const values: Record<string, number> = { uTime: f.time, uDt: f.dt, uMode: f.mode, uBass: f.bass, uMid: f.mid, uHigh: f.high, uKick: f.kick, uForce: f.force, uFlow: f.flow, uDecay: f.decay, uSoft: f.softness, uSeed: f.seed, uInit: this.needsInit ? 1 : 0 };
   for (const name in values) gl.uniform1f(u[name] ?? null, values[name]);
   gl.uniform4fv(u["uBurst[0]"] ?? null, f.bursts);
   gl.drawArrays(gl.TRIANGLES, 0, 6); this.read = 1 - this.read; this.needsInit = false;
  }
  const { program, uniforms: u } = this.display; gl.useProgram(program);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.textures[this.read]); gl.uniform1i(u.uMist, 0); gl.uniform1i(u.uFFT, 1);
  gl.uniform2f(u.uRes, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.uniform2f(u.uTexel, 1 / this.simWidth, 1 / this.simHeight);
  const values: Record<string, number> = { uMode: f.mode, uSoft: f.softness, uTime: f.time, uPhase: f.phase, uSeed: f.seed, uGain: f.gain, uBass: f.bass, uMid: f.mid, uHigh: f.high };
  for (const name in values) gl.uniform1f(u[name] ?? null, values[name]);
  (["uColA", "uColB", "uColC", "uColD"] as const).forEach((name, i) => gl.uniform3f(u[name] ?? null, ...f.colours[i]));
  gl.drawArrays(gl.TRIANGLES, 0, 6);
 }
 drawPads(f: PadsFrame) {
  const gl = this.gl; if (gl.isContextLost()) throw new Error("Graphics context lost");
  this.pads ??= this.link(padsShader);
  const { program, uniforms: u } = this.pads; gl.useProgram(program);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.uniform2f(u.uRes ?? null, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.uniform1f(u.uTime ?? null, f.time);
  gl.uniform1f(u.uMotion ?? null, f.motion);
  (["uColA", "uColB", "uColC", "uColD"] as const).forEach((name, i) => gl.uniform3f(u[name] ?? null, ...f.colours[i]));
  gl.uniform4fv(u["uGlow[0]"] ?? u.uGlow ?? null, f.glow);
  gl.uniform4fv(u["uPress[0]"] ?? u.uPress ?? null, f.press);
  gl.uniform4fv(u["uFlash[0]"] ?? u.uFlash ?? null, f.flash);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
 }
 private releaseTargets() {
  for (const texture of this.textures) this.gl.deleteTexture(texture);
  for (const framebuffer of this.framebuffers) this.gl.deleteFramebuffer(framebuffer);
  this.textures = []; this.framebuffers = []; this.read = 0;
 }
 dispose() {
  this.releaseTargets(); const gl = this.gl;
  gl.deleteTexture(this.fftTexture); gl.deleteBuffer(this.buffer); gl.deleteProgram(this.advect.program); gl.deleteProgram(this.display.program);
  if (this.pads) gl.deleteProgram(this.pads.program);
 }
}
