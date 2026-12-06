//! Live vocal reduction: turns down the centre (mid) channel in the vocal band while keeping
//! its bass and treble, and leaves the stereo difference (side) untouched.
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VocalMode {
    #[default]
    Off,
    Reduce,
    Remove,
}

impl VocalMode {
    /// Share of the centre vocal band that is subtracted.
    pub fn strength(self) -> f32 {
        match self {
            Self::Off => 0.,
            Self::Reduce => 0.5,
            Self::Remove => 1.,
        }
    }
    pub fn to_u8(self) -> u8 {
        self as u8
    }
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Reduce,
            2 => Self::Remove,
            _ => Self::Off,
        }
    }
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "off" => Some(Self::Off),
            "reduce" => Some(Self::Reduce),
            "remove" => Some(Self::Remove),
            _ => None,
        }
    }
}

/// RBJ cookbook biquad in transposed direct form II.
#[derive(Clone, Copy)]
struct Biquad {
    b: [f32; 3],
    a: [f32; 2],
    z: [f32; 2],
}

impl Biquad {
    fn new(fs: f32, f0: f32, q: f32, highpass: bool) -> Self {
        let w = std::f32::consts::TAU * f0 / fs;
        let (sin, cos) = w.sin_cos();
        let alpha = sin / (2. * q);
        let a0 = 1. + alpha;
        let edge = if highpass { 1. + cos } else { 1. - cos };
        let b1 = if highpass { -edge } else { edge };
        Self {
            b: [edge / 2. / a0, b1 / a0, edge / 2. / a0],
            a: [-2. * cos / a0, (1. - alpha) / a0],
            z: [0.; 2],
        }
    }
    fn highpass(fs: f32, f0: f32, q: f32) -> Self {
        Self::new(fs, f0, q, true)
    }
    fn lowpass(fs: f32, f0: f32, q: f32) -> Self {
        Self::new(fs, f0, q, false)
    }
    fn process(&mut self, x: f32) -> f32 {
        let y = self.b[0] * x + self.z[0];
        self.z[0] = self.b[1] * x - self.a[0] * y + self.z[1];
        self.z[1] = self.b[2] * x - self.a[1] * y;
        y
    }
}

const Q: f32 = std::f32::consts::FRAC_1_SQRT_2;

/// Stateful per-stream filter. Runs continuously so switching settings never starts cold.
pub struct VocalFilter {
    /// Centre content below the vocal band.
    bass: Biquad,
    /// Centre content above the vocal band.
    treble: Biquad,
    strength: f32,
    glide: f32,
}

impl VocalFilter {
    pub fn new(sample_rate: f32) -> Self {
        Self {
            bass: Biquad::lowpass(sample_rate, 150., Q),
            treble: Biquad::highpass(sample_rate, 7000., Q),
            strength: 0.,
            // About 10 ms to move between settings, so changes never click.
            glide: 1. - (-1. / (0.010 * sample_rate)).exp(),
        }
    }
    pub fn process(&mut self, frame: [f32; 2], mode: VocalMode) -> [f32; 2] {
        let target = mode.strength();
        self.strength += (target - self.strength) * self.glide;
        let mid = (frame[0] + frame[1]) * 0.5;
        let side = (frame[0] - frame[1]) * 0.5;
        // Keeping only the centre's bass and treble removes the band between them. Subtracting a
        // band-pass copy instead would only cut deeply near 1 kHz because of the filters' phase.
        let outside = self.bass.process(mid) + self.treble.process(mid);
        if target == 0. && self.strength < 1e-4 {
            self.strength = 0.;
            return frame;
        }
        let mid = mid + self.strength * (outside - mid);
        [ceiling(mid + side), ceiling(mid - side)]
    }
}

