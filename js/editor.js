/* Cutline Studio — Live Cinema Canvas Renderer & Video Exporter */
(function (global) {
  class VideoEditor {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mediaCache = new Map();
      this.grainCanvas = this.createGrainPattern();
      this.currentTime = 0;
      this.isPlaying = false;
      this.isExporting = false;
      this.exportCancelled = false;
      this.rafId = null;
      this.lastFrameTs = 0;
      this.activeSceneIdx = -1;
      this.project = null;
      this.onTimeUpdate = null;
      this.onSceneChange = null;
      this.onEnded = null;
    }

    createGrainPattern() {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const g = c.getContext('2d');
      const img = g.createImageData(c.width, c.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.floor(Math.random() * 255);
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 36;
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    setProject(project) {
      this.project = project;
      this.syncCanvasSize();
      this.preloadScenes();
      this.renderAt(this.currentTime);
    }

    syncCanvasSize(heightOverride) {
      if (!this.project) return;
      const isPortrait = this.project.aspect === '9:16';
      const base = heightOverride || 720;
      if (isPortrait) {
        this.canvas.width = base;
        this.canvas.height = Math.round(base * 16 / 9);
      } else {
        this.canvas.width = Math.round(base * 16 / 9);
        this.canvas.height = base;
      }
    }

    preloadScenes() {
      if (!this.project) return;
      this.project.scenes.forEach((sc) => {
        if (!sc.mediaUrl) return;
        const key = `${sc.mediaType}:${sc.mediaUrl}`;
        if (this.mediaCache.has(key)) return;
        if (sc.mediaType === 'video') {
          const v = document.createElement('video');
          v.src = sc.mediaUrl;
          v.muted = true;
          v.loop = true;
          v.playsInline = true;
          v.crossOrigin = 'anonymous';
          v.preload = 'auto';
          v.addEventListener('loadeddata', () => {
            if (!this.isPlaying) this.renderAt(this.currentTime);
          });
          this.mediaCache.set(key, { type: 'video', el: v });
        } else {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (!this.isPlaying) this.renderAt(this.currentTime);
          };
          img.src = sc.mediaUrl;
          this.mediaCache.set(key, { type: 'image', el: img });
        }
      });
    }

    getTotalDuration() {
      if (!this.project || !this.project.scenes.length) return 0;
      return this.project.scenes.reduce((sum, s) => sum + Math.max(1.5, Number(s.duration) || 5), 0);
    }

    getSceneAtTime(t) {
      const scenes = this.project?.scenes || [];
      let acc = 0;
      for (let i = 0; i < scenes.length; i++) {
        const dur = Math.max(1.5, Number(scenes[i].duration) || 5);
        if (t < acc + dur || i === scenes.length - 1) {
          return { index: i, scene: scenes[i], start: acc, duration: dur, local: Math.max(0, Math.min(dur, t - acc)) };
        }
        acc += dur;
      }
      return null;
    }

    getSceneStart(idx) {
      const scenes = this.project?.scenes || [];
      let acc = 0;
      for (let i = 0; i < Math.min(idx, scenes.length); i++) {
        acc += Math.max(1.5, Number(scenes[i].duration) || 5);
      }
      return acc;
    }

    play() {
      if (!this.project || !this.project.scenes.length) return;
      const total = this.getTotalDuration();
      if (this.currentTime >= total - 0.08) this.currentTime = 0;

      this.isPlaying = true;
      this.activeSceneIdx = -1;
      this.lastFrameTs = performance.now();
      global.CutlineAudio.startScore(this.project.audio);
      if (this.project.audio.voMode === 'upload' && global.CutlineAudio.hasExportableVoiceover()) {
        global.CutlineAudio.startVoiceoverFile(this.currentTime);
      }
      this.tick();
    }

    pause() {
      this.isPlaying = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      global.CutlineAudio.stopAll();
      this.mediaCache.forEach((m) => {
        if (m.type === 'video') m.el.pause();
      });
    }

    seek(t) {
      const total = this.getTotalDuration();
      this.currentTime = Math.max(0, Math.min(total, t));
      this.renderAt(this.currentTime);
      if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, total);
    }

    tick() {
      if (!this.isPlaying) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - this.lastFrameTs) / 1000);
      this.lastFrameTs = now;
      this.currentTime += dt;

      const total = this.getTotalDuration();
      if (this.currentTime >= total) {
        this.currentTime = total;
        this.renderAt(this.currentTime);
        if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, total);
        this.pause();
        if (this.onEnded) this.onEnded();
        return;
      }

      const info = this.getSceneAtTime(this.currentTime);
      if (info && info.index !== this.activeSceneIdx) {
        const prev = this.activeSceneIdx;
        this.activeSceneIdx = info.index;
        if (this.onSceneChange) this.onSceneChange(info.index);
        if (prev >= 0) global.CutlineAudio.playTransitionSfx(this.project.audio.sfx);
        if (this.project.audio.voMode === 'tts') {
          global.CutlineAudio.speakScene(info.scene.narration, this.project.audio);
        }
        global.CutlineAudio.updateDucking(Boolean(info.scene.narration && this.project.audio.voMode !== 'none'), this.project.audio);
      }

      this.renderAt(this.currentTime);
      if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, total);
      this.rafId = requestAnimationFrame(() => this.tick());
    }

    easeInOut(x) {
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    }

    drawMediaCover(media, progress, motion, w, h, alpha = 1, extraScale = 1) {
      const ctx = this.ctx;
      if (!media || !media.el) return;
      const el = media.el;
      const mw = media.type === 'video' ? el.videoWidth : el.naturalWidth;
      const mh = media.type === 'video' ? el.videoHeight : el.naturalHeight;
      if (!mw || !mh) return;

      if (media.type === 'video' && this.isPlaying && el.paused) {
        el.play().catch(() => {});
      }

      const p = this.easeInOut(Math.max(0, Math.min(1, progress)));
      let scale = 1.06;
      let tx = 0;
      let ty = 0;

      switch (motion) {
        case 'zoom-in': scale = 1.0 + 0.14 * p; break;
        case 'zoom-out': scale = 1.15 - 0.13 * p; break;
        case 'pan-left': scale = 1.12; tx = (0.045 - 0.09 * p) * w; break;
        case 'pan-right': scale = 1.12; tx = (-0.045 + 0.09 * p) * w; break;
        case 'drift-up': scale = 1.11; ty = (0.04 - 0.08 * p) * h; break;
        default: scale = 1.03; break;
      }
      scale *= extraScale;

      const baseScale = Math.max(w / mw, h / mh);
      const drawW = mw * baseScale * scale;
      const drawH = mh * baseScale * scale;
      const dx = (w - drawW) / 2 + tx;
      const dy = (h - drawH) / 2 + ty;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.drawImage(el, dx, dy, drawW, drawH);
      ctx.restore();
    }

    renderAt(t) {
      if (!this.project || !this.project.scenes.length) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const info = this.getSceneAtTime(t);
      if (!info) return;

      const { index, scene, duration, local } = info;
      const prog = local / duration;
      const transDur = scene.transition === 'cut' ? 0 : Math.min(0.65, duration * 0.25);

      ctx.save();
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, w, h);

      // Apply Color Grade Filter
      const grade = this.project.grade || {};
      const lut = global.CutlineTemplates.LUTS.find((l) => l.id === grade.lut) || global.CutlineTemplates.LUTS[0];
      const contrast = (grade.contrast ?? 106) / 100;
      const saturate = (grade.saturation ?? 88) / 100;
      const brightness = (grade.brightness ?? 96) / 100;
      const sepia = lut.id === 'archival-16mm' ? 0.26 : 0;
      const hue = lut.id === 'midnight' ? '-8deg' : '0deg';
      ctx.filter = `contrast(${contrast}) saturate(${saturate}) brightness(${brightness}) sepia(${sepia}) hue-rotate(${hue})`;

      const currMedia = this.mediaCache.get(`${scene.mediaType}:${scene.mediaUrl}`);
      const prevScene = index > 0 ? this.project.scenes[index - 1] : null;
      const prevMedia = prevScene ? this.mediaCache.get(`${prevScene.mediaType}:${prevScene.mediaUrl}`) : null;

      if (transDur > 0 && local < transDur && (this.isPlaying || this.isExporting || index > 0)) {
        const tp = local / transDur;
        if (scene.transition === 'crossfade' && prevMedia) {
          this.drawMediaCover(prevMedia, 1, prevScene.motion, w, h, 1 - tp);
          this.drawMediaCover(currMedia, prog, scene.motion, w, h, tp);
        } else if (scene.transition === 'zoom' && prevMedia) {
          this.drawMediaCover(prevMedia, 1, prevScene.motion, w, h, 1 - tp, 1 + tp * 0.25);
          this.drawMediaCover(currMedia, prog, scene.motion, w, h, tp, 1.15 - tp * 0.15);
        } else if (scene.transition === 'dip-black') {
          this.drawMediaCover(currMedia, prog, scene.motion, w, h, tp);
        } else {
          this.drawMediaCover(currMedia, prog, scene.motion, w, h, 1);
        }
      } else {
        this.drawMediaCover(currMedia, prog, scene.motion, w, h, 1);
      }

      // Dip-to-black tail on final scene
      if (index === this.project.scenes.length - 1 && duration - local < 0.7 && scene.transition === 'dip-black') {
        const fade = Math.max(0, (duration - local) / 0.7);
        ctx.filter = 'none';
        ctx.fillStyle = `rgba(0,0,0,${1 - fade})`;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.filter = 'none';

      // LUT color wash
      if (lut.tint) {
        ctx.fillStyle = lut.tint;
        ctx.fillRect(0, 0, w, h);
      }
      if (lut.highlightTint) {
        const hg = ctx.createRadialGradient(w * 0.75, h * 0.22, w * 0.05, w * 0.75, h * 0.22, w * 0.8);
        hg.addColorStop(0, lut.highlightTint);
        hg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, w, h);
      }

      // Vignette
      const vig = (grade.vignette ?? 42) / 100;
      if (vig > 0) {
        const rg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(1, `rgba(0,0,0,${vig * 0.85})`);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }

      // Subtle animated 35mm grain
      const grain = (grade.grain ?? 22) / 100;
      if (grain > 0) {
        ctx.save();
        ctx.globalAlpha = grain * 0.55;
        const ox = Math.floor(Math.random() * 60);
        const oy = Math.floor(Math.random() * 60);
        const pat = ctx.createPattern(this.grainCanvas, 'repeat');
        ctx.translate(-ox, -oy);
        ctx.fillStyle = pat;
        ctx.fillRect(ox, oy, w, h);
        ctx.restore();
      }

      // Letterbox 2.39:1 cinemascope bars for 16:9
      const isPortrait = this.project.aspect === '9:16';
      if (!isPortrait && grade.letterbox) {
        const barH = Math.round(h * 0.11);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
      }

      // Subtle film border
      if (this.project.captions?.frameBorder) {
        const pad = Math.round(Math.min(w, h) * 0.028);
        ctx.strokeStyle = 'rgba(244, 241, 234, 0.35)';
        ctx.lineWidth = Math.max(1.5, w * 0.0018);
        ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      }

      // Chapter lower-third banner (visible in first 3.2s of scene)
      const caps = this.project.captions || {};
      if (caps.showChapters && scene.chapter && local < 3.4) {
        const fadeIn = Math.min(1, local / 0.45);
        const fadeOut = local > 2.7 ? Math.max(0, (3.4 - local) / 0.7) : 1;
        const ca = fadeIn * fadeOut;
        const padX = isPortrait ? w * 0.07 : w * 0.05;
        const padY = isPortrait ? h * 0.075 : h * 0.08 + (grade.letterbox ? h * 0.09 : 0);
        const slide = (1 - this.easeInOut(fadeIn)) * -18;
        ctx.save();
        ctx.globalAlpha = ca;
        ctx.translate(slide, 0);
        const fSize = Math.round(Math.min(w, h) * (isPortrait ? 0.028 : 0.024));
        ctx.fillStyle = '#e8a838';
        ctx.fillRect(padX, padY, Math.max(3, w * 0.0035), fSize * 1.35);
        ctx.font = `600 ${fSize}px "JetBrains Mono", monospace`;
        ctx.fillStyle = '#f4f1ea';
        ctx.textBaseline = 'middle';
        ctx.fillText(scene.chapter.toUpperCase(), padX + Math.max(12, w * 0.015), padY + fSize * 0.72);
        ctx.restore();
      }

      // Animated Captions
      if (caps.style !== 'off' && scene.narration) {
        this.drawCaptions(scene.narration, prog, caps, w, h, isPortrait, Boolean(grade.letterbox && !isPortrait));
      }

      ctx.restore();
    }

    drawCaptions(text, prog, caps, w, h, isPortrait, hasLetterbox) {
      const ctx = this.ctx;
      const words = text.trim().split(/\s+/).filter(Boolean);
      if (!words.length) return;

      const scale = (caps.size ?? 100) / 100;
      const activeIdx = Math.min(words.length - 1, Math.floor(prog * words.length * 1.04));

      // Show a clean rolling window of words for crisp readability
      const chunkSize = isPortrait ? 6 : 11;
      const chunkIdx = Math.floor(activeIdx / chunkSize);
      const sliceWords = words.slice(chunkIdx * chunkSize, chunkIdx * chunkSize + chunkSize);
      const activeInChunk = activeIdx - chunkIdx * chunkSize;

      const baseFont = Math.round(Math.min(w, h) * (caps.style === 'kinetic-bold' ? (isPortrait ? 0.056 : 0.05) : (isPortrait ? 0.039 : 0.034)) * scale);
      ctx.save();
      ctx.font = caps.style === 'kinetic-bold'
        ? `700 ${baseFont}px "Inter", sans-serif`
        : `500 ${baseFont}px "Inter", sans-serif`;
      ctx.textBaseline = 'middle';

      // Wrap into at most 2-3 lines
      const maxWidth = w * (isPortrait ? 0.84 : 0.78);
      const lines = [];
      let current = [];
      sliceWords.forEach((word, idx) => {
        const display = caps.style === 'kinetic-bold' ? word.toUpperCase() : word;
        const candidate = [...current.map((c) => c.t), display].join(' ');
        if (ctx.measureText(candidate).width > maxWidth && current.length) {
          lines.push(current);
          current = [{ t: display, active: idx === activeInChunk }];
        } else {
          current.push({ t: display, active: idx === activeInChunk });
        }
      });
      if (current.length) lines.push(current);

      const lineH = baseFont * 1.32;
      const blockH = lines.length * lineH;
      let centerY = h - blockH / 2 - h * (isPortrait ? 0.14 : (hasLetterbox ? 0.16 : 0.095));
      if (caps.position === 'lower-mid') centerY = h * 0.72;
      if (caps.position === 'center') centerY = h * 0.5;

      // Subtle scrim or pill box
      if (caps.style === 'boxed-amber') {
        let widest = 0;
        lines.forEach((line) => {
          const wLine = ctx.measureText(line.map((x) => x.t).join(' ')).width;
          if (wLine > widest) widest = wLine;
        });
        const px = 22 * scale;
        const py = 12 * scale;
        ctx.fillStyle = 'rgba(12, 12, 14, 0.78)';
        this.roundRect(ctx, (w - widest) / 2 - px, centerY - blockH / 2 - py, widest + px * 2, blockH + py * 2, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(232, 168, 56, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (caps.style === 'doc-clean') {
        const grad = ctx.createLinearGradient(0, centerY - blockH, 0, h);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.62)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, centerY - blockH, w, h - (centerY - blockH));
      }

      // Draw each word so active word can glow amber
      lines.forEach((line, li) => {
        const y = centerY - blockH / 2 + lineH * (li + 0.5);
        const fullText = line.map((x) => x.t).join(' ');
        let x = (w - ctx.measureText(fullText).width) / 2;

        line.forEach((item) => {
          const wordW = ctx.measureText(item.t).width;
          const spaceW = ctx.measureText(' ').width;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
          ctx.shadowBlur = caps.style === 'kinetic-bold' ? 14 : 8;
          ctx.shadowOffsetY = 2;

          if (caps.wordHighlight && item.active) {
            ctx.fillStyle = '#e8a838';
          } else {
            ctx.fillStyle = '#f4f1ea';
          }
          ctx.fillText(item.t, x, y);
          x += wordW + spaceW;
        });
      });

      ctx.restore();
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    async exportVideo({ quality = 720, fps = 30, onProgress }) {
      if (!this.project || this.isExporting) return null;
      this.pause();
      this.isExporting = true;
      this.exportCancelled = false;

      const prevW = this.canvas.width;
      const prevH = this.canvas.height;
      this.syncCanvasSize(Number(quality));

      const mimeCandidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      const mimeType = mimeCandidates.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
      if (!window.MediaRecorder) {
        this.isExporting = false;
        this.canvas.width = prevW;
        this.canvas.height = prevH;
        throw new Error('This browser does not support video export. Please use Chrome on Android or Desktop.');
      }

      const canvasStream = this.canvas.captureStream(Number(fps));
      const audioTrack = global.CutlineAudio.getExportAudioTrack();
      const tracks = [...canvasStream.getVideoTracks()];
      if (audioTrack) tracks.push(audioTrack);
      const stream = new MediaStream(tracks);

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: quality >= 1080 ? 5_000_000 : 2_800_000 } : undefined);
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const total = this.getTotalDuration();
      const stopped = new Promise((resolve) => {
        recorder.onstop = () => resolve();
      });

      global.CutlineAudio.startScore(this.project.audio);
      if (this.project.audio.voMode === 'upload' && global.CutlineAudio.hasExportableVoiceover()) {
        global.CutlineAudio.startVoiceoverFile(0);
      }
      recorder.start(250);

      const startWall = performance.now();
      let lastScene = -1;

      await new Promise((resolve) => {
        const step = () => {
          if (this.exportCancelled) {
            resolve();
            return;
          }
          const elapsed = (performance.now() - startWall) / 1000;
          if (elapsed >= total) {
            this.renderAt(total);
            if (onProgress) onProgress(100, 'Finalizing video file...');
            resolve();
            return;
          }
          const info = this.getSceneAtTime(elapsed);
          if (info && info.index !== lastScene) {
            if (lastScene >= 0) global.CutlineAudio.playTransitionSfx(this.project.audio.sfx);
            lastScene = info.index;
            global.CutlineAudio.updateDucking(Boolean(info.scene.narration && this.project.audio.voMode !== 'none'), this.project.audio);
          }
          this.renderAt(elapsed);
          if (onProgress) onProgress(Math.min(99, Math.round((elapsed / total) * 100)), `Rendering ${elapsed.toFixed(1)}s / ${total.toFixed(1)}s`);
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      global.CutlineAudio.stopAll();
      await stopped;

      this.canvas.width = prevW;
      this.canvas.height = prevH;
      this.isExporting = false;
      this.renderAt(this.currentTime);

      if (this.exportCancelled) return null;

      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const safeTitle = (this.project.title || 'cutline-video').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return { blob, filename: `${safeTitle}-${this.project.aspect.replace(':', 'x')}.${ext}` };
    }

    cancelExport() {
      this.exportCancelled = true;
    }
  }

  global.CutlineEditor = VideoEditor;
})(window);
