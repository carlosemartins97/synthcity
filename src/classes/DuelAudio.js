// Short synthesized cues. Levels are relative to the game's SFX mixer.
const CUES = {
  pulse: { wave: 'triangle', from: 640, to: 105, seconds: 0.22, tone: 0.24, noise: 0.12, filter: 2100 },
  impact: { wave: 'triangle', from: 1080, to: 345, seconds: 0.14, tone: 0.22, noise: 0.16, filter: 3700 },
  explosion: { wave: 'sine', from: 150, to: 38, seconds: 0.68, tone: 0.48, noise: 0.37, filter: 1750 },
  charge: { wave: 'triangle', from: 180, to: 480, seconds: 0.4, tone: 0.19 },
  enemyPulse: { wave: 'sawtooth', from: 395, to: 140, seconds: 0.18, tone: 0.11, noise: 0.07, filter: 1400 },
  damage: { wave: 'sine', from: 135, to: 44, seconds: 0.32, tone: 0.35, noise: 0.31, filter: 850 }
};

export class DuelAudio {
  constructor(game) {
    this.game = game;
    this.noise = null;
  }

  play(name, distance = 0) {
    const context = this.game.audioListener?.context;
    const distanceGain = 1 / (1 + Math.max(0, distance - 35) / 180);
    const level = this.game.getSfxGain() * Math.min(1, this.game.masterVolume) * distanceGain;
    if (this.game.settings.soundFx != 1 || context?.state !== 'running' || level <= 0) return;

    const cue = CUES[name];
    const now = context.currentTime;
    const end = now + cue.seconds;
    const oscillator = context.createOscillator();
    oscillator.type = cue.wave;
    oscillator.frequency.setValueAtTime(cue.from, now);
    oscillator.frequency.exponentialRampToValueAtTime(cue.to, name === 'explosion' ? now + 0.29 : end);
    this.playLayer(context, oscillator, oscillator, now, end, cue.tone * level);

    if (!cue.noise) return;
    if (!this.noise || this.noise.sampleRate !== context.sampleRate) {
      this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * CUES.explosion.seconds), context.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    }
    const noise = context.createBufferSource();
    noise.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.frequency.setValueAtTime(cue.filter, now);
    filter.frequency.exponentialRampToValueAtTime(cue.filter * 0.32, end);
    noise.connect(filter);
    this.playLayer(context, noise, filter, now, end, cue.noise * level);
  }

  playLayer(context, source, output, now, end, peak) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.00001, peak * 0.005), end);
    output.connect(gain).connect(context.destination);
    source.onended = () => {
      source.disconnect();
      if (output !== source) output.disconnect();
      gain.disconnect();
    };
    source.start(now);
    source.stop(end);
  }
}
