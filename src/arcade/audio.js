import { ANNOUNCER_CLIPS, announcerFor } from "./announcer.js";

// Small procedural sound bank. All sources use the same mute bus and limiter.
export function instrument() {
  let ctx,
    master,
    limiter,
    noise,
    currentAnnouncement,
    announcerEnabled = false,
    muted = false,
    paused = false;
  const active = new Set(),
    last = new Map(),
    announcerBuffers = new Map(),
    announcerLoads = new Map();

  function loadAnnouncerClip(clip) {
    if (!ctx) return Promise.resolve(null);
    if (announcerBuffers.has(clip.key)) {
      return Promise.resolve(announcerBuffers.get(clip.key));
    }
    if (announcerLoads.has(clip.key)) return announcerLoads.get(clip.key);
    const base = import.meta.env?.BASE_URL ?? "/";
    const task = fetch(`${base}sounds/${clip.filename}`)
      .then((res) => {
        const ct = res.headers.get("content-type") || "";
        if (!res.ok || ct.includes("text/html")) return null;
        return res.arrayBuffer();
      })
      .then((bytes) => (bytes && bytes.byteLength > 0 ? ctx.decodeAudioData(bytes) : null))
      .then((decoded) => {
        if (decoded) announcerBuffers.set(clip.key, decoded);
        return decoded;
      })
      .catch(() => null);
    announcerLoads.set(clip.key, task);
    return task;
  }

  function playAnnouncementBuffer(clip, buffer) {
    if (!announcerEnabled || !buffer || !ctx || muted || paused || document.hidden) return;
    const t = ctx.currentTime;
    if (t - (last.get("announce:" + clip.key) ?? -10) < 0.85) return;
    last.set("announce:" + clip.key, t);
    if (currentAnnouncement) {
      try {
        currentAnnouncement.stop();
      } catch {}
      currentAnnouncement = null;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const env = ctx.createGain();
    // Clips are normalized to -18 LUFS; 0.50 balances them right alongside the synth SFX.
    env.gain.value = 0.5;
    src.connect(env).connect(master);
    active.add(src);
    currentAnnouncement = src;
    src.onended = () => {
      active.delete(src);
      if (currentAnnouncement === src) currentAnnouncement = null;
      src.disconnect();
      env.disconnect();
    };
    src.start(t);
  }

  function announce(factorCount) {
    if (!announcerEnabled) return;
    const clip = announcerFor(factorCount);
    if (!clip || !ctx || muted || paused || document.hidden) return;
    const buffer = announcerBuffers.get(clip.key);
    if (buffer) {
      playAnnouncementBuffer(clip, buffer);
      return;
    }
    const requestedAt = ctx.currentTime;
    loadAnnouncerClip(clip).then((decoded) => {
      if (decoded && ctx && ctx.currentTime - requestedAt < 0.45) {
        playAnnouncementBuffer(clip, decoded);
      }
    });
  }

  function setAnnouncer(enabled) {
    announcerEnabled = Boolean(enabled);
    if (!announcerEnabled && currentAnnouncement) {
      try {
        currentAnnouncement.stop();
      } catch {}
      currentAnnouncement = null;
    } else if (announcerEnabled && ctx) {
      for (const clip of ANNOUNCER_CLIPS) loadAnnouncerClip(clip);
    }
  }
  function volume() {
    if (master)
      master.gain.setTargetAtTime(
        muted || paused || document.hidden ? 0 : 0.7,
        ctx.currentTime,
        0.015,
      );
  }
  function unlock() {
    if (!window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.knee.value = 10;
      limiter.ratio.value = 9;
      master.connect(limiter).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++)
        samples[i] = Math.random() * 2 - 1;
      volume();
      document.addEventListener("visibilitychange", volume);
      if (announcerEnabled) {
        for (const clip of ANNOUNCER_CLIPS) loadAnnouncerClip(clip);
      }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  }
  function voice(
    kind,
    from,
    to,
    length,
    gain,
    pan = 0,
    delay = 0,
    attack = 0.008,
  ) {
    if (!ctx || muted || paused || document.hidden || active.size >= 64) return;
    const t = ctx.currentTime + delay;
    const hiss = kind === "noise";
    const src = hiss ? ctx.createBufferSource() : ctx.createOscillator();
    let filter, freq;
    if (hiss) {
      src.buffer = noise;
      src.loop = true;
      filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 0.85;
      src.connect(filter);
      freq = filter.frequency;
    } else {
      src.type = kind;
      freq = src.frequency;
    }
    freq.setValueAtTime(from, t);
    freq.exponentialRampToValueAtTime(to, t + length);
    const env = ctx.createGain(),
      position = ctx.createStereoPanner();
    position.pan.value = Math.max(-0.92, Math.min(0.92, pan));
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    (filter ?? src).connect(env).connect(position).connect(master);
    active.add(src);
    src.onended = () => {
      active.delete(src);
      src.disconnect();
      filter?.disconnect();
      env.disconnect();
      position.disconnect();
    };
    if (hiss) src.start(t, Math.random() * 0.8);
    else src.start(t);
    src.stop(t + length + 0.02);
  }
  function effect(key, x, count = 1) {
    if (!ctx || muted || paused || document.hidden) return;
    const t = ctx.currentTime;
    // A full factorisation can produce dozens of simultaneous fragments.
    if (t - (last.get(key) ?? -10) < (key === "approach" ? 0.8 : 0.09)) return;
    last.set(key, t);
    const pan = (x - 450) / 450;
    const play = (kind, from, to, seconds, level, delay, attack) =>
      voice(kind, from, to, seconds, level, pan, delay, attack);
    switch (key) {
      case "deploy":
        play("noise", 440, 1600, 0.2, 0.14);
        play("triangle", 210, 660, 0.29, 0.095, 0.025, 0.045);
        break;
      case "launch":
        play("sine", 120, 48, 0.24, 0.29);
        play("triangle", 270, 1350, 0.24, 0.14, 0.018);
        play("noise", 900, 4700, 0.3, 0.21, 0.04, 0.038);
        if (count >= 3) play("sawtooth", 122, 36, 0.33, 0.1);
        if (count >= 4) play("sine", 1150, 150, 0.46, 0.19, 0.04);
        break;
      case "split":
        play("sine", 145, 39 / count, 0.33 * count, 0.27);
        play("noise", 5500, 740 / count, 0.16 * count, 0.36);
        play("sine", 155, 53, 0.38, 0.24);
        if (count > 1) play("noise", 2400, 170, 0.57, 0.18, 0.09, 0.05);
        if (count >= 1.5) {
          play("sine", 92, 37, 0.82, 0.24, 0.16, 0.05);
          play("triangle", 990, 1480, 0.62, 0.08, 0.22, 0.1);
        }
        [742, 1109, 1732].forEach((hz, i) =>
          voice(
            "sine",
            hz,
            hz * 0.96,
            0.41 + i * 0.09,
            0.11,
            pan + (i - 1) * 0.26,
            i * 0.034,
          ),
        );
        break;
      case "approach":
        play("noise", 520, 2400, 1.3, 0.16, 0, 0.42);
        play("sine", 330, 255, 0.87, 0.07, 0.11, 0.23);
        break;
      case "reentry":
        play("noise", 680, 3600, 0.95, 0.22, 0, 0.2);
        [523, 659, 784, 1047].forEach((hz, i) =>
          voice(
            "sine",
            hz * 0.96,
            hz,
            0.62,
            0.12,
            pan + (i - 1.5) * 0.18,
            i * 0.082,
          ),
        );
        break;
      case "impact": {
        const weight = Math.sqrt(count);
        play("noise", 320, 75, 1.35 * weight, 0.36 * weight, 0.13, 0.08);
        play("sine", 115 / weight, 31 / weight, 0.83 * weight, 0.48 * weight);
        play("noise", 1500, 110, 0.94 * weight, 0.45 * weight, 0, 0.015);
        play("triangle", 84, 35, 0.55 * weight, 0.17 * weight, 0.085);
        break;
      }
      case "planet-loss":
        play("sine", 90, 19, 3.5, 0.48, 0, 0.08);
        play("noise", 1200, 85, 3.7, 0.42, 0, 0.06);
        play("noise", 520, 65, 3.9, 0.28, 0.18, 0.25);
        break;
    }
  }
  return {
    unlock,
    effect,
    announce,
    setAnnouncer,
    note(hz, duration = 0.17, type = "sine", gain = 0.045) {
      voice(type, hz, hz, duration, gain);
    },
    toggle() {
      muted = !muted;
      volume();
      return muted;
    },
    pause(value) {
      paused = value;
      volume();
    },
    reset() {
      for (const src of active) {
        try {
          src.stop();
        } catch {}
      }
      currentAnnouncement = null;
      last.clear();
      paused = false;
      volume();
    },
  };
}
