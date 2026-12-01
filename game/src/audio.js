// Tiny synthesised sound effects through WebAudio. No audio files, no
// network: every blip is an oscillator shaped here, and the whole board can
// be silenced with M.

export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      const length = Math.floor(context.sampleRate * 0.25);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function noise(dur, gain, low) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !noiseBuffer) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start();
    source.stop(ctx.currentTime + dur);
  }

  return {
    shoot() { tone(760, 0.07, 'square', 0.045, 420); },
    hit() { noise(0.09, 0.09, 2400); tone(210, 0.08, 'triangle', 0.06, 90); },
    foeDown() { tone(320, 0.14, 'sawtooth', 0.07, 70); },
    hurt() { tone(140, 0.3, 'sawtooth', 0.12, 55); noise(0.2, 0.1, 900); },
    beaconHit() { tone(98, 0.25, 'sine', 0.14, 60); },
    pickup() { tone(520, 0.09, 'sine', 0.09, 780); tone(780, 0.12, 'sine', 0.07, 1180); },
    nova() { noise(0.5, 0.16, 1600); tone(180, 0.45, 'sine', 0.12, 40); },
    wave() { tone(392, 0.12, 'triangle', 0.09, 392); tone(523, 0.16, 'triangle', 0.09, 523); },
    over() { tone(330, 0.35, 'triangle', 0.1, 220); tone(220, 0.6, 'triangle', 0.1, 110); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
  };
}
