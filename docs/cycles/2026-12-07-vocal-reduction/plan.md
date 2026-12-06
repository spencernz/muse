# Vocal Reduction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add an Off / Reduce / Remove vocal filter to native playback, controlled by one cycling button.

**Architecture:** A stateful mid/side band-pass filter (`src-tauri/src/vocals.rs`) runs on the fixed stereo 48 kHz frame inside `OutputReader` in `output.rs`. That covers every source, every output and the analysis tap. The engine stores the setting in `Playback.vocals`, persists it, and publishes it to the audio callback through an `Arc<AtomicU8>` on `OutputGraph`. The React `VocalsButton` sends `{action: "vocals", mode}`.

**Tech Stack:** Rust (rodio 0.21 `Source`, serde), React + TypeScript, lucide-react, Vitest, Cargo tests.

**Spec:** [spec.md](spec.md)

## Global Constraints

- Settings: `"off" | "reduce" | "remove"`. Strength `k`: Off = 0, Reduce = 0.5, Remove = 1.0.
- Band: high-pass 150 Hz, then low-pass 7 kHz. RBJ biquads, Q = 0.7071, sample rate 48000.
- Off output is bit-identical to the input frame.
- No locks or allocation in the audio callback for this feature.
- Saved playback without `vocals` loads as Off (`#[serde(default)]`).
- Button copy: `Vocals: Off` / `Vocals: Reduce` / `Vocals: Remove` (accessible name and `title`). Cycle order Off → Reduce → Remove → Off.
- Engine error copy for a bad setting: `Choose Off, Reduce or Remove.`
- Commit only when the user authorizes it, and only after `make typecheck` and `make lint` pass (AGENTS.md).

## Review Focus

- **Switching mid-track:** a jump in `k` from 0 to 1 must not click. Smooth `k` toward its target per sample with a time constant of about 10 ms. Test: `switching_has_no_large_step` (Task 1).
- **Hot or clipped masters near full scale:** Remove must not push samples past the input's peak by more than a small margin, and never produce NaN or infinity. Test: `full_scale_noise_stays_finite_and_bounded` (Task 1).
- **Output switch or new track while Reduce is on:** a new `OutputReader` must read the shared setting, not reset it to Off. Test: `reader_applies_shared_vocal_mode` (Task 2).
- **Old saved state from before this change:** it must still load, with Off. Test: `playback_without_vocals_loads_as_off` (Task 2).
- **Fast repeated clicks:** the button shows the engine's confirmed state from the store, not a local guess, so the label never drifts from what you hear. Test: `vocals button follows playback state` (Task 3).

---

## Steps

### Task 1: Vocal filter DSP

**Files:**
- Create: `src-tauri/src/vocals.rs` (filter and its tests in `#[cfg(test)] mod tests`)
- Modify: `src-tauri/src/lib.rs` (add `mod vocals;`)

**Interfaces:**
- Produces:
  - `#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "lowercase")] pub enum VocalMode { #[default] Off, Reduce, Remove }`
  - `impl VocalMode { pub fn strength(self) -> f32; pub fn to_u8(self) -> u8; pub fn from_u8(v: u8) -> Self; pub fn parse(s: &str) -> Option<Self> }`. `parse` accepts only `"off"`, `"reduce"` and `"remove"`. `from_u8` maps unknown values to `Off`.
  - `pub struct VocalFilter` with `pub fn new(sample_rate: f32) -> Self` and `pub fn process(&mut self, frame: [f32; 2], mode: VocalMode) -> [f32; 2]`.

