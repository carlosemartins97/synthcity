import { AudioContext as ThreeAudioContext } from 'three';
import { SPEAKERS, DEFAULT_LOCALE, getStoryLocale } from '../data/story_ep01.js';

class DialogueSystem {

  constructor(params = {}) {
    this.locale = params.locale || DEFAULT_LOCALE;
    this.onChoiceSelected = params.onChoiceSelected || null;

    this.queue = [];
    this.currentLine = null;
    this.typedChars = 0;
    this.typeTimer = 0;
    this.typeSpeed = 0.026; // seconds per character
    this.autoAdvanceTimer = 0;
    this.lineFinished = false;
    this.waitingForChoice = false;
    this.onQueueComplete = null;

    // Web Audio API voice playback + robot/radio/ethereal filters
    this.audioCtx = null;
    this.voiceCache = new Map(); // url -> AudioBuffer
    this.activeSource = null;
    this.activeGainNode = null;
    this.voicePlaying = false;
    this.voiceLoadToken = 0;
    this.bleepCounter = 0;
    this.originalRadioVolume = null;

    // DOM elements
    this.boxEl = document.getElementById('commsBox');
    this.avatarEl = document.getElementById('commsAvatar');
    this.speakerEl = document.getElementById('commsSpeaker');
    this.channelEl = document.getElementById('commsChannel');
    this.textEl = document.getElementById('commsText');
    this.choicesEl = document.getElementById('commsChoices');
    this.hintEl = document.getElementById('commsHint');
  }

  setLocale(locale) {
    this.locale = locale;
  }