/// Removing the band reshapes peaks, so a full-scale master could overshoot by about 0.7 dB.
/// Samples above 0.9 bend smoothly toward 1.0 instead of clipping hard in the device.
fn ceiling(x: f32) -> f32 {
    const KNEE: f32 = 0.9;
    let level = x.abs();
    if level <= KNEE {
        return x;
    }
    let room = 1. - KNEE;
    x.signum() * (KNEE + room * ((level - KNEE) / room).tanh())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f32::consts::TAU;

    const FS: f32 = 48000.;

    fn db(a: f32, b: f32) -> f32 {
        20. * (a / b).log10()
    }

    /// Runs one second of a sine through the filter and returns the level change (dB) of
    /// each channel over the last half second, relative to the input.
    fn change_db(mode: VocalMode, hz: f32, left: f32, right: f32) -> [f32; 2] {
        let mut filter = VocalFilter::new(FS);
        let (mut input, mut output) = ([0f32; 2], [0f32; 2]);
        for n in 0..FS as usize {
            let s = (TAU * hz * n as f32 / FS).sin();
            let frame = [s * left, s * right];
            let out = filter.process(frame, mode);
            if n >= FS as usize / 2 {
                for c in 0..2 {
                    input[c] += frame[c] * frame[c];
                    output[c] += out[c] * out[c];
                }
            }
        }
        [0, 1].map(|c| db(output[c].sqrt(), input[c].sqrt().max(1e-12)))
    }

    #[test]
    fn centre_vocal_band_reduce() {
        let [l, r] = change_db(VocalMode::Reduce, 1000., 0.5, 0.5);
        assert!((-7.0..=-5.0).contains(&l), "left {l}");
        assert!((-7.0..=-5.0).contains(&r), "right {r}");
    }

    #[test]
    fn centre_vocal_band_remove() {
        let [l, r] = change_db(VocalMode::Remove, 1000., 0.5, 0.5);
        assert!(l <= -20. && r <= -20., "{l} {r}");
    }

    #[test]
    fn centre_bass_kept() {
        let [l, r] = change_db(VocalMode::Remove, 60., 0.5, 0.5);
        assert!(l.abs() <= 1. && r.abs() <= 1., "{l} {r}");
    }

    #[test]
    fn centre_upper_vocal_band_remove() {
        let [l, _] = change_db(VocalMode::Remove, 3000., 0.5, 0.5);
        assert!(l <= -12., "{l}");
    }

    #[test]
    fn side_content_kept() {
        let [l, r] = change_db(VocalMode::Remove, 1000., 0.5, -0.5);
        assert!(l.abs() <= 1. && r.abs() <= 1., "{l} {r}");
    }

    #[test]
    fn off_is_bit_identical() {
        let mut filter = VocalFilter::new(FS);
        let frame = |n: usize| {
            let s = (TAU * 440. * n as f32 / FS).sin() * 0.7;
            [s, s * 0.3]
        };
        for n in 0..1000 {
            filter.process(frame(n), VocalMode::Remove);
        }
        // The strength fades out first; give it time to settle, then expect exact copies.
        // About nine 10 ms time constants bring the strength below the bypass threshold.
        for n in 1000..7000 {
            filter.process(frame(n), VocalMode::Off);
        }
        for n in 7000..9000 {
            assert_eq!(filter.process(frame(n), VocalMode::Off), frame(n));
        }
    }

    #[test]
    fn switching_has_no_large_step() {
        let mut filter = VocalFilter::new(FS);
        let mut last = [0f32; 2];
        for n in 0..48000 {
            let mode = if n < 24000 { VocalMode::Off } else { VocalMode::Remove };
            let s = (TAU * 1000. * n as f32 / FS).sin() * 0.5;
            let out = filter.process([s, s], mode);
            if n > 0 {
                for c in 0..2 {
                    assert!((out[c] - last[c]).abs() <= 0.15, "step at {n}");
                }
            }
            last = out;
        }
    }

    #[test]
    fn full_scale_noise_stays_finite_and_bounded() {
        let mut filter = VocalFilter::new(FS);
        let mut seed = 0x1234_5678u32;
        let mut noise = || {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (seed >> 8) as f32 / (1u32 << 23) as f32 - 1.
        };
        for _ in 0..96000 {
            let out = filter.process([noise(), noise()], VocalMode::Remove);
            for v in out {
                assert!(v.is_finite() && v.abs() <= 1., "{v}");
            }
        }
    }

    #[test]
    fn hot_master_never_exceeds_full_scale() {
        // A brickwalled centre square wave at 0 dBFS: removing its mid band reshapes the peaks.
        for mode in [VocalMode::Reduce, VocalMode::Remove] {
            let mut filter = VocalFilter::new(FS);
            let mut peak = 0f32;
            for n in 0..48000 {
                let s = if (n / 120) % 2 == 0 { 1. } else { -1. };
                let out = filter.process([s, s], mode);
                peak = peak.max(out[0].abs()).max(out[1].abs());
            }
            assert!(peak <= 1.0, "{mode:?} peak {peak}");
        }
    }

    #[test]
    fn mode_parsing() {
        assert_eq!(VocalMode::parse("reduce"), Some(VocalMode::Reduce));
        assert_eq!(VocalMode::parse("loud"), None);
        for m in [VocalMode::Off, VocalMode::Reduce, VocalMode::Remove] {
            assert_eq!(VocalMode::from_u8(m.to_u8()), m);
        }
        assert_eq!(VocalMode::from_u8(9), VocalMode::Off);
    }
}
