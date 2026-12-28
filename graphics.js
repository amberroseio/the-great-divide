export const presets = [
  { id: 'low', label: 'Low', ratio: .9, shadow: 1024, reflection: [384, 240], interval: 85, grass: .48, flowers: .65, detail: 9 },
  { id: 'medium', label: 'Medium', ratio: 1.15, shadow: 2048, reflection: [672, 420], interval: 42, grass: .76, flowers: .82, detail: 11 },
  { id: 'high', label: 'High', ratio: 1.45, shadow: 3072, reflection: [1024, 640], interval: 0, grass: 1, flowers: 1, detail: 13 }
];

const preferenceKey = 'great-divide-graphics-v1';
const autoKey = 'great-divide-auto-graphics-v1';
const minimumScale = .70;
const names = ['auto', ...presets.map(preset => preset.id)];
const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length / 2)];

export function displayInfo(view = globalThis) {
  const touch = view.matchMedia?.('(pointer: coarse)').matches ?? false;
  const small = Math.min(view.innerWidth, view.innerHeight) < 560;
  const cores = view.navigator?.hardwareConcurrency;
  return {
    dpr: view.devicePixelRatio || 1,
    pixels: view.innerWidth * view.innerHeight * Math.min(view.devicePixelRatio || 1, 1.45) ** 2,
    start: touch ? (small || (cores && cores <= 4) ? 0 : 1) : (cores && cores <= 4 ? 1 : 2)
  };
}

export function createGraphics({ dpr, pixels, start }, storage) {
  function read(key) {
    try { return JSON.parse(storage?.getItem(key) || 'null'); }
    catch { return null; }
  }
  function write(key, value) {
    try { storage?.setItem(key, JSON.stringify(value)); }
    catch { /* Settings still work when storage is unavailable. */ }
  }

  const savedMode = read(preferenceKey);
  let mode = names.includes(savedMode) ? savedMode : 'auto';
  const saved = read(autoKey);
  const similar = saved?.pixels > 0 && pixels > 0 && Math.max(saved.pixels / pixels, pixels / saved.pixels) < 1.35;
  const initialTier = similar && presets[saved.tier] ? saved.tier : start;
  let autoTier = initialTier;
  let scale = similar && Number.isFinite(saved.scale) ? Math.min(1, Math.max(minimumScale, saved.scale)) : 1;
  let frames = [], work = [], windowMs = 0, slow = 0, fast = 0, graceMs = 1400, stableMs = 0;
  let remembered = false;
  let blockedMs = 0, trial;
  let clock = 0;
  const cap = tier => Math.min(dpr, presets[tier].ratio);

  function reset(grace = 1400) {
    frames = [];
    work = [];
    windowMs = slow = fast = stableMs = 0;
    graceMs = grace;
    remembered = false;
  }

  function select(next) {
    if (!names.includes(next) || mode === next) return false;
    mode = next;
    trial = undefined;
    write(preferenceKey, mode);
    reset();
    return true;
  }

  function sample(frameMs, drawMs) {
    if (mode !== 'auto' || !Number.isFinite(frameMs) || frameMs <= 0) return false;
    if (frameMs > 750) {
      trial = undefined;
      reset();
      return false;
    }
    clock += frameMs;
    if (trial && clock > trial.until) trial = undefined;
    if (graceMs > 0) {
      graceMs -= frameMs;
      return false;
    }
    stableMs += frameMs;
    windowMs += frameMs;
    frames.push(frameMs);
    work.push(Number.isFinite(drawMs) ? drawMs : frameMs);
    if (windowMs < 650) return false;
    const typical = median(frames), draw = median(work);
    frames = [];
    work = [];
    windowMs = 0;
    slow = typical > 23 ? slow + 1 : 0;
    fast = typical < 19 && draw < 12 ? fast + 1 : 0;
    if (slow >= 2) {
      if (trial) {
        ({ tier: autoTier, scale } = trial);
        trial = undefined;
        blockedMs = clock + 22000;
        reset();
        return true;
      }
      if (scale > minimumScale + .015) {
        scale = Math.max(minimumScale, scale - .10);
        reset(430);
        return true;
      }
      if (autoTier > 0) {
        const previous = cap(autoTier) * scale;
        autoTier--;
        scale = Math.max(minimumScale, Math.min(1, previous / cap(autoTier)));
        reset();
        return true;
      }
    } else if (fast >= 6 && clock >= blockedMs) {
      if (scale < .99) {
        trial = { tier:autoTier, scale, until:clock + 3600 };
        scale = Math.min(1, scale + .075);
        reset(430);
        return true;
      }
      if (autoTier < presets.length - 1) {
        trial = { tier:autoTier, scale, until:clock + 6500 };
        const previous = cap(autoTier);
        autoTier++;
        scale = Math.max(minimumScale, Math.min(1, previous / cap(autoTier)));
        reset(2300);
        return true;
      }
    }
    if (!remembered && stableMs >= 20000 && (slow === 0 || (autoTier === 0 && scale === minimumScale))) {
      write(autoKey, { tier: autoTier, scale, pixels });
      remembered = true;
    }
    return false;
  }

  function resize(info) {
    if (info.dpr === dpr && info.pixels === pixels) return;
    dpr = info.dpr;
    pixels = info.pixels;
    trial = undefined;
    reset();
  }

  function settings() {
    const tier = mode === 'auto' ? autoTier : presets.findIndex(preset => preset.id === mode);
    return { ...presets[tier], pixelRatio: cap(tier) * (mode === 'auto' ? scale : 1) };
  }

  return { get mode() { return mode; }, select, sample, settings, resize, hold() { trial = undefined; reset(); } };
}