- [x] **Step 1: Write failing tests.** Add a helper `rms_db(mode, left_fn, right_fn, hz) -> f32`. It runs 1 s of a sine at 48 kHz through `process`, measures RMS over the last 0.5 s, and returns the change in dB relative to the input RMS of the same window.
  - `centre_vocal_band_reduce`: centred 1 kHz (L = R = 0.5 sin) under Reduce gives a change between −7.0 and −5.0 dB.
  - `centre_vocal_band_remove`: same tone under Remove gives ≤ −20 dB.
  - `centre_bass_kept`: centred 60 Hz under Remove stays within ±1 dB.
  - `panned_tone_kept`: 1 kHz on the left only (R = 0) under Remove: the left channel stays within ±1 dB.
  - `off_is_bit_identical`: after the filter has been fed 1000 frames of Remove then 2000 frames of Off, every Off frame equals its input exactly (`assert_eq!`).
  - `switching_has_no_large_step`: centred 1 kHz at 0.5 amplitude; switch Off → Remove at frame 24000. No output sample differs from the previous one by more than 0.15 (a pure 1 kHz sine at 0.5 changes by at most about 0.066 per sample).
  - `full_scale_noise_stays_finite_and_bounded`: 2 s of seeded uniform noise in [−1, 1] per channel under Remove. All outputs are finite and `abs() <= 2.0`.
  - `mode_parsing`: `parse("reduce") == Some(Reduce)`, `parse("loud") == None`, `from_u8(to_u8(m)) == m` for all three modes, `from_u8(9) == Off`.

- [x] **Step 2: Run tests; they fail.** Run `cd src-tauri && cargo test vocals`. Expected: compile error, `VocalFilter` not found.

- [x] **Step 3: Implement `vocals.rs`.**
  - Private `Biquad` (transposed direct form II, `f32` state) with constructors `highpass(fs, f0, q)` and `lowpass(fs, f0, q)` using the RBJ cookbook coefficients.
  - `VocalFilter` holds the HP 150 Hz and LP 7000 Hz biquads (Q 0.7071) and the current smoothed `k`. Per frame:
    ```
    target = mode.strength()
    k += (target - k) * (1 - exp(-1 / (0.010 * fs)))   // coefficient precomputed in new()
    mid = (l + r) * 0.5; side = (l - r) * 0.5
    band = lp(hp(mid))                                  // always run, keeps state warm
    if target == 0 && k < 1e-4 { k = 0; return frame }  // bit-identical Off
    m2 = mid - k * band
    return [m2 + side, m2 - side]
    ```

- [x] **Step 4: Run tests; they pass.** Run `cd src-tauri && cargo test vocals`. Expected: 8 passed.

### Task 2: Engine wiring, persistence and output path

**Files:**
- Modify: `src-tauri/src/models.rs:127-150` (add `#[serde(default)] pub vocals: VocalMode` to `Playback`; default `Off`)
- Modify: `src-tauri/src/output.rs:152-300` (`OutputGraph` gains `pub vocals: Arc<AtomicU8>`; `OutputReader` gains `vocals: Arc<AtomicU8>` and `filter: VocalFilter`)
- Modify: `src-tauri/src/audio.rs` (engine init near `:137`; new `"vocals"` action beside `"volume"` near `:492`)
- Tests: `src-tauri/src/output.rs` `mod tests` (`:321`), `src-tauri/src/models.rs` tests (add a `#[cfg(test)] mod tests` if none exists)

**Interfaces:**
- Consumes: `VocalMode`, `VocalFilter::new`, `VocalFilter::process` from Task 1.
- Produces:
  - Player action `{action: "vocals", mode: "off" | "reduce" | "remove"}`, returning the updated `Playback`.
  - `Playback.vocals`, serialized as the lowercase string `vocals`.

- [x] **Step 1: Write failing tests.**
  - `playback_without_vocals_loads_as_off` (models.rs): deserialize a `Playback` JSON with no `vocals` key and assert `vocals == VocalMode::Off`. Also round-trip `Reduce`, which serializes as `"reduce"`.
  - `reader_applies_shared_vocal_mode` (output.rs): build an `OutputGraph::new()`, add a sine source to its mixer, store `VocalMode::Remove.to_u8()` in `graph.vocals`, then construct a reader the way `switch` does. Use a test helper `OutputGraph::test_reader(&self) -> OutputReader` that copies `switch`'s reader construction, so no device is needed. Pull 1 s of samples and assert the centred 1 kHz RMS is at least 20 dB below that of a reader with `Off`.
  - Existing output tests (stereo handoff, contention) still pass unchanged.

- [x] **Step 2: Run tests; they fail.** Run `cd src-tauri && cargo test`. Expected: compile errors for `vocals` and `test_reader`.

