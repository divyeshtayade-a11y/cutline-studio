/* Cutline Studio — Main Application Controller */
(function () {
  const PROJ_STORAGE = 'cutline_project_v1';
  const $ = (id) => document.getElementById(id);

  let project = null;
  let editor = null;
  let selectedSceneIdx = 0;
  let mediaTargetIdx = 0;
  let deferredInstallPrompt = null;
  let saveTimer = null;
  let micRecorder = null;
  let micChunks = [];
  let pendingAiImageUrl = '';

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, kind = '') {
    const stack = $('toast-stack');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function loadProject() {
    try {
      const raw = localStorage.getItem(PROJ_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length) {
          // Drop expired blob URLs from previous sessions
          parsed.scenes.forEach((sc, i) => {
            if (sc.mediaUrl && sc.mediaUrl.startsWith('blob:')) {
              sc.mediaUrl = `./assets/scene-${(i % 4) + 1}.jpg`;
              sc.mediaType = 'image';
            }
          });
          return parsed;
        }
      }
    } catch {}
    return CutlineTemplates.createDemoProject();
  }

  function saveProject() {
    const ind = $('saved-indicator');
    if (ind) ind.textContent = 'Saving...';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const copy = JSON.parse(JSON.stringify(project));
        localStorage.setItem(PROJ_STORAGE, JSON.stringify(copy));
        if (ind) ind.textContent = 'Saved';
      } catch {
        if (ind) ind.textContent = 'Storage full';
      }
    }, 260);
  }

  function setTab(tab) {
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
    if (tab === 'scenes') renderScenesList();
    if (tab === 'prompts') renderPromptsView();
    if (tab === 'studio') {
      renderTimeline();
      renderClipInspector();
      editor.renderAt(editor.currentTime);
    }
    if (tab === 'setup') refreshKeyStatuses();
  }

  function syncAspectUI() {
    const isPort = project.aspect === '9:16';
    $('aspect-label').textContent = project.aspect;
    $('aspect-icon').classList.toggle('portrait', isPort);
    const frame = $('canvas-frame');
    frame.classList.toggle('aspect-9-16', isPort);
    frame.classList.toggle('aspect-16-9', !isPort);
    editor.syncCanvasSize();
    editor.renderAt(editor.currentTime);
  }

  function updateHeaderStats() {
    const total = editor.getTotalDuration();
    $('input-project-title').value = project.title || 'Untitled';
    $('scene-count-label').textContent = `${project.scenes.length} scene${project.scenes.length === 1 ? '' : 's'}`;
    $('timecode-display').textContent = `${fmtTime(editor.currentTime)} / ${fmtTime(total)}`;
    $('timeline-scrubber').value = total > 0 ? Math.round((editor.currentTime / total) * 1000) : 0;
  }

  function updatePlayButton(playing) {
    $('play-icon').classList.toggle('hidden', playing);
    $('pause-icon').classList.toggle('hidden', !playing);
  }

  /* ===================== STUDIO INSPECTOR ===================== */
  function renderLutGrid() {
    const grid = $('lut-grid');
    grid.innerHTML = CutlineTemplates.LUTS.map((l) => `
      <button class="lut-card ${project.grade.lut === l.id ? 'active' : ''}" data-lut="${l.id}" type="button">
        <div class="lut-swatch" style="filter:${l.filter};"></div>
        <span class="lut-name">${escapeHtml(l.name)}</span>
      </button>
    `).join('');
    grid.querySelectorAll('.lut-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lut = CutlineTemplates.LUTS.find((x) => x.id === btn.dataset.lut);
        if (!lut) return;
        project.grade.lut = lut.id;
        Object.assign(project.grade, lut.defaults);
        syncGradeControls();
        renderLutGrid();
        saveProject();
        editor.renderAt(editor.currentTime);
      });
    });
  }

  function syncGradeControls() {
    const g = project.grade;
    const set = (id, val, suffix = '%') => {
      $(id).value = val;
      $('val-' + id.replace('slider-', '')).textContent = `${val}${suffix}`;
    };
    set('slider-contrast', g.contrast ?? 106);
    set('slider-saturation', g.saturation ?? 88);
    set('slider-brightness', g.brightness ?? 96);
    set('slider-grain', g.grain ?? 22);
    set('slider-vignette', g.vignette ?? 42);
    $('toggle-letterbox').checked = Boolean(g.letterbox);
  }

  function renderCaptionStyleGrid() {
    const grid = $('caption-style-grid');
    grid.innerHTML = CutlineTemplates.CAPTION_STYLES.map((c) => `
      <button class="opt-btn ${project.captions.style === c.id ? 'active' : ''}" data-cstyle="${c.id}" type="button">
        <strong>${escapeHtml(c.name)}</strong>
        <span>${escapeHtml(c.desc)}</span>
      </button>
    `).join('');
    grid.querySelectorAll('.opt-btn').forEach((b) => {
      b.addEventListener('click', () => {
        project.captions.style = b.dataset.cstyle;
        renderCaptionStyleGrid();
        saveProject();
        editor.renderAt(editor.currentTime);
      });
    });
  }

  function syncCaptionControls() {
    const c = project.captions;
    $('slider-caption-size').value = c.size ?? 100;
    $('val-caption-size').textContent = `${c.size ?? 100}%`;
    $('select-caption-pos').value = c.position || 'bottom';
    $('toggle-chapters').checked = c.showChapters !== false;
    $('toggle-word-highlight').checked = c.wordHighlight !== false;
    $('toggle-frame-border').checked = Boolean(c.frameBorder);
  }

  function renderMusicMoodGrid() {
    const grid = $('music-mood-grid');
    grid.innerHTML = CutlineTemplates.MUSIC_MOODS.map((m) => `
      <button class="opt-btn ${project.audio.mood === m.id ? 'active' : ''}" data-mood="${m.id}" type="button">
        <strong>${escapeHtml(m.name)}</strong>
        <span>${escapeHtml(m.desc)}</span>
      </button>
    `).join('');
    grid.querySelectorAll('.opt-btn').forEach((b) => {
      b.addEventListener('click', () => {
        project.audio.mood = b.dataset.mood;
        renderMusicMoodGrid();
        saveProject();
        if (editor.isPlaying) CutlineAudio.startScore(project.audio);
      });
    });
  }

  function syncAudioControls() {
    const a = project.audio;
    $('slider-music-vol').value = a.musicVol ?? 42;
    $('val-music-vol').textContent = `${a.musicVol ?? 42}%`;
    $('toggle-ducking').checked = a.ducking !== false;
    $('toggle-sfx').checked = a.sfx !== false;
    $('select-vo-mode').value = a.voMode || 'tts';
    $('vo-tts-controls').classList.toggle('hidden', a.voMode !== 'tts');
    $('slider-tts-rate').value = a.ttsRate ?? 94;
    $('val-tts-rate').textContent = `${((a.ttsRate ?? 94) / 100).toFixed(2)}×`;
    populateVoices();
  }

  function populateVoices() {
    const sel = $('select-tts-voice');
    const voices = CutlineAudio.getVoices();
    if (!voices.length) {
      sel.innerHTML = '<option value="">Default Device Voice</option>';
      return;
    }
    sel.innerHTML = '<option value="">Default English Voice</option>' +
      voices.map((v) => `<option value="${escapeHtml(v.name)}" ${project.audio.voiceName === v.name ? 'selected' : ''}>${escapeHtml(v.name)} (${escapeHtml(v.lang)})</option>`).join('');
  }

  /* ===================== TIMELINE ===================== */
  function renderTimeline() {
    const track = $('timeline-track');
    track.innerHTML = project.scenes.map((sc, i) => {
      const w = Math.max(88, Math.round((Number(sc.duration) || 5) * 18));
      const thumb = sc.mediaType === 'video'
        ? `<video src="${escapeHtml(sc.mediaUrl)}" muted playsinline preload="metadata"></video>`
        : `<img src="${escapeHtml(sc.mediaUrl)}" alt="Scene ${i + 1}" />`;
      return `
        <button class="tl-clip ${i === selectedSceneIdx ? 'active' : ''}" data-idx="${i}" style="width:${w}px" type="button" role="listitem">
          ${thumb}
          <span class="tl-clip-num">${String(i + 1).padStart(2, '0')}</span>
          <div class="tl-clip-meta">
            <span>${escapeHtml((sc.transition || 'cut').replace('dip-black', 'dip'))}</span>
            <span>${Number(sc.duration).toFixed(1)}s</span>
          </div>
        </button>
      `;
    }).join('');

    track.querySelectorAll('.tl-clip').forEach((el) => {
      el.addEventListener('click', () => {
        selectedSceneIdx = Number(el.dataset.idx);
        editor.seek(editor.getSceneStart(selectedSceneIdx) + 0.05);
        renderTimeline();
        renderClipInspector();
      });
    });

    const sc = project.scenes[selectedSceneIdx];
    const bar = $('active-clip-bar');
    if (!sc) { bar.innerHTML = ''; return; }
    bar.innerHTML = `
      <span class="mono" style="color:var(--accent)">Scene ${String(selectedSceneIdx + 1).padStart(2, '0')}</span>
      <button class="chip-btn" id="tl-btn-swap" type="button">Swap Media</button>
      <button class="chip-btn" id="tl-btn-left" type="button" ${selectedSceneIdx === 0 ? 'disabled' : ''}>← Move</button>
      <button class="chip-btn" id="tl-btn-right" type="button" ${selectedSceneIdx >= project.scenes.length - 1 ? 'disabled' : ''}>Move →</button>
      <button class="chip-btn" id="tl-btn-shorter" type="button">-0.5s</button>
      <button class="chip-btn" id="tl-btn-longer" type="button">+0.5s</button>
      <button class="chip-btn" id="tl-btn-del" type="button" style="color:var(--danger)" ${project.scenes.length <= 1 ? 'disabled' : ''}>Delete</button>
    `;
    $('tl-btn-swap').onclick = () => openMediaModal(selectedSceneIdx);
    $('tl-btn-left').onclick = () => moveScene(selectedSceneIdx, -1);
    $('tl-btn-right').onclick = () => moveScene(selectedSceneIdx, 1);
    $('tl-btn-shorter').onclick = () => adjustDuration(selectedSceneIdx, -0.5);
    $('tl-btn-longer').onclick = () => adjustDuration(selectedSceneIdx, 0.5);
    $('tl-btn-del').onclick = () => deleteScene(selectedSceneIdx);
    updateHeaderStats();
  }

  function renderClipInspector() {
    const box = $('clip-inspector-content');
    const sc = project.scenes[selectedSceneIdx];
    if (!sc) { box.innerHTML = '<p class="panel-hint">Select a scene on the timeline.</p>'; return; }
    box.innerHTML = `
      <p class="panel-hint">Editing <strong>Scene ${String(selectedSceneIdx + 1).padStart(2, '0')}</strong></p>
      <div class="field">
        <label for="ci-chapter">Chapter Card Title</label>
        <input type="text" id="ci-chapter" value="${escapeHtml(sc.chapter || '')}" />
      </div>
      <div class="field">
        <label for="ci-narr">Narration / Caption</label>
        <textarea id="ci-narr" rows="3">${escapeHtml(sc.narration || '')}</textarea>
      </div>
      <div class="slider-group">
        <div class="slider-row">
          <label for="ci-dur">Duration</label>
          <span class="mono" id="ci-dur-val">${Number(sc.duration).toFixed(1)}s</span>
        </div>
        <input type="range" id="ci-dur" min="2" max="15" step="0.5" value="${sc.duration}" />
      </div>
      <div class="form-grid" style="margin-bottom:12px;">
        <div class="field">
          <label for="ci-motion">Camera Move</label>
          <select id="ci-motion">
            <option value="zoom-in" ${sc.motion === 'zoom-in' ? 'selected' : ''}>Slow Zoom In</option>
            <option value="zoom-out" ${sc.motion === 'zoom-out' ? 'selected' : ''}>Slow Zoom Out</option>
            <option value="pan-left" ${sc.motion === 'pan-left' ? 'selected' : ''}>Pan Left</option>
            <option value="pan-right" ${sc.motion === 'pan-right' ? 'selected' : ''}>Pan Right</option>
            <option value="drift-up" ${sc.motion === 'drift-up' ? 'selected' : ''}>Drift Up</option>
            <option value="static" ${sc.motion === 'static' ? 'selected' : ''}>Static Frame</option>
          </select>
        </div>
        <div class="field">
          <label for="ci-trans">Transition In</label>
          <select id="ci-trans">
            <option value="crossfade" ${sc.transition === 'crossfade' ? 'selected' : ''}>Crossfade</option>
            <option value="dip-black" ${sc.transition === 'dip-black' ? 'selected' : ''}>Dip to Black</option>
            <option value="zoom" ${sc.transition === 'zoom' ? 'selected' : ''}>Whip Zoom</option>
            <option value="cut" ${sc.transition === 'cut' ? 'selected' : ''}>Hard Cut</option>
          </select>
        </div>
      </div>
      <div class="action-bar" style="margin-top:6px;">
        <button class="btn-secondary btn-sm" id="ci-media-btn" type="button">Replace Visual</button>
        <button class="btn-secondary btn-sm" id="ci-prompt-btn" type="button">Copy AI Prompt</button>
      </div>
    `;

    $('ci-chapter').oninput = (e) => { sc.chapter = e.target.value; saveProject(); editor.renderAt(editor.currentTime); };
    $('ci-narr').oninput = (e) => { sc.narration = e.target.value; saveProject(); editor.renderAt(editor.currentTime); };
    $('ci-dur').oninput = (e) => {
      sc.duration = Number(e.target.value);
      $('ci-dur-val').textContent = `${sc.duration.toFixed(1)}s`;
      saveProject();
      renderTimeline();
    };
    $('ci-motion').onchange = (e) => { sc.motion = e.target.value; saveProject(); editor.renderAt(editor.currentTime); };
    $('ci-trans').onchange = (e) => { sc.transition = e.target.value; saveProject(); renderTimeline(); };
    $('ci-media-btn').onclick = () => openMediaModal(selectedSceneIdx);
    $('ci-prompt-btn').onclick = () => {
      const built = CutlineModels.buildPrompt(sc, project);
      copyText(built.prompt, 'AI video prompt copied!');
    };
  }

  function moveScene(idx, delta) {
    const target = idx + delta;
    if (target < 0 || target >= project.scenes.length) return;
    const [item] = project.scenes.splice(idx, 1);
    project.scenes.splice(target, 0, item);
    selectedSceneIdx = target;
    saveProject();
    renderTimeline();
    renderClipInspector();
    renderScenesList();
  }

  function adjustDuration(idx, delta) {
    const sc = project.scenes[idx];
    if (!sc) return;
    sc.duration = Math.max(2, Math.min(18, Math.round((Number(sc.duration) + delta) * 2) / 2));
    saveProject();
    renderTimeline();
    renderClipInspector();
  }

  function deleteScene(idx) {
    if (project.scenes.length <= 1) return;
    project.scenes.splice(idx, 1);
    selectedSceneIdx = Math.max(0, Math.min(selectedSceneIdx, project.scenes.length - 1));
    editor.seek(editor.getSceneStart(selectedSceneIdx));
    saveProject();
    renderTimeline();
    renderClipInspector();
    renderScenesList();
    toast('Scene removed');
  }

  function addNewScene() {
    const n = project.scenes.length + 1;
    project.scenes.push({
      id: `sc-${Date.now()}`,
      chapter: `${String(n).padStart(2, '0')} · NEW BEAT`,
      narration: 'Describe the next turning point in your story here.',
      keywords: 'cinematic atmospheric documentary fog',
      visualPrompt: 'Atmospheric 35mm documentary B-roll shot continuing the narrative mood',
      mediaType: 'image',
      mediaUrl: `./assets/scene-${((n - 1) % 4) + 1}.jpg`,
      duration: 6,
      motion: 'zoom-in',
      transition: 'crossfade'
    });
    selectedSceneIdx = project.scenes.length - 1;
    editor.preloadScenes();
    saveProject();
    renderTimeline();
    renderClipInspector();
    renderScenesList();
    toast('Added new scene', 'ok');
  }

  /* ===================== SCENES VIEW ===================== */
  function renderScenesList() {
    const list = $('scenes-list');
    list.innerHTML = project.scenes.map((sc, i) => {
      const thumb = sc.mediaType === 'video'
        ? `<video src="${escapeHtml(sc.mediaUrl)}" muted playsinline preload="metadata"></video>`
        : `<img src="${escapeHtml(sc.mediaUrl)}" alt="Scene ${i + 1}" />`;
      return `
        <article class="scene-card ${i === selectedSceneIdx ? 'selected' : ''}" data-idx="${i}">
          <div class="scene-thumb-wrap">
            ${thumb}
            <span class="scene-num-badge">${String(i + 1).padStart(2, '0')}</span>
            <span class="scene-media-kind">${sc.mediaType === 'video' ? 'VIDEO' : 'STILL'}</span>
          </div>
          <div class="scene-body">
            <div class="scene-top-row">
              <input type="text" class="scene-chapter-input" data-field="chapter" data-idx="${i}" value="${escapeHtml(sc.chapter || '')}" aria-label="Chapter title" />
              <span class="mono" style="font-size:11.5px;color:var(--text-muted)">${Number(sc.duration).toFixed(1)}s</span>
            </div>
            <textarea rows="2" data-field="narration" data-idx="${i}" aria-label="Scene narration">${escapeHtml(sc.narration || '')}</textarea>
            <div class="scene-controls-grid">
              <select data-field="motion" data-idx="${i}" aria-label="Camera motion">
                <option value="zoom-in" ${sc.motion === 'zoom-in' ? 'selected' : ''}>Zoom In</option>
                <option value="zoom-out" ${sc.motion === 'zoom-out' ? 'selected' : ''}>Zoom Out</option>
                <option value="pan-left" ${sc.motion === 'pan-left' ? 'selected' : ''}>Pan Left</option>
                <option value="pan-right" ${sc.motion === 'pan-right' ? 'selected' : ''}>Pan Right</option>
                <option value="drift-up" ${sc.motion === 'drift-up' ? 'selected' : ''}>Drift Up</option>
                <option value="static" ${sc.motion === 'static' ? 'selected' : ''}>Static</option>
              </select>
              <select data-field="transition" data-idx="${i}" aria-label="Transition">
                <option value="crossfade" ${sc.transition === 'crossfade' ? 'selected' : ''}>Crossfade</option>
                <option value="dip-black" ${sc.transition === 'dip-black' ? 'selected' : ''}>Dip Black</option>
                <option value="zoom" ${sc.transition === 'zoom' ? 'selected' : ''}>Whip Zoom</option>
                <option value="cut" ${sc.transition === 'cut' ? 'selected' : ''}>Hard Cut</option>
              </select>
              <input type="number" min="2" max="18" step="0.5" data-field="duration" data-idx="${i}" value="${sc.duration}" aria-label="Duration seconds" />
            </div>
            <div class="scene-actions">
              <button class="btn-secondary btn-sm" data-action="media" data-idx="${i}" type="button">Stock / Upload</button>
              <button class="btn-secondary btn-sm" data-action="prompt" data-idx="${i}" type="button">AI Video Prompt</button>
              <button class="chip-btn" data-action="preview" data-idx="${i}" type="button">Preview</button>
              <button class="chip-btn" data-action="up" data-idx="${i}" type="button" ${i === 0 ? 'disabled' : ''}>↑</button>
              <button class="chip-btn" data-action="down" data-idx="${i}" type="button" ${i === project.scenes.length - 1 ? 'disabled' : ''}>↓</button>
              <button class="chip-btn" data-action="del" data-idx="${i}" type="button" style="color:var(--danger)" ${project.scenes.length <= 1 ? 'disabled' : ''}>×</button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    list.querySelectorAll('[data-field]').forEach((el) => {
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        const idx = Number(el.dataset.idx);
        const f = el.dataset.field;
        project.scenes[idx][f] = f === 'duration' ? Math.max(2, Number(el.value) || 5) : el.value;
        saveProject();
      });
    });

    list.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const act = btn.dataset.action;
        if (act === 'media') openMediaModal(idx);
        if (act === 'prompt') { selectedSceneIdx = idx; setTab('prompts'); }
        if (act === 'preview') {
          selectedSceneIdx = idx;
          editor.seek(editor.getSceneStart(idx) + 0.05);
          setTab('studio');
        }
        if (act === 'up') moveScene(idx, -1);
        if (act === 'down') moveScene(idx, 1);
        if (act === 'del') deleteScene(idx);
      });
    });
  }

  /* ===================== AI VIDEO PROMPTS VIEW ===================== */
  function renderPromptsView() {
    $('input-style-lock').value = project.styleLock || '';
    const sel = $('select-prompt-model');
    if (!sel.options.length) {
      sel.innerHTML = CutlineModels.MODELS.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('');
    }
    const pref = sel.value || 'auto';
    const budget = $('select-model-budget').value || 'all';

    const list = $('prompts-list');
    list.innerHTML = project.scenes.map((sc, i) => {
      const built = CutlineModels.buildPrompt(sc, project, pref, budget);
      return `
        <article class="prompt-card">
          <div class="prompt-head">
            <div class="prompt-head-left">
              <span class="shot-badge">SHOT ${String(i + 1).padStart(2, '0')} · ${escapeHtml(built.shot.label)}</span>
              <span class="model-rec-chip">Best: ${escapeHtml(built.model.name)}</span>
            </div>
            <span class="mono" style="font-size:11px;color:var(--text-muted)">${built.durationHint} · ${escapeHtml(project.aspect)}</span>
          </div>
          <p class="prompt-narration">“${escapeHtml(sc.narration || '')}”</p>
          <div class="prompt-box" id="prompt-text-${i}">${escapeHtml(built.prompt)}</div>
          <div class="prompt-meta-row">
            <span><strong>Why ${escapeHtml(built.model.name)}:</strong> ${escapeHtml(built.shot.reason)}</span>
            <span>${escapeHtml(built.modelHint)}</span>
          </div>
          <div class="prompt-actions">
            <button class="btn-primary btn-sm" data-copy-idx="${i}" type="button">Copy Prompt</button>
            <label class="btn-secondary btn-sm file-btn">
              <span>Import Generated Clip</span>
              <input type="file" accept="video/*,image/*" data-import-idx="${i}" hidden />
            </label>
            ${built.model.url ? `<a class="btn-secondary btn-sm" href="${built.model.url}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Open ${escapeHtml(built.model.name.split(' ')[0])} ↗</a>` : ''}
          </div>
        </article>
      `;
    }).join('');

    list.querySelectorAll('[data-copy-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.copyIdx);
        const text = $(`prompt-text-${idx}`).textContent;
        copyText(text, `Shot ${idx + 1} prompt copied!`);
      });
    });

    list.querySelectorAll('[data-import-idx]').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const idx = Number(inp.dataset.importIdx);
        applyUploadedFileToScene(idx, file);
        setTab('studio');
      });
    });

    const guide = $('model-guide-grid');
    guide.innerHTML = CutlineModels.MODELS.filter((m) => m.id !== 'auto').map((m) => `
      <div class="model-card">
        <div class="model-card-head">
          <h4>${escapeHtml(m.name)}</h4>
          <span class="model-tier">${escapeHtml(m.tier)}</span>
        </div>
        <p>${escapeHtml(m.strengths)}</p>
        <div class="best-for"><strong>Best for:</strong> ${escapeHtml(m.bestFor)}</div>
      </div>
    `).join('');
  }

  /* ===================== SCRIPT STARTERS ===================== */
  function renderStarters() {
    const grid = $('starter-grid');
    grid.innerHTML = CutlineTemplates.STARTERS.map((st) => `
      <button class="starter-card" data-starter="${st.id}" type="button">
        <span class="starter-tag">${escapeHtml(st.tag)}</span>
        <h4>${escapeHtml(st.title)}</h4>
        <p>${escapeHtml(st.desc)}</p>
      </button>
    `).join('');
    grid.querySelectorAll('.starter-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = CutlineTemplates.STARTERS.find((x) => x.id === btn.dataset.starter);
        if (!found) return;
        loadNewProject(found.build());
        toast(`Loaded "${found.title}"`, 'ok');
        setTab('studio');
      });
    });
  }

  function loadNewProject(p) {
    editor.pause();
    project = p;
    selectedSceneIdx = 0;
    editor.currentTime = 0;
    editor.mediaCache.clear();
    editor.setProject(project);
    syncAspectUI();
    renderLutGrid();
    syncGradeControls();
    renderCaptionStyleGrid();
    syncCaptionControls();
    renderMusicMoodGrid();
    syncAudioControls();
    renderTimeline();
    renderClipInspector();
    saveProject();
  }

  /* ===================== MEDIA MODAL (STOCK / AI / UPLOAD) ===================== */
  function openMediaModal(idx) {
    mediaTargetIdx = idx;
    const sc = project.scenes[idx];
    $('media-modal-title').textContent = `Visual for Scene ${String(idx + 1).padStart(2, '0')}`;
    $('stock-query').value = sc?.keywords || sc?.chapter || 'moody documentary';
    $('ai-img-prompt').value = sc?.visualPrompt || sc?.narration || '';
    $('ai-img-preview').classList.add('hidden');
    $('stock-results').innerHTML = '';
    const keys = CutlineAPI.loadKeys();
    $('stock-status-note').textContent = (keys.pexels || keys.pixabay)
      ? 'Ready to search free HD stock footage.'
      : 'Add a free Pexels or Pixabay key in Setup to search live stock — or use AI Image / Upload Clip right now.';
    $('media-modal').classList.remove('hidden');
  }

  function closeMediaModal() {
    $('media-modal').classList.add('hidden');
  }

  function applyMediaToScene(idx, mediaType, mediaUrl) {
    const sc = project.scenes[idx];
    if (!sc) return;
    sc.mediaType = mediaType;
    sc.mediaUrl = mediaUrl;
    editor.preloadScenes();
    saveProject();
    renderTimeline();
    renderScenesList();
    editor.seek(editor.getSceneStart(idx) + 0.05);
    closeMediaModal();
    toast(`Updated Scene ${idx + 1} visual!`, 'ok');
  }

  function applyUploadedFileToScene(idx, file) {
    const url = URL.createObjectURL(file);
    const type = file.type.startsWith('video/') ? 'video' : 'image';
    applyMediaToScene(idx, type, url);
    if (type === 'video') {
      toast('Tip: Local phone video clips work for this session; re-upload after refreshing.');
    }
  }

  async function runStockSearch() {
    const keys = CutlineAPI.loadKeys();
    const query = $('stock-query').value.trim();
    const type = $('stock-type').value;
    if (!query) return;
    if (!keys.pexels && !keys.pixabay) {
      $('stock-status-note').textContent = 'No stock API key yet. Add a free Pexels or Pixabay key in the Setup tab!';
      return;
    }
    $('stock-status-note').textContent = 'Searching free stock libraries...';
    $('stock-results').innerHTML = '';
    try {
      let items = [];
      if (keys.pexels) {
        try {
          items = items.concat(await CutlineAPI.searchPexels(query, type, project.aspect, keys.pexels));
        } catch (err) {
          console.warn(err);
        }
      }
      if (keys.pixabay && items.length < 6) {
        try {
          items = items.concat(await CutlineAPI.searchPixabay(query, type, project.aspect, keys.pixabay));
        } catch (err) {
          console.warn(err);
        }
      }
      if (!items.length) {
        $('stock-status-note').textContent = 'No clips found. Try broader words (e.g., "ocean fog", "night road").';
        return;
      }
      $('stock-status-note').textContent = `Found ${items.length} free ${type}. Tap one to drop it into Scene ${mediaTargetIdx + 1}.`;
      $('stock-results').innerHTML = items.map((item, i) => `
        <button class="stock-item" data-sidx="${i}" type="button">
          <img src="${escapeHtml(item.thumb)}" alt="Stock result" loading="lazy" />
          <span>${escapeHtml(item.source)} · ${item.mediaType === 'video' ? (item.duration ? item.duration + 's' : 'VID') : 'IMG'}</span>
        </button>
      `).join('');
      $('stock-results').querySelectorAll('.stock-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pick = items[Number(btn.dataset.sidx)];
          applyMediaToScene(mediaTargetIdx, pick.mediaType, pick.url);
        });
      });
    } catch (e) {
      $('stock-status-note').textContent = `Search failed: ${e.message}. Check your API key in Setup.`;
    }
  }

  /* ===================== SETUP & KEYS ===================== */
  function refreshKeyStatuses() {
    const keys = CutlineAPI.loadKeys();
    $('key-gemini').value = keys.gemini || '';
    $('key-pexels').value = keys.pexels || '';
    $('key-pixabay').value = keys.pixabay || '';
    const upd = (id, val) => {
      const el = $(id);
      el.textContent = val ? 'Saved on device' : 'Not added';
      el.classList.toggle('ok', Boolean(val));
    };
    upd('status-gemini', keys.gemini);
    upd('status-pexels', keys.pexels);
    upd('status-pixabay', keys.pixabay);

    $('script-engine-pill').textContent = keys.gemini
      ? 'Gemini AI Connected (custom documentary scripts active)'
      : 'Built-in Engine (add free Gemini key in Setup for AI writing)';
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMsg || 'Copied!', 'ok');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast(successMsg || 'Copied!', 'ok');
    }
  }

  /* ===================== EXPORT MODAL ===================== */
  function openExportModal() {
    editor.pause();
    updatePlayButton(false);
    const hasVoFile = project.audio.voMode === 'upload' && CutlineAudio.hasExportableVoiceover();
    const note = $('export-audio-note');
    if (project.audio.voMode === 'tts') {
      note.innerHTML = '<strong>Voiceover note:</strong> Your built-in music score &amp; SFX export directly inside the video. Browser TTS voiceover plays live during preview only — to bake narration into the final video file, upload an MP3/WAV or record with the Mic button in the <strong>Audio</strong> tab.';
    } else if (hasVoFile) {
      note.innerHTML = '<strong>Ready to export:</strong> Your video, color grade, captions, music score, SFX, and uploaded/recorded voiceover will all be baked into one file.';
    } else {
      note.innerHTML = '<strong>Ready to export:</strong> Rendering your graded video, motion graphics, captions, and documentary music score in real time.';
    }
    $('export-progress').classList.add('hidden');
    $('btn-start-export').classList.remove('hidden');
    $('btn-cancel-export').classList.add('hidden');
    $('export-modal').classList.remove('hidden');
  }

  /* ===================== INITIALIZE ===================== */
  function bindEvents() {
    // Main Nav
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    // Aspect Toggle
    $('btn-aspect-toggle').addEventListener('click', () => {
      project.aspect = project.aspect === '16:9' ? '9:16' : '16:9';
      syncAspectUI();
      saveProject();
      toast(`Switched to ${project.aspect}`, 'ok');
    });

    // Project Title
    $('input-project-title').addEventListener('input', (e) => {
      project.title = e.target.value;
      saveProject();
    });

    // Transport
    $('btn-play-pause').addEventListener('click', () => {
      if (editor.isPlaying) {
        editor.pause();
        updatePlayButton(false);
      } else {
        editor.play();
        updatePlayButton(true);
      }
    });
    $('btn-prev-scene').addEventListener('click', () => {
      selectedSceneIdx = Math.max(0, selectedSceneIdx - 1);
      editor.seek(editor.getSceneStart(selectedSceneIdx) + 0.05);
      renderTimeline();
      renderClipInspector();
    });
    $('btn-next-scene').addEventListener('click', () => {
      selectedSceneIdx = Math.min(project.scenes.length - 1, selectedSceneIdx + 1);
      editor.seek(editor.getSceneStart(selectedSceneIdx) + 0.05);
      renderTimeline();
      renderClipInspector();
    });
    $('timeline-scrubber').addEventListener('input', (e) => {
      const total = editor.getTotalDuration();
      editor.seek((Number(e.target.value) / 1000) * total);
    });
    $('btn-mute-audio').addEventListener('click', () => {
      const next = !CutlineAudio.muted;
      CutlineAudio.setMuted(next);
      $('audio-on-icon').classList.toggle('hidden', next);
      $('audio-off-icon').classList.toggle('hidden', !next);
    });

    // Timeline Quick Buttons
    $('btn-tl-add-scene').addEventListener('click', addNewScene);
    $('btn-add-scene').addEventListener('click', addNewScene);
    $('btn-tl-auto-pace').addEventListener('click', () => {
      project.scenes.forEach((sc) => {
        sc.duration = CutlineTemplates.estimateDuration(sc.narration);
      });
      saveProject();
      renderTimeline();
      renderClipInspector();
      toast('Synced all clip durations to narration!', 'ok');
    });

    // Inspector tabs
    document.querySelectorAll('.itab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.itab').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        document.querySelectorAll('.ipanel').forEach((p) => p.classList.toggle('active', p.id === `ipanel-${btn.dataset.itab}`));
        if (btn.dataset.itab === 'scene') renderClipInspector();
      });
    });

    // Grade sliders
    ['contrast', 'saturation', 'brightness', 'grain', 'vignette'].forEach((key) => {
      $(`slider-${key}`).addEventListener('input', (e) => {
        project.grade[key] = Number(e.target.value);
        $(`val-${key}`).textContent = `${e.target.value}%`;
        saveProject();
        editor.renderAt(editor.currentTime);
      });
    });
    $('toggle-letterbox').addEventListener('change', (e) => {
      project.grade.letterbox = e.target.checked;
      saveProject();
      editor.renderAt(editor.currentTime);
    });

    // Captions controls
    $('slider-caption-size').addEventListener('input', (e) => {
      project.captions.size = Number(e.target.value);
      $('val-caption-size').textContent = `${e.target.value}%`;
      saveProject();
      editor.renderAt(editor.currentTime);
    });
    $('select-caption-pos').addEventListener('change', (e) => {
      project.captions.position = e.target.value;
      saveProject();
      editor.renderAt(editor.currentTime);
    });
    $('toggle-chapters').addEventListener('change', (e) => {
      project.captions.showChapters = e.target.checked;
      saveProject();
      editor.renderAt(editor.currentTime);
    });
    $('toggle-word-highlight').addEventListener('change', (e) => {
      project.captions.wordHighlight = e.target.checked;
      saveProject();
      editor.renderAt(editor.currentTime);
    });
    $('toggle-frame-border').addEventListener('change', (e) => {
      project.captions.frameBorder = e.target.checked;
      saveProject();
      editor.renderAt(editor.currentTime);
    });

    // Audio controls
    $('slider-music-vol').addEventListener('input', (e) => {
      project.audio.musicVol = Number(e.target.value);
      $('val-music-vol').textContent = `${e.target.value}%`;
      CutlineAudio.updateDucking(false, project.audio);
      saveProject();
    });
    $('toggle-ducking').addEventListener('change', (e) => { project.audio.ducking = e.target.checked; saveProject(); });
    $('toggle-sfx').addEventListener('change', (e) => { project.audio.sfx = e.target.checked; saveProject(); });
    $('select-vo-mode').addEventListener('change', (e) => {
      project.audio.voMode = e.target.value;
      $('vo-tts-controls').classList.toggle('hidden', e.target.value !== 'tts');
      saveProject();
    });
    $('select-tts-voice').addEventListener('change', (e) => { project.audio.voiceName = e.target.value; saveProject(); });
    $('slider-tts-rate').addEventListener('input', (e) => {
      project.audio.ttsRate = Number(e.target.value);
      $('val-tts-rate').textContent = `${(Number(e.target.value) / 100).toFixed(2)}×`;
      saveProject();
    });
    $('btn-test-voice').addEventListener('click', () => {
      CutlineAudio.speakScene(project.scenes[selectedSceneIdx]?.narration || 'This is a preview of your documentary voiceover.', project.audio);
    });

    $('input-music-file').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      CutlineAudio.setCustomMusic(URL.createObjectURL(f));
      $('music-file-label').textContent = `Custom music loaded: ${f.name}`;
      $('btn-clear-music').classList.remove('hidden');
      toast('Custom music track loaded!', 'ok');
    });
    $('btn-clear-music').addEventListener('click', () => {
      CutlineAudio.setCustomMusic(null);
      $('music-file-label').textContent = 'Using built-in royalty-free atmospheric score.';
      $('btn-clear-music').classList.add('hidden');
    });

    $('input-vo-file').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      CutlineAudio.setVoiceoverFile(URL.createObjectURL(f));
      project.audio.voMode = 'upload';
      $('select-vo-mode').value = 'upload';
      $('vo-tts-controls').classList.add('hidden');
      $('vo-file-label').textContent = `Loaded voiceover: ${f.name}`;
      $('btn-clear-vo').classList.remove('hidden');
      saveProject();
      toast('Voiceover audio ready for preview & export!', 'ok');
    });
    $('btn-clear-vo').addEventListener('click', () => {
      CutlineAudio.setVoiceoverFile(null);
      project.audio.voMode = 'tts';
      $('select-vo-mode').value = 'tts';
      $('vo-tts-controls').classList.remove('hidden');
      $('vo-file-label').textContent = 'No custom voiceover file loaded.';
      $('btn-clear-vo').classList.add('hidden');
      saveProject();
    });

    // Mic Voiceover Recorder
    $('btn-record-vo').addEventListener('click', async () => {
      if (micRecorder && micRecorder.state === 'recording') {
        micRecorder.stop();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micChunks = [];
        micRecorder = new MediaRecorder(stream);
        micRecorder.ondataavailable = (ev) => { if (ev.data.size) micChunks.push(ev.data); };
        micRecorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(micChunks, { type: 'audio/webm' });
          CutlineAudio.setVoiceoverFile(URL.createObjectURL(blob));
          project.audio.voMode = 'upload';
          $('select-vo-mode').value = 'upload';
          $('vo-tts-controls').classList.add('hidden');
          $('vo-file-label').textContent = 'Recorded microphone narration ready!';
          $('btn-clear-vo').classList.remove('hidden');
          $('btn-record-vo').textContent = 'Record Mic';
          saveProject();
          toast('Voiceover recorded!', 'ok');
        };
        micRecorder.start();
        $('btn-record-vo').textContent = 'Stop Rec ●';
        toast('Recording microphone — tap again to stop');
      } catch {
        toast('Microphone permission denied or unavailable.', 'err');
      }
    });

    // Script Studio
    $('btn-script-mode-wizard').addEventListener('click', () => {
      $('btn-script-mode-wizard').classList.add('active');
      $('btn-script-mode-paste').classList.remove('active');
      $('script-wizard-panel').classList.remove('hidden');
      $('script-paste-panel').classList.add('hidden');
    });
    $('btn-script-mode-paste').addEventListener('click', () => {
      $('btn-script-mode-paste').classList.add('active');
      $('btn-script-mode-wizard').classList.remove('active');
      $('script-paste-panel').classList.remove('hidden');
      $('script-wizard-panel').classList.add('hidden');
    });

    $('btn-generate-script').addEventListener('click', async () => {
      const topic = $('wiz-topic').value.trim();
      if (!topic) {
        toast('Type a topic first so Cutline knows what story to write!', 'err');
        $('wiz-topic').focus();
        return;
      }
      const opts = {
        topic,
        style: $('wiz-style').value,
        format: $('wiz-format').value,
        duration: Number($('wiz-duration').value),
        tone: $('wiz-tone').value,
        audience: $('wiz-audience').value.trim()
      };
      const keys = CutlineAPI.loadKeys();
      const btn = $('btn-generate-script');
      btn.disabled = true;
      btn.querySelector('span').textContent = keys.gemini ? 'Writing with Gemini AI...' : 'Building Storyboard...';
      try {
        let newProj;
        if (keys.gemini) {
          try {
            newProj = await CutlineAPI.generateScriptWithGemini(opts, keys.gemini);
            toast('Script generated with Gemini AI!', 'ok');
          } catch (err) {
            console.warn(err);
            newProj = CutlineTemplates.localGenerateScript(opts);
            toast('Gemini busy/unavailable — built storyboard using local engine.', 'err');
          }
        } else {
          newProj = CutlineTemplates.localGenerateScript(opts);
          toast('Storyboard created! Add a Gemini key in Setup for custom AI writing.', 'ok');
        }
        loadNewProject(newProj);
        setTab('scenes');
      } finally {
        btn.disabled = false;
        btn.querySelector('span').textContent = 'Generate Script & Storyboard';
      }
    });

    $('btn-split-script').addEventListener('click', () => {
      const text = $('paste-script-text').value.trim();
      if (!text) {
        toast('Paste your script first.', 'err');
        return;
      }
      const newProj = CutlineTemplates.splitScriptToProject({
        title: $('paste-title').value.trim(),
        rawText: text,
        format: $('paste-format').value,
        style: $('paste-style').value
      });
      loadNewProject(newProj);
      toast(`Split into ${newProj.scenes.length} timed scenes!`, 'ok');
      setTab('scenes');
    });

    // AI Video Prompts Controls
    $('input-style-lock').addEventListener('input', (e) => {
      project.styleLock = e.target.value;
      saveProject();
      renderPromptsView();
    });
    $('select-prompt-model').addEventListener('change', renderPromptsView);
    $('select-model-budget').addEventListener('change', renderPromptsView);

    // Media Modal
    $('btn-close-media-modal').addEventListener('click', closeMediaModal);
    $('media-modal').addEventListener('click', (e) => { if (e.target.id === 'media-modal') closeMediaModal(); });
    document.querySelectorAll('.mtab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mtab').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.mpanel').forEach((p) => p.classList.toggle('active', p.id === `mpanel-${btn.dataset.mtab}`));
      });
    });
    $('btn-stock-search').addEventListener('click', runStockSearch);
    $('stock-query').addEventListener('keydown', (e) => { if (e.key === 'Enter') runStockSearch(); });

    $('btn-gen-ai-img').addEventListener('click', () => {
      const prompt = $('ai-img-prompt').value.trim();
      if (!prompt) return;
      const btn = $('btn-gen-ai-img');
      btn.disabled = true;
      btn.textContent = 'Generating...';
      $('ai-img-note').textContent = 'Requesting free AI image (may take 5–15 seconds)...';
      pendingAiImageUrl = CutlineAPI.buildPollinationsUrl(prompt, project.aspect);
      const img = $('ai-img-el');
      img.onload = () => {
        $('ai-img-preview').classList.remove('hidden');
        $('ai-img-note').textContent = 'Generated! Tap "Use in Scene" to place it on your timeline.';
        btn.disabled = false;
        btn.textContent = 'Generate Free AI Still';
      };
      img.onerror = () => {
        $('ai-img-note').textContent = 'Free image server is currently busy. Try again or upload an image from your phone.';
        btn.disabled = false;
        btn.textContent = 'Generate Free AI Still';
      };
      img.src = pendingAiImageUrl;
    });
    $('btn-use-ai-img').addEventListener('click', () => {
      if (pendingAiImageUrl) applyMediaToScene(mediaTargetIdx, 'image', pendingAiImageUrl);
    });
    $('input-scene-media-file').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      applyUploadedFileToScene(mediaTargetIdx, f);
    });

    // Export Modal
    $('btn-open-export').addEventListener('click', openExportModal);
    $('btn-close-export-modal').addEventListener('click', () => {
      if (!editor.isExporting) $('export-modal').classList.add('hidden');
    });
    $('btn-cancel-export').addEventListener('click', () => editor.cancelExport());
    $('btn-start-export').addEventListener('click', async () => {
      $('btn-start-export').classList.add('hidden');
      $('btn-cancel-export').classList.remove('hidden');
      $('export-progress').classList.remove('hidden');
      try {
        const res = await editor.exportVideo({
          quality: Number($('export-quality').value),
          fps: Number($('export-fps').value),
          onProgress: (pct, msg) => {
            $('export-progress-fill').style.width = `${pct}%`;
            $('export-pct').textContent = `${pct}%`;
            $('export-status-text').textContent = msg;
          }
        });
        if (res && res.blob) {
          const url = URL.createObjectURL(res.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = res.filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          toast(`Exported ${res.filename}!`, 'ok');
          $('export-modal').classList.add('hidden');
        } else {
          toast('Export cancelled.');
        }
      } catch (err) {
        toast(err.message || 'Export failed', 'err');
      } finally {
        $('btn-start-export').classList.remove('hidden');
        $('btn-cancel-export').classList.add('hidden');
      }
    });

    // Setup Keys & Backup
    $('btn-save-keys').addEventListener('click', () => {
      CutlineAPI.saveKeys({
        gemini: $('key-gemini').value,
        pexels: $('key-pexels').value,
        pixabay: $('key-pixabay').value
      });
      refreshKeyStatuses();
      toast('Keys saved privately on this device!', 'ok');
    });
    $('btn-clear-keys').addEventListener('click', () => {
      CutlineAPI.clearKeys();
      refreshKeyStatuses();
      toast('Cleared saved API keys.');
    });
    $('btn-test-gemini').addEventListener('click', async () => {
      const msgEl = $('gemini-test-msg');
      msgEl.style.color = 'var(--text-sec)';
      msgEl.textContent = 'Testing Gemini connection...';
      try {
        const model = await CutlineAPI.testGemini($('key-gemini').value.trim());
        msgEl.style.color = 'var(--ok)';
        msgEl.textContent = `Connected! Using ${model}. Don't forget to tap Save Keys below.`;
        toast(`Gemini connected (${model})!`, 'ok');
      } catch (e) {
        msgEl.style.color = 'var(--danger)';
        msgEl.textContent = `Failed: ${e.message}`;
        if (/ACCESS_TOKEN_TYPE_UNSUPPORTED|401/.test(e.message)) {
          msgEl.textContent += ' — Fix: In Google Cloud Console → Credentials → click your AQ. key → under API restrictions, switch "Gemini API" to "Generative Language API" (or create a fresh key in a new AI Studio project).';
        }
        toast('Gemini test failed — see message under the box.', 'err');
      }
    });
    $('btn-test-pexels').addEventListener('click', async () => {
      try {
        await CutlineAPI.testPexels($('key-pexels').value.trim());
        toast('Pexels key works!', 'ok');
      } catch (e) { toast(`Pexels test failed (${e.message})`, 'err'); }
    });
    $('btn-test-pixabay').addEventListener('click', async () => {
      try {
        await CutlineAPI.testPixabay($('key-pixabay').value.trim());
        toast('Pixabay key works!', 'ok');
      } catch (e) { toast(`Pixabay test failed (${e.message})`, 'err'); }
    });

    $('btn-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(project.title || 'cutline-project').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
      a.click();
      toast('Project backup downloaded!', 'ok');
    });
    $('input-import-json').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (parsed && Array.isArray(parsed.scenes)) {
            loadNewProject(parsed);
            toast('Project imported!', 'ok');
            setTab('studio');
          }
        } catch { toast('Invalid project file.', 'err'); }
      };
      reader.readAsText(f);
    });
    $('btn-reset-demo').addEventListener('click', () => {
      loadNewProject(CutlineTemplates.createDemoProject());
      toast('Reloaded demo documentary!', 'ok');
      setTab('studio');
    });

    // Android PWA Install Prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      $('btn-install-pwa').classList.remove('hidden');
      $('btn-install-top').classList.remove('hidden');
    });
    const runInstall = async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('btn-install-pwa').classList.add('hidden');
      $('btn-install-top').classList.add('hidden');
    };
    $('btn-install-pwa').addEventListener('click', runInstall);
    $('btn-install-top').addEventListener('click', runInstall);
  }

  function init() {
    project = loadProject();
    editor = new CutlineEditor($('preview-canvas'));
    editor.onTimeUpdate = (t, total) => {
      $('timecode-display').textContent = `${fmtTime(t)} / ${fmtTime(total)}`;
      $('timeline-scrubber').value = total > 0 ? Math.round((t / total) * 1000) : 0;
    };
    editor.onSceneChange = (idx) => {
      selectedSceneIdx = idx;
      renderTimeline();
    };
    editor.onEnded = () => updatePlayButton(false);

    editor.setProject(project);
    syncAspectUI();
    renderLutGrid();
    syncGradeControls();
    renderCaptionStyleGrid();
    syncCaptionControls();
    renderMusicMoodGrid();
    syncAudioControls();
    renderTimeline();
    renderClipInspector();
    renderStarters();
    refreshKeyStatuses();
    bindEvents();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
