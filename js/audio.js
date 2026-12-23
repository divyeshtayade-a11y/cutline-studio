/* Cutline Studio — Built-in Documentary Score, SFX, Auto-Ducking & Voiceover Engine */
(function (global) {
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicBus = null;
      this.destStream = null;
      this.droneNodes = [];
      this.customMusicEl = null;
      this.customMusicNode = null;
      this.voEl = null;
      this.voNode = null;
      this.chordTimer = null;
      this.muted = false;
      this.isPlaying = false;
      this.lastSceneIndex = -1;
      this.activeVoices = [];
      this.loadVoices();
    }

    loadVoices() {
      if (!('speechSynthesis' in window)) return;
      const update = () => {
        this.activeVoices = window.speechSynthesis.getVoices().filter((v) => v.lang && v.lang.startsWith('en'));
      };
      update();
      window.speechSynthesis.onvoiceschanged = update;
    }

    getVoices() {
      return this.activeVoices.length
        ? this.activeVoices
        : (('speechSynthesis' in window) ? window.speechSynthesis.getVoices() : []);
    }

    ensureContext() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 1;
        this.masterGain.connect(this.ctx.destination);

        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0.4;
        this.musicBus.connect(this.masterGain);

        this.destStream = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.destStream);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    getExportAudioTrack() {
      this.ensureContext();
      return this.destStream ? this.destStream.stream.getAudioTracks()[0] : null;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.05);
      }
      if (muted && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }

    setCustomMusic(url) {
      if (this.customMusicEl) {
        this.customMusicEl.pause();
        this.customMusicEl.src = '';
      }
      if (!url) {
        this.customMusicEl = null;
        this.customMusicNode = null;
        return;
      }
      const el = new Audio(url);
      el.loop = true;
      el.crossOrigin = 'anonymous';
      this.customMusicEl = el;
      this.customMusicNode = null;
    }

    setVoiceoverFile(url) {
      if (this.voEl) {
        this.voEl.pause();
        this.voEl.src = '';
      }
      if (!url) {
        this.voEl = null;
        this.voNode = null;
        return;
      }
      const el = new Audio(url);
      el.crossOrigin = 'anonymous';
      this.voEl = el;
      this.voNode = null;
    }

    hasExportableVoiceover() {
      return Boolean(this.voEl);
    }

    startScore(audioCfg) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.stopScore();
      this.isPlaying = true;

      const baseVol = Math.max(0, Math.min(1, (audioCfg.musicVol ?? 42) / 100)) * 0.55;
      this.musicBus.gain.setTargetAtTime(baseVol, ctx.currentTime, 0.08);

      if (this.customMusicEl) {
        if (!this.customMusicNode) {
          this.customMusicNode = ctx.createMediaElementSource(this.customMusicEl);
          this.customMusicNode.connect(this.musicBus);
        }
        this.customMusicEl.currentTime = 0;
        this.customMusicEl.play().catch(() => {});
        return;
      }

      if (audioCfg.mood === 'none') return;

      const moodDefs = {
        tension: { chords: [[55, 110, 130.81], [49, 98, 123.47], [43.65, 87.31, 130.81], [49, 98, 116.54]], filter: 340, wave: 'sawtooth', interval: 4200 },
        mystery: { chords: [[65.41, 130.81, 155.56, 196], [58.27, 116.54, 146.83, 174.61], [51.91, 103.83, 130.81, 155.56], [49, 98, 146.83, 196]], filter: 420, wave: 'triangle', interval: 4800 },
        nostalgia: { chords: [[65.41, 130.81, 164.81, 196], [55, 110, 130.81, 164.81], [43.65, 87.31, 130.81, 174.61], [49, 98, 123.47, 146.83]], filter: 520, wave: 'sine', interval: 4600 }
      };
      const def = moodDefs[audioCfg.mood] || moodDefs.mystery;
      let step = 0;

      const triggerChord = () => {
        if (!this.isPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        const freqs = def.chords[step % def.chords.length];
        step++;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(def.filter, now);
        filter.frequency.exponentialRampToValueAtTime(def.filter * 1.45, now + def.interval / 2000);
        filter.frequency.exponentialRampToValueAtTime(def.filter * 0.85, now + def.interval / 1000);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.18 / freqs.length, now + 0.9);
        g.gain.setValueAtTime(0.16 / freqs.length, now + def.interval / 1000 - 1.0);
        g.gain.exponentialRampToValueAtTime(0.0001, now + def.interval / 1000 + 0.4);

        filter.connect(g);
        g.connect(this.musicBus);

        freqs.forEach((f, idx) => {
          const osc = this.ctx.createOscillator();
          osc.type = idx === 0 ? 'sine' : def.wave;
          osc.frequency.value = f;
          osc.detune.value = (idx % 2 === 0 ? -4 : 4);
          osc.connect(filter);
          osc.start(now);
          osc.stop(now + def.interval / 1000 + 0.6);
          this.droneNodes.push(osc);
        });
      };

      triggerChord();
      this.chordTimer = setInterval(triggerChord, def.interval);
    }

    updateDucking(isVoiceActive, audioCfg) {
      if (!this.musicBus || !this.ctx) return;
      const base = Math.max(0, Math.min(1, (audioCfg.musicVol ?? 42) / 100)) * 0.55;
      const target = (isVoiceActive && audioCfg.ducking) ? base * 0.42 : base;
      this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }

    playTransitionSfx(enabled) {
      if (!enabled || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.7);
    }

    startVoiceoverFile(offsetSec = 0) {
      const ctx = this.ensureContext();
      if (!ctx || !this.voEl) return;
      if (!this.voNode) {
        this.voNode = ctx.createMediaElementSource(this.voEl);
        this.voNode.connect(this.masterGain);
      }
      this.voEl.currentTime = Math.max(0, offsetSec);
      this.voEl.play().catch(() => {});
    }

    speakScene(text, audioCfg) {
      if (this.muted || audioCfg.voMode !== 'tts' || !('speechSynthesis' in window) || !text) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = Math.max(0.65, Math.min(1.3, (audioCfg.ttsRate || 94) / 100));
      u.pitch = 0.94;
      if (audioCfg.voiceName) {
        const match = this.getVoices().find((v) => v.name === audioCfg.voiceName);
        if (match) u.voice = match;
      }
      window.speechSynthesis.speak(u);
    }

    stopAll() {
      this.isPlaying = false;
      this.lastSceneIndex = -1;
      this.stopScore();
      if (this.voEl) this.voEl.pause();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }

    stopScore() {
      if (this.chordTimer) {
        clearInterval(this.chordTimer);
        this.chordTimer = null;
      }
      this.droneNodes.forEach((n) => {
        try { n.stop(); } catch {}
      });
      this.droneNodes = [];
      if (this.customMusicEl) this.customMusicEl.pause();
    }
  }

  global.CutlineAudio = new AudioEngine();
})(window);