  ensureAudioContext() {
    if (!this.audioCtx) {
      this.audioCtx = ThreeAudioContext.getContext();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  // Gently duck ONLY the background radio music while someone speaks on comms
  setRadioDucking(ducked) {
    if (window.game && window.game.radio && typeof window.game.radio.setDucking === 'function') {
      window.game.radio.setDucking(ducked);
    }
  }

  playBleep(freq = 360, duration = 0.035, volume = 0.035) {
    if (window.game && window.game.settings && !window.game.settings.soundFx) return;
    try {
      this.ensureAudioContext();
      if (!this.audioCtx) return;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq + (Math.random() - 0.5) * 35, this.audioCtx.currentTime);

      const voicesGain = (window.game && typeof window.game.getVoicesGain === 'function')
        ? window.game.getVoicesGain()
        : 1;
      const vol = volume * voicesGain;
      if (vol <= 0.0001) return;
      gain.gain.setValueAtTime(vol, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch (e) {
      // ignore audio autoplay restrictions
    }
  }

  playRadioClick() {
    this.playBleep(820, 0.045, 0.045);
  }

  stopVoice() {
    this.voiceLoadToken++;
    this.voicePlaying = false;
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
      } catch (e) {
        // already stopped
      }
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  async playLineVoice(line, speaker) {
    if (window.game && window.game.settings && !window.game.settings.soundFx) return;

    this.stopVoice();
    const token = this.voiceLoadToken;

    if (!line.id) {
      this.playFallbackSpeech(line.text, speaker, token);
      return;
    }

    const url = `assets/voices/${this.locale}/${line.id}.mp3`;

    try {
      this.ensureAudioContext();
      if (!this.audioCtx) return;

      let audioBuffer = this.voiceCache.get(url);
      if (!audioBuffer) {
        const res = await fetch(url);
        if (!res.ok) throw new Error('Voice file not found: ' + url);
        const arrayBuf = await res.arrayBuffer();
        audioBuffer = await this.audioCtx.decodeAudioData(arrayBuf);
        this.voiceCache.set(url, audioBuffer);
      }

      // If line changed while fetching/decoding, abort
      if (token !== this.voiceLoadToken) return;

      this.playFilteredBuffer(audioBuffer, speaker.voiceFilter || 'radio', token);
    } catch (err) {
      if (token !== this.voiceLoadToken) return;
      this.playFallbackSpeech(line.text, speaker, token);
    }
  }

  playFilteredBuffer(audioBuffer, filterType, token) {
    const ctx = this.audioCtx;
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    const voicesGain = (window.game && typeof window.game.getVoicesGain === 'function')
      ? window.game.getVoicesGain()
      : 1;
    const outputGain = ctx.createGain();
    outputGain.gain.value = 1.05 * voicesGain;
    outputGain.connect(ctx.destination);
    this.activeGainNode = outputGain;

    if (filterType === 'robot') {
      // Sleek AI / Robot voice (NORA-7): crisp highpass + short metallic comb delay + subtle shimmer
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 260;

      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.value = 2100;
      peak.Q.value = 2.4;
      peak.gain.value = 5.5;

      const combDelay = ctx.createDelay();
      combDelay.delayTime.value = 0.011; // 11ms metallic robotic resonance

      const combGain = ctx.createGain();
      combGain.gain.value = 0.42;

      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.85;

      source.connect(hp);
      hp.connect(peak);
      peak.connect(dryGain);
      dryGain.connect(outputGain);

      peak.connect(combDelay);
      combDelay.connect(combGain);
      combGain.connect(outputGain);
    } else if (filterType === 'ethereal') {
      // Ethereal AI voice (ECHO-0): radio bandpass + spatial echo delay
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1600;
      bp.Q.value = 0.7;

      const echoDelay = ctx.createDelay();
      echoDelay.delayTime.value = 0.16;

      const echoFeedback = ctx.createGain();
      echoFeedback.gain.value = 0.32;

      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.45;

      source.connect(bp);
      bp.connect(outputGain);
      bp.connect(echoDelay);
      echoDelay.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoDelay.connect(wetGain);
      wetGain.connect(outputGain);
    } else {
      // Classic cyberpunk radio comms (CONTROL, DR. VEX, LYRA): 320Hz-3300Hz bandpass + warm presence
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 320;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3300;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1400;
      mid.Q.value = 1.4;
      mid.gain.value = 3.5;

      source.connect(hp);
      hp.connect(lp);
      lp.connect(mid);
      mid.connect(outputGain);
    }

    this.activeSource = source;
    this.voicePlaying = true;
    this.setRadioDucking(true);

    source.onended = () => {
      if (token !== this.voiceLoadToken) return;
      this.voicePlaying = false;
      this.activeSource = null;
      if (this.avatarEl) this.avatarEl.classList.remove('talking');
      if (this.lineFinished && !this.waitingForChoice) {
        this.autoAdvanceTimer = 0.65;
      }
    };

    source.start(0);
  }

  applyLiveVolume() {
    if (this.activeGainNode && this.audioCtx) {
      const voicesGain = (window.game && typeof window.game.getVoicesGain === 'function')
        ? window.game.getVoicesGain()
        : 1;
      this.activeGainNode.gain.setTargetAtTime(1.05 * voicesGain, this.audioCtx.currentTime, 0.05);
    }
  }

  // Fallback to browser Web Speech API if an .mp3 isn't available (e.g. new future language)
  playFallbackSpeech(text, speaker, token) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = this.locale;
      utter.pitch = speaker.speechPitch || 1.0;
      utter.rate = speaker.speechRate || 1.05;
      const voicesGain = (window.game && typeof window.game.getVoicesGain === 'function')
        ? window.game.getVoicesGain()
        : 1;
      utter.volume = Math.min(1, voicesGain);

      this.voicePlaying = true;
      this.setRadioDucking(true);

      utter.onend = () => {
        if (token !== this.voiceLoadToken) return;
        this.voicePlaying = false;
        if (this.avatarEl) this.avatarEl.classList.remove('talking');
        if (this.lineFinished && !this.waitingForChoice) {
          this.autoAdvanceTimer = 0.65;
        }
      };

      window.speechSynthesis.speak(utter);
    } catch (e) {
      this.voicePlaying = false;
    }
  }

  enqueue(lines, onComplete = null) {
    if (!lines || lines.length === 0) {
      if (onComplete) onComplete();
      return;
    }
    for (let i = 0; i < lines.length; i++) {
      this.queue.push(lines[i]);
    }
    if (onComplete) {
      const prevCb = this.onQueueComplete;
      this.onQueueComplete = () => {
        if (prevCb) prevCb();
        onComplete();
      };
    }
    if (!this.currentLine) {
      this.nextLine();
    }
  }

  clear() {
    this.stopVoice();
    this.setRadioDucking(false);
    this.queue = [];
    this.currentLine = null;
    this.waitingForChoice = false;
    this.onQueueComplete = null;
    if (this.boxEl) this.boxEl.style.display = 'none';
  }

  hasActiveChoice() {
    return this.waitingForChoice && this.currentLine && Array.isArray(this.currentLine.choices);
  }

  isActive() {
    return this.currentLine !== null;
  }

  nextLine() {
    this.stopVoice();

    if (this.queue.length === 0) {
      this.currentLine = null;
      this.waitingForChoice = false;
      this.setRadioDucking(false);
      if (this.boxEl) this.boxEl.style.display = 'none';
      const cb = this.onQueueComplete;
      this.onQueueComplete = null;
      if (cb) cb();
      return;
    }

    this.currentLine = this.queue.shift();
    this.typedChars = 0;
    this.typeTimer = 0;
    this.lineFinished = false;
    this.waitingForChoice = false;
    this.autoAdvanceTimer = 0;
    this.bleepCounter = 0;

    const speaker = SPEAKERS[this.currentLine.speaker] || SPEAKERS.control;
    const uiStrings = getStoryLocale(this.locale).ui;

    if (this.boxEl) {
      this.boxEl.style.display = 'flex';
      this.boxEl.style.borderColor = speaker.color;
    }
    if (this.avatarEl) {
      this.avatarEl.style.borderColor = speaker.color;
      this.avatarEl.style.color = speaker.color;
      this.avatarEl.classList.add('talking');
    }
    if (this.speakerEl) {
      this.speakerEl.textContent = speaker.name;
      this.speakerEl.style.color = speaker.color;
    }
    if (this.channelEl) {
      this.channelEl.textContent = speaker.channel;
    }
    if (this.textEl) {
      this.textEl.textContent = '';
    }
    if (this.choicesEl) {
      this.choicesEl.innerHTML = '';
      this.choicesEl.style.display = 'none';
    }
    if (this.hintEl) {
      this.hintEl.textContent = uiStrings.skipHint;
    }

    this.playRadioClick();
    this.playLineVoice(this.currentLine, speaker);
  }

  renderChoices() {
    if (!this.currentLine || !this.currentLine.choices || !this.choicesEl) return;
    const uiStrings = getStoryLocale(this.locale).ui;
    this.waitingForChoice = true;
    this.choicesEl.innerHTML = '';
    this.choicesEl.style.display = 'flex';

    this.currentLine.choices.forEach((choice, idx) => {
      const div = document.createElement('div');
      div.className = 'comms-choice';
      div.textContent = `[${idx + 1}] ${choice.label}`;
      this.choicesEl.appendChild(div);
    });

    if (this.hintEl) {
      this.hintEl.textContent = uiStrings.choiceHint;
    }
  }

  selectChoice(index) {
    if (!this.hasActiveChoice()) return false;
    const choice = this.currentLine.choices[index];
    if (!choice) return false;

    this.stopVoice();
    this.playRadioClick();
    this.waitingForChoice = false;
    if (this.choicesEl) this.choicesEl.style.display = 'none';

    if (this.onChoiceSelected) {
      this.onChoiceSelected(choice);
    }

    if (choice.reply && choice.reply.length > 0) {
      this.queue = choice.reply.concat(this.queue);
    }
    this.nextLine();
    return true;
  }

  advanceOrComplete() {
    if (!this.currentLine) return;
    if (!this.lineFinished) {
      this.typedChars = this.currentLine.text.length;
      if (this.textEl) this.textEl.textContent = this.currentLine.text;
      this.onLineTypingFinished();
    } else if (!this.waitingForChoice) {
      this.nextLine();
    }
  }

  onLineTypingFinished() {
    this.lineFinished = true;
    if (!this.voicePlaying && this.avatarEl) {
      this.avatarEl.classList.remove('talking');
    }

    if (this.currentLine.choices && this.currentLine.choices.length > 0) {
      this.renderChoices();
    } else if (!this.voicePlaying) {
      const len = this.currentLine.text.length;
      this.autoAdvanceTimer = Math.min(4.8, Math.max(2.2, len * 0.038));
    }
  }

  update(delta, controller) {
    if (!this.currentLine) return;

    const dt = Math.min(delta || 0.016, 0.1);

    if (controller) {
      if (this.waitingForChoice) {
        if (controller.key_pressed_1) {
          controller.key_pressed_1 = false;
          this.selectChoice(0);
          return;
        }
        if (controller.key_pressed_2) {
          controller.key_pressed_2 = false;
          this.selectChoice(1);
          return;
        }
      } else if (controller.key_pressed_f) {
        this.advanceOrComplete();
        return;
      }
    }

    // Typewriter animation
    if (!this.lineFinished) {
      this.typeTimer += dt;
      while (this.typeTimer >= this.typeSpeed && this.typedChars < this.currentLine.text.length) {
        this.typeTimer -= this.typeSpeed;
        this.typedChars++;
      }
      if (this.textEl) {
        this.textEl.textContent = this.currentLine.text.slice(0, this.typedChars);
      }
      if (this.typedChars >= this.currentLine.text.length) {
        this.onLineTypingFinished();
      }
    } else if (!this.waitingForChoice && !this.voicePlaying) {
      this.autoAdvanceTimer -= dt;
      if (this.autoAdvanceTimer <= 0) {
        this.nextLine();
      }
    }
  }

}

export { DialogueSystem };
