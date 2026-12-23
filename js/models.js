/* Cutline Studio — AI Video Model Guide & Cinematic Prompt Director */
(function (global) {
  const MODELS = [
    {
      id: 'auto',
      name: 'Auto-Pick Best Model',
      tier: 'Smart Guide',
      isFreeFriendly: true,
      url: '',
      strengths: 'Chooses the best model for each specific scene (atmospheric wide, close-up, motion, archival).',
      bestFor: 'Mixed documentary sequences'
    },
    {
      id: 'google-flow',
      name: 'Google Flow (Veo)',
      tier: 'Free Credits / Paid',
      isFreeFriendly: true,
      url: 'https://labs.google/flow',
      strengths: 'Strong cinematic camera direction, realistic lighting, native audio ambience, and scene-extension storytelling.',
      bestFor: 'Hero opening hooks, establishing shots, atmospheric realism'
    },
    {
      id: 'kling',
      name: 'Kling AI',
      tier: 'Daily Free Credits*',
      isFreeFriendly: true,
      url: 'https://klingai.com',
      strengths: 'Very smooth human motion, fog/water physics, and strong image-to-video control for keeping style locked.',
      bestFor: 'Image-to-video B-roll, slow dolly moves, silhouetted figures'
    },
    {
      id: 'hailuo',
      name: 'Hailuo (MiniMax)',
      tier: 'Free Trial / Low Cost',
      isFreeFriendly: true,
      url: 'https://hailuoai.video',
      strengths: 'Crisp textures, expressive subject movement, and reliable cinematic framing from short prompts.',
      bestFor: 'Emotional storytelling shots, macro detail, dramatic transitions'
    },
    {
      id: 'wan',
      name: 'Wan (Open-Weight)',
      tier: 'Open / Free Hosts*',
      isFreeFriendly: true,
      url: 'https://huggingface.co/spaces',
      strengths: 'Strong open-weight quality you can run free on community demos or cheap cloud GPUs when free credits run out.',
      bestFor: 'Moody archival B-roll, textures, backup when commercial credits hit 0'
    },
    {
      id: 'ltx',
      name: 'LTX-Video (Open)',
      tier: 'Open / Fast',
      isFreeFriendly: true,
      url: 'https://app.ltx.studio',
      strengths: 'Fast generation and good storyboard-style sequencing for quick rough-cut visuals before replacing hero shots.',
      bestFor: 'Fast drafts, moody transition plates, quick B-roll'
    }
  ];

  const CAMERA_MOVES = {
    'zoom-in': 'Slow deliberate push-in dolly on a 35mm lens',
    'zoom-out': 'Gentle pull-back revealing the vast environment around the subject',
    'pan-left': 'Steady horizontal tracking pan drifting slowly right to left',
    'pan-right': 'Steady horizontal tracking pan drifting slowly left to right',
    'drift-up': 'Subtle vertical tilt up from foreground texture toward the horizon',
    'static': 'Locked-off tripod documentary frame with natural ambient motion (fog, dust, water, light flicker)'
  };

  function classifyShot(narration, keywords) {
    const t = `${narration} ${keywords}`.toLowerCase();
    if (/aerial|coast|city|mountain|desert|ocean|horizon|vast|sky|cliff|temple|ruin|island|map/.test(t)) {
      return { type: 'establishing', label: 'Establishing / Wide', modelId: 'google-flow', reason: 'Excels at cinematic atmosphere, scale, and smooth aerial depth.' };
    }
    if (/hand|radio|dial|letter|clock|paper|eye|reel|lamp|rain|dust|candle|book|key|tape/.test(t)) {
      return { type: 'macro', label: 'Macro / Detail', modelId: 'hailuo', reason: 'Great surface texture, dust motes, shallow depth of field, and tungsten lighting.' };
    }
    if (/person|man|woman|figure|walk|stood|silhouette|crowd|soldier|watcher|face|keeper/.test(t)) {
      return { type: 'human', label: 'Silhouette / Figure', modelId: 'kling', reason: 'Reliable natural motion — especially strong if you animate a still frame (Image-to-Video).' };
    }
    if (/run|crash|storm|fire|wave|explosion|chase|collapse|surge|lightning|wind/.test(t)) {
      return { type: 'motion', label: 'Dynamic Physics', modelId: 'kling', reason: 'Handles water, wind, fog, and dramatic motion cleanly.' };
    }
    return { type: 'broll', label: 'Atmospheric B-Roll', modelId: 'wan', reason: 'Solid mood & pacing for connecting shots; save Flow/Kling credits for hero hooks.' };
  }

  function buildPrompt(scene, project, preferredModelId = 'auto', budgetFilter = 'all') {
    const shot = classifyShot(scene.narration || '', scene.keywords || '');
    let targetModel = MODELS.find((m) => m.id === (preferredModelId === 'auto' ? shot.modelId : preferredModelId)) || MODELS[1];

    if (budgetFilter === 'free' && preferredModelId === 'auto' && shot.type === 'broll') {
      targetModel = MODELS.find((m) => m.id === 'wan') || targetModel;
    }

    const aspect = project.aspect === '9:16' ? 'vertical 9:16 framing, subject centered for mobile Reels' : 'widescreen 16:9 anamorphic framing';
    const camera = CAMERA_MOVES[scene.motion] || CAMERA_MOVES['zoom-in'];
    const styleLock = (project.styleLock || '35mm Kodak Vision3 film, moody overcast atmosphere, natural shadows, authentic documentary realism, no text').trim();
    const subjectLine = (scene.visualPrompt || scene.keywords || scene.narration || 'Atmospheric documentary scene').replace(/["]+/g, '');
    const dur = Math.min(8, Math.max(4, Math.round(scene.duration || 5)));

    let modelHint = '';
    if (targetModel.id === 'google-flow') {
      modelHint = `Format tip: Use Veo / Flow "${aspect}" mode, ${dur}s clip. Add subtle ambient sound cues if native audio is enabled.`;
    } else if (targetModel.id === 'kling') {
      modelHint = `Workflow tip: Generate 1 crisp still image first, then animate with Image-to-Video (motion strength ~0.4–0.5) for maximum consistency.`;
    } else if (targetModel.id === 'hailuo') {
      modelHint = `Workflow tip: Keep subject motion subtle ("gentle breathing / drifting dust") so lighting stays documentary-real.`;
    } else {
      modelHint = `Workflow tip: Check current free community spaces or daily credits. Ideal for moody connective B-roll.`;
    }

    const prompt = [
      `[${aspect}] ${subjectLine}.`,
      `Camera: ${camera}, natural filmic motion blur.`,
      `Lighting & Grade: Deep moody shadows, soft directional practical light, subtle atmospheric haze, ${styleLock}.`,
      `Pacing: Slow cinematic documentary rhythm, photorealistic, subtle 35mm grain, zero sudden cuts.`,
      `Avoid: cartoon look, oversaturated HDR, text overlays, watermarks, warped faces, jittery handheld shake.`
    ].join('\n');

    return {
      shot,
      model: targetModel,
      modelHint,
      durationHint: `${dur}s`,
      aspect,
      prompt
    };
  }

  global.CutlineModels = {
    MODELS,
    CAMERA_MOVES,
    classifyShot,
    buildPrompt
  };
})(window);