- [x] **Step 3: Implement.**
  - In `OutputReader::next`, at the `index == 0` branch, process the frame read from the mixer: `self.filter.process(frame, VocalMode::from_u8(self.vocals.load(Ordering::Relaxed)))`. Do this before `self.tap.push`, so the visualizer sees the filtered audio. Leave the silent `[0.; 2]` contention frame unfiltered.
  - In `switch`, give each new reader `self.vocals.clone()` and `VocalFilter::new(48000.)`.
  - In engine init, store `restored.vocals.to_u8()` into `graph.vocals` right after building the graph.
  - Add a `"vocals"` action: `VocalMode::parse(r.mode.as_deref().unwrap_or(""))`. On `None`, return `Err("Choose Off, Reduce or Remove.")` and leave the setting unchanged. Otherwise set `self.playback.vocals` and store it into `graph.vocals`. Do not touch the sink or stream. Persist and publish through the same path the `"volume"` action takes.

- [x] **Step 4: Run tests; they pass.** Run `cd src-tauri && cargo test`. Expected: all pass, including the new tests.

### Task 3: Vocals button

**Files:**
- Modify: `src/types.ts:87-98` (add `vocals: "off" | "reduce" | "remove"` to `Playback`)
- Modify: `src/ui/player.tsx` (add `VocalsButton`; place it after `<VolumeControl />` in `.player-side` near `:327` and after `<VolumePopover/>` in `.now-toolbar-start` near `:275`)
- Modify: test fixtures that build a full `Playback` (search `mediaControls:` in `src/**/*.test.tsx`) to include `vocals: "off"`
- Test: `src/ui/app.test.tsx`

**Interfaces:**
- Consumes: `{action: "vocals", mode}` and `playback.vocals` from Task 2, sent through `useMuse.getState().control`.
- Produces: `function VocalsButton({size}: {size: number})`. Use `size` 18 in the player bar and 22 in the Now Playing toolbar, matching neighbouring icons.

- [x] **Step 1: Write failing tests** in `app.test.tsx`, following the file's existing mock style for `control`.
  - `vocals button cycles off, reduce, remove`: with `vocals: "off"`, the button named `Vocals: Off` is present. A click calls `control` with `{action: "vocals", mode: "reduce"}`. With state `reduce`, a click sends `remove`. With state `remove`, a click sends `off`.
  - `vocals button follows playback state`: setting store `playback.vocals = "remove"` relabels the button `Vocals: Remove`, with `aria-pressed="true"` and class `active`. With `"off"`, `aria-pressed="false"`.
  - The button appears both in the player bar and in the Now Playing toolbar.

- [x] **Step 2: Run tests; they fail.** Run `npx vitest run src/ui/app.test.tsx`. Expected: FAIL, no button named `Vocals: Off`.

- [x] **Step 3: Implement `VocalsButton`.**
  - A `button.iconbtn` with `aria-label` and `title` set to `Vocals: ${Label}`, `aria-pressed={vocals !== "off"}`, and class `active` when not Off.
  - Icon: `MicOff` when Off, otherwise `MicVocal` (lucide-react).
  - On click, send the next mode in the cycle. Read the label only from the store.
  - Reuse the existing `.iconbtn.active` styles in `src/controls.css`. Add CSS only if the narrow player bar overflows (see Task 4).

- [x] **Step 4: Run tests; they pass.** Run `npm test`. Expected: all suites pass.

### Task 4: Verify, inspect and record

**Files:**
- Modify: `docs/cycles/2026-12-07-vocal-reduction/spec.md` (Status), this plan (Progress, Results)

- [x] **Step 1:** Run `cd src-tauri && cargo test`, then `npm test`, `make typecheck` and `make lint` from the repo root. All must pass.
- [ ] **Step 2: Manual listening check in the desktop app.**
  - Play a stereo track with centred vocals.
  - Cycle Off → Reduce → Remove while it plays. Vocals should drop audibly, with no click, no restart and no position jump.
  - Switch the audio output while on Reduce. Reduce should stay on.
  - Change track. The setting should stay.
  - Quit and relaunch. The setting should be restored.
  - The visualizer should still react.
- [ ] **Step 3: UI inspection per `docs/ui-rules.md`.**
  - Light and Dark, at normal and narrow width, in both the player bar and the Now Playing toolbar.
  - Tab focus is visible. Enter and Space cycle the mode. The tooltip shows.
  - Nothing overflows in the narrow player bar.
