export class EngineAudition {
  constructor(player, showStatus) {
    this.player = player;
    this.showStatus = showStatus;
    this.audioPreview = null;
  }

  play(pitch) {
    this.stop();
    const engine = this.player.soundEngine;
    const sfx = window.game.getSfxGain();
    if (!engine?.buffer || sfx <= 0) {
      this.showStatus('Ative os efeitos sonoros no mixer para ouvir a prévia.');
      return;
    }

    const context = engine.context;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const end = context.currentTime + 1.5;
    source.buffer = engine.buffer;
    source.loop = true;
    source.playbackRate.value = pitch;
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(sfx * 0.7, context.currentTime + 0.12);
    gain.gain.setValueAtTime(sfx * 0.7, end - 0.18);
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain);
    gain.connect(engine.listener.getInput());
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.audioPreview === source) this.audioPreview = null;
    };
    source.start();
    source.stop(end);
    this.audioPreview = source;
  }

  stop() {
    this.audioPreview?.stop();
    this.audioPreview = null;
  }
}
