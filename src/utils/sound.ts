const SOUND_STORAGE_KEY = 'elaab_sound_enabled';

let audioCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const saved = localStorage.getItem(SOUND_STORAGE_KEY);
  return saved === null ? true : saved === 'true';
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
  }
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.12,
  delay = 0
): void {
  if (!isSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playDiceImpact(
  delay: number,
  volume: number,
  centerFreq: number,
  bodyFreq: number
): void {
  if (!isSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;

  // 1. Crisp hard-plastic-on-cardboard clack via bandpass-filtered noise burst
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(centerFreq, now);
  filter.Q.setValueAtTime(3.2, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, now);
  noiseGain.gain.linearRampToValueAtTime(volume, now + 0.002);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);

  noiseSrc.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);

  noiseSrc.start(now);
  noiseSrc.stop(now + 0.032);

  // 2. Subtle wooden/board hollow thud
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(bodyFreq, now);
  bodyOsc.frequency.exponentialRampToValueAtTime(Math.max(55, bodyFreq * 0.55), now + 0.028);

  bodyGain.gain.setValueAtTime(0.001, now);
  bodyGain.gain.linearRampToValueAtTime(volume * 0.55, now + 0.002);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

  bodyOsc.connect(bodyGain);
  bodyGain.connect(ctx.destination);

  bodyOsc.start(now);
  bodyOsc.stop(now + 0.038);
}

export const soundFX = {
  click() {
    playTone(540, 0.055, 'triangle', 0.07);
  },
  correct() {
    playTone(523.25, 0.12, 'sine', 0.12, 0);
    playTone(659.25, 0.14, 'sine', 0.12, 0.08);
    playTone(783.99, 0.22, 'sine', 0.14, 0.16);
  },
  wrong() {
    playTone(260, 0.14, 'sawtooth', 0.08, 0);
    playTone(195, 0.24, 'sawtooth', 0.08, 0.11);
  },
  tick() {
    playTone(880, 0.04, 'sine', 0.05);
  },
  spin() {
    playTone(420, 0.045, 'triangle', 0.06);
  },
  diceRoll() {
    // Realistic tumbling & decelerating bounces of a die hitting a wooden Ludo board
    const bounces = [
      { delay: 0.0, vol: 0.24, freq: 1850, body: 145 },
      { delay: 0.055, vol: 0.21, freq: 2350, body: 165 },
      { delay: 0.115, vol: 0.2, freq: 1620, body: 130 },
      { delay: 0.185, vol: 0.18, freq: 2550, body: 175 },
      { delay: 0.27, vol: 0.15, freq: 1950, body: 140 },
      { delay: 0.37, vol: 0.12, freq: 2150, body: 150 },
      { delay: 0.49, vol: 0.09, freq: 1750, body: 125 },
      { delay: 0.62, vol: 0.06, freq: 1500, body: 115 },
    ];
    for (const b of bounces) {
      playDiceImpact(b.delay, b.vol, b.freq, b.body);
    }
  },
  hop(stepIndex = 0) {
    // Crisp distinctive wooden-pawn square-by-square step sound with subtle rising cadence
    const base = 470 + Math.min(stepIndex, 6) * 42;
    playTone(base, 0.055, 'sine', 0.11, 0);
    playTone(base * 1.5, 0.032, 'triangle', 0.07, 0.008);
    playDiceImpact(0, 0.08, 2200, 160);
  },
  pawnExitYard() {
    playTone(390, 0.07, 'triangle', 0.11, 0);
    playTone(585, 0.1, 'sine', 0.12, 0.055);
  },
  capture() {
    playDiceImpact(0, 0.22, 1600, 140);
    playTone(360, 0.08, 'triangle', 0.14, 0.02);
    playTone(540, 0.12, 'triangle', 0.14, 0.08);
    playTone(760, 0.18, 'sine', 0.13, 0.15);
  },
  dominoPlace() {
    playDiceImpact(0, 0.22, 1450, 130);
    playTone(310, 0.04, 'triangle', 0.11, 0);
  },
  dominoDraw() {
    playDiceImpact(0, 0.14, 2100, 110);
    playTone(480, 0.05, 'sine', 0.08, 0.02);
  },
  win() {
    playTone(523.25, 0.12, 'triangle', 0.13, 0);
    playTone(659.25, 0.12, 'triangle', 0.13, 0.1);
    playTone(783.99, 0.12, 'triangle', 0.13, 0.2);
    playTone(1046.5, 0.35, 'triangle', 0.15, 0.3);
  },
};