- [ ] **Step 4:** Review `git diff` for scope. The untracked `src/visualizer/retro-presets.ts` is unrelated: do not stage it. Record the results below, set spec Status to `complete` (or the actual state), and commit only if the user authorizes it.

## Validation

| Acceptance criterion | Verified by |
|---|---|
| 1 Off bit-identical | `off_is_bit_identical` |
| 2 Mid/side band math | `centre_vocal_band_reduce`, `centre_vocal_band_remove`, `panned_tone_kept` |
| 3 Synthetic dB targets, finite output | `centre_*`, `centre_bass_kept`, `panned_tone_kept`, `full_scale_noise_stays_finite_and_bounded` |
| 4 Live switch, no click or reload | `switching_has_no_large_step`; Task 4 Step 2 listening check |
| 5 Persists across track, output and restart; old state is Off | `playback_without_vocals_loads_as_off`, `reader_applies_shared_vocal_mode`; Task 4 Step 2 |
| 6 Button label, keyboard, active look, themes, widths | Task 3 Vitest tests; Task 4 Step 3 inspection |
| 7 Invalid setting rejected | Engine `"vocals"` action returns `Choose Off, Reduce or Remove.`; covered by `mode_parsing`. Optionally add an engine-level test if `Engine` is constructible in tests |

## Progress and decisions

- 2026-12-07: Spec approved by the user. Plan written.
- 2026-12-07: Tasks 1–3 implemented on branch `vocal-reduction` (uncommitted).
- Filter design changed from subtracting a cascaded band-pass to keeping the centre's LP150 + HP7k. The old design only cut deeply near 1 kHz (−5 dB at 3 kHz) and lifted 60 Hz by 1.1 dB. Spec AC2 updated.
- Spec AC3 "hard-panned tone within 1 dB" cannot be met by mid/side processing (measured −6.0 dB). Replaced by pure-side content within 1 dB and a 3 kHz ≤ −12 dB check. **Needs user confirmation.**
- A rejected `vocals` action does not pause playback (added to the engine's output-error exemption).
- The shared `OutputGraph::reader(generation)` replaces the plan's test-only helper.
- The Now Playing Vocals button sits in the toolbar end group before AirPlay / audio output. This keeps the visual-split-button cycle's start-group order. Player bar order: time, volume, vocals, output, queue.
- The final review found that Remove can overshoot full scale on hot masters (peak 1.078 on a 0 dBFS square). Fixed with a tanh soft ceiling above 0.9, applied only while Reduce or Remove is active. Off is still bypassed. Test `hot_master_never_exceeds_full_scale` went RED, then GREEN.
- 2026-12-07: The user found the slashed mic looked like mute. The button now always uses `MicVocal`, with a tint for Reduce and Remove (`.vocals-toggle.active` in `src/controls.css`) and a `.vocals-dot` for Remove. The vocals test asserts the dot appears for Remove only (RED, then GREEN).
- Deferred minors from the review:
  - subnormal floats in filter state during silence (Intel cost only);
  - `aria-pressed` alongside a stateful label is redundant;
  - Off becomes bit-identical about 125 ms after switching;
  - no engine-level test for "a rejected action does not pause";
  - `pub mod vocals` breaks the alphabetical order in `lib.rs`.

## Results

- `cd src-tauri && cargo test`: passed. 112 tests across all suites, 0 failed (11 in `vocals`, plus `reader_applies_shared_vocal_mode` and `playback_without_vocals_loads_as_off`).
- `npm test`: passed, 156/156. Includes `cycles vocal reduction from the player bar and Now Playing` and the updated toolbar-order test.
- `make typecheck`: passed. `make lint`: passed.
- **Not run:** the Task 4 Step 2 listening check and the Step 3 Light/Dark, keyboard and width inspection in the desktop app. These need a person at the app with speakers.
- Known UI limit: at ≤750 px the existing CSS hides the whole player-bar side group (volume, vocals, output, queue). There, Vocals is reachable only from Now Playing.
- Not committed. The untracked `src/visualizer/retro-presets.ts` is unrelated and untouched.
