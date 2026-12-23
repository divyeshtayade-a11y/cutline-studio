/* Cutline Studio — Starter Documentaries, LUTs & Built-in Script Engine */
(function (global) {
  const LUTS = [
    {
      id: 'noir-doc',
      name: 'Noir Doc',
      filter: 'contrast(1.08) saturate(0.72) brightness(0.95)',
      tint: 'rgba(18, 22, 28, 0.14)',
      defaults: { contrast: 108, saturation: 72, brightness: 95, grain: 24, vignette: 46 }
    },
    {
      id: 'teal-amber',
      name: 'Teal & Amber',
      filter: 'contrast(1.10) saturate(0.96) brightness(0.96)',
      tint: 'rgba(14, 48, 56, 0.12)',
      highlightTint: 'rgba(232, 168, 56, 0.08)',
      defaults: { contrast: 110, saturation: 96, brightness: 96, grain: 18, vignette: 38 }
    },
    {
      id: 'archival-16mm',
      name: '16mm Archive',
      filter: 'contrast(1.02) saturate(0.68) sepia(0.28) brightness(0.98)',
      tint: 'rgba(92, 68, 36, 0.12)',
      defaults: { contrast: 102, saturation: 68, brightness: 98, grain: 42, vignette: 52 }
    },
    {
      id: 'midnight',
      name: 'Midnight',
      filter: 'contrast(1.12) saturate(0.78) brightness(0.90) hue-rotate(-8deg)',
      tint: 'rgba(12, 22, 46, 0.18)',
      defaults: { contrast: 112, saturation: 78, brightness: 90, grain: 20, vignette: 50 }
    },
    {
      id: 'editorial',
      name: 'Editorial',
      filter: 'contrast(1.06) saturate(0.92) brightness(1.0)',
      tint: 'rgba(0, 0, 0, 0)',
      defaults: { contrast: 106, saturation: 92, brightness: 100, grain: 8, vignette: 24 }
    },
    {
      id: 'raw',
      name: 'Raw Natural',
      filter: 'contrast(1.0) saturate(1.0) brightness(1.0)',
      tint: 'rgba(0, 0, 0, 0)',
      defaults: { contrast: 100, saturation: 100, brightness: 100, grain: 0, vignette: 12 }
    }
  ];

  const CAPTION_STYLES = [
    { id: 'doc-clean', name: 'Doc Clean', desc: 'Crisp serif/sans subtitle bar' },
    { id: 'kinetic-bold', name: 'Kinetic Bold', desc: 'Reels word-highlight pop' },
    { id: 'boxed-amber', name: 'Lower Box', desc: 'Editorial translucent pill' },
    { id: 'off', name: 'Off', desc: 'No burnt-in captions' }
  ];

  const MUSIC_MOODS = [
    { id: 'tension', name: 'Investigative', desc: 'Low pulse & dark drone' },
    { id: 'mystery', name: 'Sea Fog', desc: 'Haunting minor pads' },
    { id: 'nostalgia', name: 'Archive', desc: 'Warm reflective chords' },
    { id: 'none', name: 'Silent', desc: 'No built-in score' }
  ];

  function createDemoProject() {
    return {
      id: 'demo-lighthouse',
      title: 'The Lighthouse That Answered Back',
      aspect: '16:9',
      style: 'documentary',
      styleLock: '35mm Kodak Vision3 film, cold overcast Atlantic light, warm tungsten practical glows, documentary realism, no text',
      grade: {
        lut: 'teal-amber',
        contrast: 108,
        saturation: 86,
        brightness: 96,
        grain: 22,
        vignette: 42,
        letterbox: false
      },
      captions: {
        style: 'doc-clean',
        size: 100,
        position: 'bottom',
        showChapters: true,
        wordHighlight: true,
        frameBorder: false
      },
      audio: {
        mood: 'mystery',
        musicVol: 42,
        ducking: true,
        sfx: true,
        voMode: 'tts',
        ttsRate: 94,
        voiceName: ''
      },
      scenes: [
        {
          id: 'sc-1',
          chapter: '01 · THE SIGNAL',
          narration: 'In November 1974, a brutalist stone lighthouse off the northern coast flashed a warning pattern nobody had programmed.',
          keywords: 'stormy stone lighthouse ocean fog dusk',
          visualPrompt: 'Solitary brutalist stone lighthouse towering over dark stormy North Atlantic ocean cliffs at dusk, thick drifting sea fog, faint warm amber beam piercing slate gray clouds',
          mediaType: 'image',
          mediaUrl: './assets/scene-1.jpg',
          duration: 6.5,
          motion: 'zoom-in',
          transition: 'dip-black'
        },
        {
          id: 'sc-2',
          chapter: '02 · THE RECORDING',
          narration: 'Inside the abandoned radio room, an analog tape reel had started spinning on its own, capturing three slow pulses of static.',
          keywords: 'abandoned vintage radio room vacuum tubes tape reel',
          visualPrompt: 'Close-up inside an abandoned 1960s maritime radio room, dusty brass analog dials, glowing warm tungsten vacuum tubes, coiled magnetic tape reel slowly turning in shafts of moonlight',
          mediaType: 'image',
          mediaUrl: './assets/scene-2.jpg',
          duration: 6.5,
          motion: 'pan-right',
          transition: 'crossfade'
        },
        {
          id: 'sc-3',
          chapter: '03 · THE COAST ROAD',
          narration: 'By midnight, an investigator drove the narrow basalt highway alone through blinding fog, searching for whoever still held the key.',
          keywords: 'misty coastal cliff road car headlights night aerial',
          visualPrompt: 'Aerial shot of a misty narrow coastal road winding beside dark basalt cliffs and white crashing sea foam at blue hour, a single pair of warm car headlights cutting through fog',
          mediaType: 'image',
          mediaUrl: './assets/scene-3.jpg',
          duration: 6.5,
          motion: 'zoom-out',
          transition: 'crossfade'
        },
        {
          id: 'sc-4',
          chapter: '04 · FIRST LIGHT',
          narration: 'When dawn finally broke, the lighthouse was empty. The logbook lay open to a single line: Wait until the tide turns.',
          keywords: 'lonely silhouette wooden pier foggy ocean dawn',
          visualPrompt: 'Solitary silhouetted figure in a dark raincoat standing at the end of a weathered wooden pier overlooking mirror-still foggy ocean at dawn, subtle golden glow breaking through slate clouds',
          mediaType: 'image',
          mediaUrl: './assets/scene-4.jpg',
          duration: 6.5,
          motion: 'drift-up',
          transition: 'dip-black'
        }
      ]
    };
  }

  const STARTERS = [
    {
      id: 'demo-lighthouse',
      tag: 'Mystery · 16:9',
      title: 'The Lighthouse That Answered Back',
      desc: 'Atmospheric 4-scene documentary with built-in cinema stills ready to play & export.',
      build: () => createDemoProject()
    },
    {
      id: 'starter-stepwell',
      tag: 'Hidden History · 9:16',
      title: 'The Underground Palace That Cools Itself',
      desc: 'Fast vertical faceless Reel exploring ancient Indian stepwell architecture.',
      build: () => {
        const p = createDemoProject();
        p.id = 'starter-stepwell-' + Date.now();
        p.title = 'The Underground Palace That Cools Itself';
        p.aspect = '9:16';
        p.style = 'history';
        p.audio.mood = 'nostalgia';
        p.grade.lut = 'archival-16mm';
        p.captions.style = 'kinetic-bold';
        p.captions.position = 'lower-mid';
        p.styleLock = 'warm sandstone geometry, soft golden dust rays, 35mm architectural documentary realism, no text';
        p.scenes = [
          {
            id: 'sw-1',
            chapter: 'HOOK',
            narration: 'Long before electricity existed, engineers in western India built upside-down palaces underground just to trap cool air.',
            keywords: 'ancient stone stepwell architecture sunlight shadows india',
            visualPrompt: 'Slow vertical glide down symmetrical ancient carved sandstone stepwell stairs descending into cool emerald water, golden sunbeams cutting shadows',
            mediaType: 'image',
            mediaUrl: './assets/scene-1.jpg',
            duration: 6,
            motion: 'zoom-in',
            transition: 'crossfade'
          },
          {
            id: 'sw-2',
            chapter: 'THE DESIGN',
            narration: 'Every descending tier dropped the temperature several degrees, turning scorching desert heat into silent shade.',
            keywords: 'geometric stone stairs shadows warm light',
            visualPrompt: 'Close architectural study of weathered carved stone steps and cooling shadows in an ancient subterranean monument, gentle dust floating in light',
            mediaType: 'image',
            mediaUrl: './assets/scene-2.jpg',
            duration: 6,
            motion: 'pan-left',
            transition: 'crossfade'
          },
          {
            id: 'sw-3',
            chapter: 'THE LEGACY',
            narration: 'When monsoon clouds vanished for months, these quiet stairways kept entire towns alive.',
            keywords: 'desert monsoon clouds ancient ruins aerial',
            visualPrompt: 'High atmospheric shot of arid ancient stone ruins under dramatic drifting monsoon clouds at twilight, warm lantern glow along pathways',
            mediaType: 'image',
            mediaUrl: './assets/scene-3.jpg',
            duration: 6,
            motion: 'zoom-out',
            transition: 'dip-black'
          }
        ];
        return p;
      }
    },
    {
      id: 'starter-silent-internet',
      tag: 'Investigative · 16:9',
      title: 'What Happens When the Cables Go Dark',
      desc: 'Tension-building explainer on undersea fiber-optic cables & modern fragility.',
      build: () => {
        const p = createDemoProject();
        p.id = 'starter-cables-' + Date.now();
        p.title = 'What Happens When the Cables Go Dark';
        p.aspect = '16:9';
        p.style = 'science';
        p.audio.mood = 'tension';
        p.grade.lut = 'midnight';
        p.styleLock = 'deep slate-blue ocean realism, crisp documentary cinematography, subtle cold highlights, no text';
        p.scenes = [
          {
            id: 'cb-1',
            chapter: '01 · BENEATH THE WAVES',
            narration: 'Nearly everything we send across continents travels not through satellites in space, but inside cables thinner than a garden hose.',
            keywords: 'dark ocean waves storm aerial deep blue',
            visualPrompt: 'Vast dark North Atlantic ocean swells seen from low aerial altitude under overcast sky, brooding cinematic scale',
            mediaType: 'image',
            mediaUrl: './assets/scene-1.jpg',
            duration: 6.5,
            motion: 'zoom-in',
            transition: 'dip-black'
          },
          {
            id: 'cb-2',
            chapter: '02 · FRAGILE THREADS',
            narration: 'Buried across silent trenches miles beneath ships and anchors, they flicker with pulses of light every millisecond.',
            keywords: 'server room fiber optic cables glowing dark',
            visualPrompt: 'Moody macro shot of vintage analog monitoring gauges and faintly glowing signal relays in a dimly lit maritime communications vault',
            mediaType: 'image',
            mediaUrl: './assets/scene-2.jpg',
            duration: 6.5,
            motion: 'pan-right',
            transition: 'crossfade'
          },
          {
            id: 'cb-3',
            chapter: '03 · THE QUIET RISK',
            narration: 'Only a handful of repair vessels on Earth know how to pull one up from the abyss and splice the world back together.',
            keywords: 'lonely ocean horizon fog pier dusk',
            visualPrompt: 'Lone observer watching a vast foggy sea horizon at dusk, quiet atmospheric reflection, faint amber sliver on the waterline',
            mediaType: 'image',
            mediaUrl: './assets/scene-4.jpg',
            duration: 6.5,
            motion: 'drift-up',
            transition: 'dip-black'
          }
        ];
        return p;
      }
    }
  ];

  function estimateDuration(text) {
    const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.min(12, Math.max(4, Math.round((words / 2.25 + 1.0) * 2) / 2));
  }

  function extractKeywords(text, style) {
    const stop = new Set(['the','a','an','and','or','but','in','on','at','to','for','of','with','by','is','was','were','are','be','been','it','that','this','from','as','into','only','when','then','they','them','their','there','we','our','you','your','had','have','has','not','no','never','what','how','why','who','just','even','about','after','before','over','under','until','while','through','more','most','some','every','each','one','two','three']);
    const words = (text || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 3 && !stop.has(w));
    const unique = [...new Set(words)].slice(0, 4);
    const moodWord = style === 'mystery' ? 'foggy moody' : style === 'history' ? 'archival vintage' : style === 'storytelling' ? 'cinematic warm' : 'documentary';
    return (unique.length ? unique.join(' ') + ' ' : '') + moodWord;
  }

  function localGenerateScript({ topic, style, format, duration, tone, audience }) {
    const cleanTopic = (topic || 'An Unforgotten Place').trim();
    const sceneCount = duration <= 35 ? 4 : duration <= 75 ? 6 : duration <= 140 ? 8 : 10;
    const stockImgs = ['./assets/scene-1.jpg', './assets/scene-2.jpg', './assets/scene-3.jpg', './assets/scene-4.jpg'];
    const motions = ['zoom-in', 'pan-right', 'zoom-out', 'drift-up', 'pan-left', 'static'];

    const beats = [
      {
        chapter: '01 · THE HOOK',
        narration: `Most people pass right by the story of ${cleanTopic} without noticing the one detail that changes everything.`
      },
      {
        chapter: '02 · WHERE IT BEGINS',
        narration: `To understand how ${cleanTopic} unfolded, you have to step back to the quiet evening before the records suddenly shifted.`
      },
      {
        chapter: '03 · THE FIRST CLUE',
        narration: `Archived notes, faded photographs, and eyewitness fragments point to a pattern nobody expected to find.`
      },
      {
        chapter: '04 · THE TURNING POINT',
        narration: `Then came the moment that defied simple explanation — leaving investigators staring at silence where answers should have been.`
      },
      {
        chapter: '05 · BEHIND THE SURFACE',
        narration: `What makes ${cleanTopic} stay with us isn't just what happened, but what ordinary people chose to hide afterward.`
      },
      {
        chapter: '06 · THE SECOND LOOK',
        narration: `Years later, modern observers returned with sharper tools and fresh questions — only to realize the mystery ran even deeper.`
      },
      {
        chapter: '07 · THE UNSAID DETAIL',
        narration: `Between the official timeline and the lived memory lies a gap wide enough to swallow the entire truth.`
      },
      {
        chapter: '08 · FINAL ECHO',
        narration: `Today, traces of ${cleanTopic} remain almost untouched — waiting quietly for someone willing to look closer.`
      },
      {
        chapter: '09 · THE QUESTION',
        narration: `If you had been standing there in that exact hour, would you have walked away or followed the trail?`
      },
      {
        chapter: '10 · EPILOGUE',
        narration: `Some stories don't end with an answer. They end with a memory that refuses to fade.`
      }
    ];

    const chosen = beats.slice(0, sceneCount);
    if (tone === 'tense-hook') {
      chosen[0].narration = `Stop scrolling. Almost nobody remembers what really happened with ${cleanTopic} — until you look at the evidence.`;
    } else if (tone === 'poetic-warm') {
      chosen[0].narration = `There is a quiet beauty hidden inside ${cleanTopic}, if you slow down long enough to hear it speak.`;
    }

    const p = createDemoProject();
    p.id = 'proj-' + Date.now();
    p.title = cleanTopic.length > 52 ? cleanTopic.slice(0, 49) + '...' : cleanTopic;
    p.aspect = format === '9:16' ? '9:16' : '16:9';
    p.style = style || 'documentary';
    p.audio.mood = style === 'history' || style === 'storytelling' ? 'nostalgia' : style === 'mystery' ? 'mystery' : 'tension';
    p.grade.lut = style === 'history' ? 'archival-16mm' : style === 'science' ? 'midnight' : style === 'mystery' ? 'noir-doc' : 'teal-amber';
    if (format === '9:16') {
      p.captions.style = 'kinetic-bold';
      p.captions.position = 'lower-mid';
    }
    p.styleLock = `35mm documentary cinema, ${cleanTopic} mood, natural moody lighting, realistic textures, subtle grain, no text${audience ? ', ' + audience.slice(0, 50) : ''}`;
    p.scenes = chosen.map((b, i) => ({
      id: `sc-${Date.now()}-${i}`,
      chapter: b.chapter,
      narration: b.narration,
      keywords: extractKeywords(`${cleanTopic} ${b.narration}`, style),
      visualPrompt: `Cinematic documentary shot representing "${cleanTopic}": ${b.narration}`,
      mediaType: 'image',
      mediaUrl: stockImgs[i % stockImgs.length],
      duration: estimateDuration(b.narration),
      motion: motions[i % motions.length],
      transition: i === 0 || i === chosen.length - 1 ? 'dip-black' : 'crossfade'
    }));

    return p;
  }

  function splitScriptToProject({ title, rawText, format, style }) {
    const cleaned = (rawText || '').trim();
    let chunks = cleaned.split(/\n{2,}/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (chunks.length < 2) {
      chunks = cleaned.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter((s) => s.length > 8) || [cleaned];
    }
    const stockImgs = ['./assets/scene-1.jpg', './assets/scene-2.jpg', './assets/scene-3.jpg', './assets/scene-4.jpg'];
    const motions = ['zoom-in', 'pan-right', 'zoom-out', 'drift-up', 'pan-left'];

    const p = createDemoProject();
    p.id = 'proj-' + Date.now();
    p.title = (title || 'Untitled Documentary').trim();
    p.aspect = format === '9:16' ? '9:16' : '16:9';
    p.style = style || 'documentary';
    if (format === '9:16') {
      p.captions.style = 'kinetic-bold';
      p.captions.position = 'lower-mid';
    }
    p.scenes = chunks.slice(0, 24).map((text, i) => ({
      id: `sc-${Date.now()}-${i}`,
      chapter: `${String(i + 1).padStart(2, '0')} · SCENE`,
      narration: text,
      keywords: extractKeywords(text, style),
      visualPrompt: `Cinematic documentary B-roll illustrating: ${text}`,
      mediaType: 'image',
      mediaUrl: stockImgs[i % stockImgs.length],
      duration: estimateDuration(text),
      motion: motions[i % motions.length],
      transition: i === 0 || i === chunks.length - 1 ? 'dip-black' : 'crossfade'
    }));
    return p;
  }

  global.CutlineTemplates = {
    LUTS,
    CAPTION_STYLES,
    MUSIC_MOODS,
    STARTERS,
    createDemoProject,
    estimateDuration,
    extractKeywords,
    localGenerateScript,
    splitScriptToProject
  };
})(window);
