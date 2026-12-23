/* Cutline Studio — Free Client-Side API Integrations (Gemini, Pexels, Pixabay, Pollinations) */
(function (global) {
  const KEYS_STORAGE = 'cutline_api_keys_v1';
  const GEMINI_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite'
  ];

  function loadKeys() {
    try {
      return JSON.parse(localStorage.getItem(KEYS_STORAGE) || '{}');
    } catch {
      return {};
    }
  }

  function saveKeys(keys) {
    localStorage.setItem(KEYS_STORAGE, JSON.stringify({
      gemini: (keys.gemini || '').trim(),
      pexels: (keys.pexels || '').trim(),
      pixabay: (keys.pixabay || '').trim()
    }));
  }

  function clearKeys() {
    localStorage.removeItem(KEYS_STORAGE);
  }

  async function extractGoogleError(res) {
    let detail = '';
    try {
      const data = await res.json();
      detail = data?.error?.message || data?.error?.status || '';
      const reason = data?.error?.details?.[0]?.reason;
      if (reason && !detail.includes(reason)) {
        detail = detail ? `${reason}: ${detail}` : reason;
      }
    } catch {
      try {
        detail = (await res.text()).slice(0, 140);
      } catch {}
    }
    return detail ? `HTTP ${res.status} — ${detail}` : `HTTP ${res.status}`;
  }

  async function callGemini(body, apiKey, modelOverride) {
    const cleanKey = (apiKey || '').trim();
    if (!cleanKey) throw new Error('Paste your Gemini API key first.');

    const models = modelOverride ? [modelOverride] : GEMINI_MODELS;
    let lastErr = 'Request failed';

    for (const model of models) {
      const baseUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      // Try recommended x-goog-api-key header first (standard for new AQ. auth keys),
      // then fall back to ?key= query param in case an edge/proxy prefers it.
      for (const useHeader of [true, false]) {
        const url = useHeader ? baseUrl : `${baseUrl}?key=${encodeURIComponent(cleanKey)}`;
        const headers = { 'Content-Type': 'application/json' };
        if (useHeader) headers['x-goog-api-key'] = cleanKey;

        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body)
        });

        if (res.ok) {
          return { data: await res.json(), model };
        }

        const errText = await extractGoogleError(res);
        lastErr = `${model}: ${errText}`;

        // Only retry with query param on 401/404; otherwise move on or abort
        if (res.status !== 401 && res.status !== 404) {
          break;
        }
      }

      // If key itself is rejected as invalid/unauthenticated, stop trying other models
      if (/API_KEY_INVALID|ACCESS_TOKEN_TYPE_UNSUPPORTED|HTTP 401/.test(lastErr)) {
        break;
      }
    }

    throw new Error(lastErr);
  }

  async function testGemini(apiKey) {
    const { model } = await callGemini(
      { contents: [{ parts: [{ text: 'Reply with the single word: OK' }] }] },
      apiKey
    );
    return model;
  }

  async function generateScriptWithGemini(opts, apiKey) {
    const sceneCount = opts.duration <= 35 ? 4 : opts.duration <= 75 ? 6 : opts.duration <= 140 ? 8 : 10;
    const prompt = `You are a top documentary scriptwriter for faceless YouTube & Reels storytelling.
Write an atmospheric, hook-driven ${opts.style} script about: "${opts.topic}".
Target format: ${opts.format}. Target total length: ~${opts.duration} seconds across EXACTLY ${sceneCount} scenes.
Tone: ${opts.tone}. Audience/notes: ${opts.audience || 'global English audience, simple crisp language, vivid imagery'}.

Return ONLY valid JSON with this exact shape (no markdown fences, no extra commentary):
{
  "title": "Short compelling title",
  "styleLock": "One concise visual style line keeping all AI clips looking like one film",
  "scenes": [
    {
      "chapter": "01 · SHORT TAG",
      "narration": "1-2 punchy spoken sentences",
      "keywords": "3-5 concrete visual words for Pexels stock footage",
      "visualPrompt": "Detailed cinematic shot description for an AI video model (subject, setting, lighting, mood)",
      "motion": "zoom-in | zoom-out | pan-left | pan-right | drift-up | static",
      "transition": "crossfade | dip-black | cut | zoom"
    }
  ]
}`;

    const { data } = await callGemini(
      {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json'
        }
      },
      apiKey
    );

    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const jsonText = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.scenes) || !parsed.scenes.length) {
      throw new Error('Unexpected response format from Gemini');
    }

    const stockImgs = ['./assets/scene-1.jpg', './assets/scene-2.jpg', './assets/scene-3.jpg', './assets/scene-4.jpg'];
    const p = global.CutlineTemplates.createDemoProject();
    p.id = 'proj-' + Date.now();
    p.title = parsed.title || opts.topic;
    p.aspect = opts.format === '9:16' ? '9:16' : '16:9';
    p.style = opts.style;
    p.styleLock = parsed.styleLock || p.styleLock;
    p.audio.mood = opts.style === 'history' || opts.style === 'storytelling' ? 'nostalgia' : opts.style === 'mystery' ? 'mystery' : 'tension';
    p.grade.lut = opts.style === 'history' ? 'archival-16mm' : opts.style === 'science' ? 'midnight' : opts.style === 'mystery' ? 'noir-doc' : 'teal-amber';
    if (opts.format === '9:16') {
      p.captions.style = 'kinetic-bold';
      p.captions.position = 'lower-mid';
    }
    const validMotions = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift-up', 'static'];
    const validTrans = ['crossfade', 'dip-black', 'cut', 'zoom'];
    p.scenes = parsed.scenes.map((s, i) => ({
      id: `sc-${Date.now()}-${i}`,
      chapter: s.chapter || `${String(i + 1).padStart(2, '0')} · BEAT`,
      narration: s.narration || '',
      keywords: s.keywords || opts.topic,
      visualPrompt: s.visualPrompt || s.narration || '',
      mediaType: 'image',
      mediaUrl: stockImgs[i % stockImgs.length],
      duration: global.CutlineTemplates.estimateDuration(s.narration || ''),
      motion: validMotions.includes(s.motion) ? s.motion : 'zoom-in',
      transition: validTrans.includes(s.transition) ? s.transition : 'crossfade'
    }));
    return p;
  }

  async function searchPexels(query, type, aspect, apiKey) {
    const orientation = aspect === '9:16' ? 'portrait' : 'landscape';
    if (type === 'videos') {
      const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=12&orientation=${orientation}`;
      const res = await fetch(url, { headers: { Authorization: apiKey } });
      if (!res.ok) throw new Error(`Pexels HTTP ${res.status}`);
      const data = await res.json();
      return (data.videos || []).map((v) => {
        const files = (v.video_files || []).filter((f) => f.file_type === 'video/mp4').sort((a, b) => (a.width || 0) - (b.width || 0));
        const pick = files.find((f) => (f.width || 0) >= 720 && (f.width || 0) <= 1920) || files[files.length - 1];
        return {
          id: `px-v-${v.id}`,
          source: 'Pexels',
          mediaType: 'video',
          thumb: v.image,
          url: pick ? pick.link : '',
          duration: v.duration || 6
        };
      }).filter((x) => x.url);
    } else {
      const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=12&orientation=${orientation}`;
      const res = await fetch(url, { headers: { Authorization: apiKey } });
      if (!res.ok) throw new Error(`Pexels HTTP ${res.status}`);
      const data = await res.json();
      return (data.photos || []).map((p) => ({
        id: `px-p-${p.id}`,
        source: 'Pexels',
        mediaType: 'image',
        thumb: p.src?.medium || p.src?.small,
        url: p.src?.large2x || p.src?.large || p.src?.original
      })).filter((x) => x.url);
    }
  }

  async function searchPixabay(query, type, aspect, apiKey) {
    if (type === 'videos') {
      const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&per_page=12&safesearch=true`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}`);
      const data = await res.json();
      return (data.hits || []).map((v) => {
        const vid = v.videos?.medium || v.videos?.large || v.videos?.small;
        return {
          id: `pb-v-${v.id}`,
          source: 'Pixabay',
          mediaType: 'video',
          thumb: vid?.thumbnail || '',
          url: vid?.url || '',
          duration: v.duration || 6
        };
      }).filter((x) => x.url && x.thumb);
    } else {
      const orientation = aspect === '9:16' ? 'vertical' : 'horizontal';
      const url = `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&per_page=12&image_type=photo&orientation=${orientation}&safesearch=true`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}`);
      const data = await res.json();
      return (data.hits || []).map((p) => ({
        id: `pb-p-${p.id}`,
        source: 'Pixabay',
        mediaType: 'image',
        thumb: p.webformatURL,
        url: p.largeImageURL || p.webformatURL
      })).filter((x) => x.url);
    }
  }

  async function testPexels(apiKey) {
    const res = await fetch('https://api.pexels.com/v1/search?query=ocean&per_page=1', {
      headers: { Authorization: apiKey }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  }

  async function testPixabay(apiKey) {
    const res = await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=ocean&per_page=3`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  }

  function buildPollinationsUrl(prompt, aspect) {
    const w = aspect === '9:16' ? 720 : 1280;
    const h = aspect === '9:16' ? 1280 : 720;
    const seed = Math.floor(Math.random() * 999999);
    return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${w}&height=${h}&seed=${seed}&nologo=true`;
  }

  global.CutlineAPI = {
    GEMINI_MODELS,
    loadKeys,
    saveKeys,
    clearKeys,
    testGemini,
    testPexels,
    testPixabay,
    generateScriptWithGemini,
    searchPexels,
    searchPixabay,
    buildPollinationsUrl
  };
})(window);
