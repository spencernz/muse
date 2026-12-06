# Vocal reduction

## Status

implementing

## Problem and outcome

Listeners want to turn the vocals down or out of the track that is playing, for example to sing along or play over it. Muse should offer this live, with no preprocessing, a model download or noticeable CPU cost. Listeners choose from three settings, Off, Reduce and Remove, which apply right away and are remembered.

## Scope

Included:

- A native vocal filter in the Rust playback path, applied to every output (system, explicit devices, AirPlay), to local and SFTP tracks, and to the visualizer's analysis tap.
- Three settings: Off (bypass, bit-identical output), Reduce (vocal band of the centre channel at 50%), Remove (vocal band of the centre channel at 0%).
- A "Vocals" control in the playback bar and the Now Playing toolbar. Each click cycles Off → Reduce → Remove → Off.
- The setting persists with the rest of the playback state and is restored on launch.

Excluded:

- Machine-learning stem separation, true vocal isolation, a strength slider, per-track or per-album settings, an EQ or any other effects.
- Detecting whether a track has vocals, or warning about mono tracks.

## Acceptance criteria

1. With Vocals set to Off, samples reaching the output are identical to those before this change.
2. With Reduce or Remove, the filter splits each stereo frame into mid `(L+R)/2` and side `(L−R)/2`. It replaces the mid with `mid′ = (1−k)·mid + k·(LP150(mid) + HP7k(mid))`, with `k` = 0.5 for Reduce and 1.0 for Remove, then rebuilds `L = mid′ + side` and `R = mid′ − side`.
3. Unit tests on synthetic signals show:
   - a centred 1 kHz tone drops by 5–7 dB under Reduce and by at least 20 dB under Remove;
   - a centred 3 kHz tone drops by at least 12 dB under Remove;
   - a centred 60 Hz tone and a pure side tone (L = −R) stay within 1 dB;
   - no output sample is NaN or infinite.
4. Changing the setting during playback takes effect within one audio buffer. It does not restart, seek or reload the track or reopen the output, and it does not audibly click. Filter state is kept when the setting changes.
5. The setting survives track changes, output switches and app restarts. Saved playback state without the field loads as Off.
6. The control is a button labelled `Vocals: Off` / `Vocals: Reduce` / `Vocals: Remove` (accessible name and tooltip). It is keyboard operable with visible focus. It looks active when the setting is not Off. It works in Light and Dark at normal and narrow window widths.
7. An invalid setting sent to the engine is rejected with an error and leaves the current setting unchanged.

## Decisions and open questions

- User chose partial, centre-channel vocal reduction over stem separation because it is cheap and live (2026-12-07).
- User chose three fixed steps (Off / Reduce 50% / Remove 100%) over a slider (2026-12-07).
- Approach call: the filter runs inside `OutputReader` in `src-tauri/src/output.rs`, on the fixed 2-channel 48 kHz frame after the mixer. One place covers every decoder format, channel count, output route and the analysis tap. Wrapping each decoder at `audio.rs:277` was rejected: it would have to handle varying sample rates and channel layouts and be rebuilt per track.
- Approach call: the setting is stored in `Playback` as `vocals: "off" | "reduce" | "remove"` (serde default `"off"`) and set with a `vocals` player action using `mode`, like `output`. The engine shares it with the output reader through an `Arc<AtomicU8>` on `OutputGraph`, so the audio callback never takes a lock for it.
- Approach call (revised during implementation, 2026-12-07): the band is removed by keeping only the centre's bass and treble, using an RBJ low-pass at 150 Hz plus a high-pass at 7 kHz (Q 0.7071) in parallel. The first design subtracted a cascaded band-pass copy. Because of the filters' phase, that cut −40 dB at 1 kHz but only about −5 dB at 3 kHz, and it lifted 60 Hz by 1.1 dB. The parallel design cuts about −12 to −28 dB across 300 Hz–3 kHz, keeps 60 Hz within 0.1 dB, and costs the same. Filters run continuously, even when Off, so switching does not start them cold. Off outputs the original frame untouched once the 10 ms glide has settled.
- User decision (2026-12-07, after a mockup): the crossed-out `MicOff` read as mute. The button always shows `MicVocal`. Reduce adds a soft background tint, and Remove adds the tint plus a small corner dot.
- Known limit (found during implementation, 2026-12-07): centre-channel processing cannot keep a hard-panned sound intact. A left-only guitar in the vocal band loses half its level on its own side under Remove (−6 dB), and an inverted copy of it appears on the other side. The original target of "hard-panned tone within 1 dB" is not achievable with this method and was replaced by "pure side content within 1 dB". Keeping panned instruments intact would need frequency-domain (STFT) centre extraction, a separate feature.
- Known limit: below 750 px window width, existing CSS hides the player-bar side group, so Vocals is reachable only from Now Playing there.
- Approach call: Reduce and Remove pass output through a soft ceiling (tanh above 0.9, max 1.0), because removing the band can push hot masters about 0.7 dB past full scale.
- Known limit: vocals are quieter, not gone. Reverb and stereo-doubled vocals remain. Centre-panned instruments in 150 Hz–7 kHz drop too. Mono tracks lose that whole band.
