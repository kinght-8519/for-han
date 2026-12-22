/* 《再见绘梨》私人放映厅 — 独立电影美术馆主控（1:1 零裁切画幅、开场撕票解音、一键完整放映、重庆真实坐标星图） */
(() => {
  "use strict";

  const DATA = window.__SCENES_V2__ || { scenes: [], companionReels: [], credits: {} };
  const SCENES = Array.isArray(DATA.scenes) ? DATA.scenes : [];

  const els = {
    grainOverlay: document.getElementById("grainOverlay"),
    ostAudio: document.getElementById("ostAudio"),
    ticketCurtain: document.getElementById("ticketCurtain"),
    ticketCard: document.getElementById("ticketCard"),
    ticketPerf: document.getElementById("ticketPerf"),
    ticketTearFill: document.getElementById("ticketTearFill"),
    ticketStub: document.getElementById("ticketStub"),
    opticalCanvas: document.getElementById("opticalTrackCanvas"),
    appTitle: document.getElementById("appTitle"),
    autoPlayBtn: document.getElementById("autoPlayBtn"),
    companionOpenBtn: document.getElementById("companionOpenBtn"),
    audioToggleBtn: document.getElementById("audioToggleBtn"),
    stageZone: document.getElementById("stageZone"),
    stageViewport: document.getElementById("stageViewport"),
    engineMount: document.getElementById("engineMount"),
    sceneMeta: document.getElementById("sceneMeta"),
    sceneCaption: document.getElementById("sceneCaption"),
    slotTorn: document.getElementById("slotTorn"),
    brassCrankCanvas: document.getElementById("brassCrankCanvas"),
    slotWaterfall: document.getElementById("slotWaterfall"),
    btnShowRapids: document.getElementById("btnShowRapids"),
    btnShowStarfall: document.getElementById("btnShowStarfall"),
    slotCinema: document.getElementById("slotCinema"),
    cinemaHintText: document.getElementById("cinemaHintText"),
    cinemaSepDot: document.getElementById("cinemaSepDot"),
    cinemaHoldBtn: document.getElementById("cinemaHoldBtn"),
    cinemaHoldLabel: document.getElementById("cinemaHoldLabel"),
    cinemaHoldFill: document.getElementById("cinemaHoldFill"),
    cinemaResetBtn: document.getElementById("cinemaResetBtn"),
    slotCollage: document.getElementById("slotCollage"),
    btnShowRaw: document.getElementById("btnShowRaw"),
    btnShowMemory: document.getElementById("btnShowMemory"),
    finaleSepDot: document.getElementById("finaleSepDot"),
    btnEnterFinale: document.getElementById("btnEnterFinale"),
    prevSceneBtn: document.getElementById("prevSceneBtn"),
    nextSceneBtn: document.getElementById("nextSceneBtn"),
    indexOpenBtn: document.getElementById("indexOpenBtn"),
    pagerCurrent: document.getElementById("pagerCurrent"),
    pagerTotal: document.getElementById("pagerTotal"),
    pagerDots: document.getElementById("pagerDots"),
    indexOverlay: document.getElementById("indexOverlay"),
    indexCloseBtn: document.getElementById("indexCloseBtn"),
    timelineList: document.getElementById("timelineList"),
    companionOverlay: document.getElementById("companionOverlay"),
    companionCloseBtn: document.getElementById("companionCloseBtn"),
    companionIntro: document.getElementById("companionIntro"),
    reelList: document.getElementById("reelList"),
    unlockCreditsBtn: document.getElementById("unlockCreditsBtn"),
    starmapOpenBtn: document.getElementById("starmapOpenBtn"),
    starmapOverlay: document.getElementById("starmapOverlay"),
    starmapCloseBtn: document.getElementById("starmapCloseBtn"),
    starmapCanvas: document.getElementById("starmapCanvas"),
    starmapCardMeta: document.getElementById("starmapCardMeta"),
    starmapCardNote: document.getElementById("starmapCardNote"),
    starmapJumpBtn: document.getElementById("starmapJumpBtn"),
    creditsOverlay: document.getElementById("creditsOverlay"),
    creditsStage: document.getElementById("creditsStage"),
    creditsRoll: document.getElementById("creditsRoll"),
    creditsStarmapBtn: document.getElementById("creditsStarmapBtn"),
    creditsPauseBtn: document.getElementById("creditsPauseBtn"),
    creditsReplayBtn: document.getElementById("creditsReplayBtn"),
    creditsCloseBtn: document.getElementById("creditsCloseBtn"),
    toast: document.getElementById("toast"),
  };

  const state = {
    activeIdx: 0,
    activeScene: null,
    activeEngineKey: null,
    engineInstance: null,
    mountSeq: 0,
    simTime: 0,
    lastRafTs: 0,
    engineEnergy: 0.16,
    smoothedEnergy: 0.16,
    captionRevealed: false,
    // 声音默认开启，首次撕票/触摸即解锁播放
    audioEnabled: true,
    audioUnlocked: false,
    audioCtx: null,
    ostAvailable: true,
    ostPlaying: false,
    ambientGain: null,
    ambientTimer: null,
    ambientStep: 0,
    duckFactor: 1.0,
    duckTarget: 1.0,
    ostFadeVol: 0.0,
    lastTickNotch: -1,
    lastCinemaPhase: "",
    burnHolding: false,
    // 一键完整自动放映状态机
    autoScreening: false,
    autoStage: "rawHold", // rawHold -> revealing -> admireHold -> fading
    autoTimer: 0,
    autoBurnFired: false,
    // 伴读语音 & 星图 & 片尾
    activeVoice: null,
    starmapInstance: null,
    selectedLandmark: null,
    creditsOpen: false,
    creditsPaused: false,
    creditsOffset: 0,
    creditsMaxScroll: 0,
    mediaCache: new Map(),
  };

  let toastTimer = null;
  function showToast(msg) {
    if (!els.toast || !msg) return;
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2400);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // -------------------------------------------------------------------------
  // 1. 极淡 35mm 胶片微粒 + 声音系统（OST 优先 + 柔和钢琴环境音兜底 + -10dB 人声闪避）
  // -------------------------------------------------------------------------
  function initFilmGrain() {
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 160;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(c.width, c.height);
    const d = img.data;
    let seed = 20240425;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = (seed >>> 24) & 0xff;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    if (els.grainOverlay) {
      els.grainOverlay.style.backgroundImage = `url(${c.toDataURL("image/png")})`;
    }
  }

  function ensureAudioCtx() {
    try {
      if (!state.audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) state.audioCtx = new AC();
      }
      if (state.audioCtx && state.audioCtx.state === "suspended") {
        state.audioCtx.resume().catch(() => {});
      }
      return state.audioCtx;
    } catch (_e) {
      return null;
    }
  }

  // 清脆柔和的真实纸张撕裂音效（开场撕开副券时触发）
  function playPaperTearSfx() {
    if (!state.audioEnabled) return;
    const ac = ensureAudioCtx();
    if (!ac) return;
    try {
      const dur = 0.36;
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const ch = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        const fiberRip = 0.65 + 0.35 * Math.sin(t * 72 + Math.sin(t * 210) * 1.4);
        const env = Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * Math.pow(1 - t, 1.35);
        ch[i] = (white * 0.22 + (b0 + b1 + b2) * 1.6) * fiberRip * env;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1450, ac.currentTime);
      bp.frequency.exponentialRampToValueAtTime(2600, ac.currentTime + dur);
      bp.Q.value = 1.1;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.24, ac.currentTime);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(ac.destination);
      src.start();
    } catch (_e) {}
  }

  function playMusicBoxNote(stepIdx) {
    if (!state.audioEnabled || !state.audioUnlocked) return;
    const ac = ensureAudioCtx();
    if (!ac) return;
    try {
      const notes = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51]; // D major pentatonic
      const freq = notes[Math.abs(stepIdx) % notes.length];
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.032, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.62);
    } catch (_e) {}
  }

  function playCinemaBoomSfx() {
    if (!state.audioEnabled || !state.audioUnlocked) return;
    const ac = ensureAudioCtx();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(128, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 0.72);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.13, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.92);
    } catch (_e) {}
  }

  // 柔和温暖的 Dadd9 毡音钢琴环境音（在配乐 MP3 尚未同步或加载失败时平滑兜底，绝不刺耳）
  function startAmbientFallback() {
    if (state.ambientTimer || !state.audioEnabled) return;
    const ac = ensureAudioCtx();
    if (!ac) return;
    if (!state.ambientGain) {
      state.ambientGain = ac.createGain();
      state.ambientGain.gain.setValueAtTime(0.0001, ac.currentTime);
      state.ambientGain.connect(ac.destination);
    }
    const chords = [
      [293.66, 369.99, 440.0, 659.25], // Dadd9
      [246.94, 369.99, 440.0, 587.33], // Bm7
      [196.0, 293.66, 369.99, 493.88], // Gmaj7
      [220.0, 329.63, 440.0, 554.37],  // A6
    ];
    const playChord = () => {
      if (!state.audioEnabled || state.ostPlaying) return;
      const chord = chords[state.ambientStep % chords.length];
      state.ambientStep++;
      const now = ac.currentTime;
      chord.forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const lp = ac.createBiquadFilter();
        const g = ac.createGain();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(980, now);
        g.gain.setValueAtTime(0.0001, now + idx * 0.16);
        g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.042 : 0.028, now + idx * 0.16 + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 4.4);
        osc.connect(lp);
        lp.connect(g);
        g.connect(state.ambientGain);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 4.6);
      });
    };
    playChord();
    state.ambientTimer = setInterval(playChord, 4200);
  }

  function stopAmbientFallback() {
    if (state.ambientTimer) {
      clearInterval(state.ambientTimer);
      state.ambientTimer = null;
    }
  }

  function unlockAndPlayMusic() {
    state.audioUnlocked = true;
    ensureAudioCtx();
    if (!state.audioEnabled) return;

    if (els.ostAudio && state.ostAvailable) {
      els.ostAudio.volume = Math.max(0.01, state.ostFadeVol);
      const p = els.ostAudio.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          state.ostPlaying = true;
          stopAmbientFallback();
        }).catch(() => {
          state.ostPlaying = false;
          startAmbientFallback();
        });
      }
    } else {
      startAmbientFallback();
    }
  }

  function setAudioEnabled(flag) {
    state.audioEnabled = Boolean(flag);
    els.audioToggleBtn.classList.toggle("active", state.audioEnabled);
    els.audioToggleBtn.textContent = state.audioEnabled ? "声音开" : "静音";
    if (!state.audioEnabled) {
      if (els.ostAudio) els.ostAudio.pause();
      state.ostPlaying = false;
      stopAmbientFallback();
      if (state.ambientGain && state.audioCtx) {
        state.ambientGain.gain.setTargetAtTime(0.0001, state.audioCtx.currentTime, 0.12);
      }
    } else if (state.audioUnlocked) {
      unlockAndPlayMusic();
    }
  }

  if (els.ostAudio) {
    els.ostAudio.addEventListener("error", () => {
      state.ostAvailable = false;
      state.ostPlaying = false;
      if (state.audioUnlocked && state.audioEnabled) startAmbientFallback();
    });
  }

  // -------------------------------------------------------------------------
  // 2. 开场极简暗房「撕开电影票根入场」仪式
  // -------------------------------------------------------------------------
  function initTicketCurtain(skipInitially) {
    if (!els.ticketCurtain) return;
    if (skipInitially) {
      els.ticketCurtain.classList.add("dismissed");
      // 跳过入场幕时，首次触摸页面兜底解锁音频
      const wakeOnce = () => {
        if (!state.audioUnlocked && state.audioEnabled) unlockAndPlayMusic();
      };
      document.addEventListener("pointerdown", wakeOnce, { once: true, passive: true });
      return;
    }

    let dragging = false;
    let startX = 0;
    let moved = 0;
    let tearProgress = 0;
    let completed = false;

    const completeTear = () => {
      if (completed) return;
      completed = true;
      els.ticketTearFill.style.width = "calc(100% - 24px)";
      els.ticketStub.classList.remove("dragging");
      els.ticketStub.classList.add("torn");
      playPaperTearSfx();
      unlockAndPlayMusic();
      setTimeout(() => {
        els.ticketCurtain.classList.add("dismissed");
        fitStageBox();
      }, 360);
    };

    const onDown = (e) => {
      if (completed) return;
      dragging = true;
      startX = e.clientX;
      moved = 0;
      els.ticketStub.classList.add("dragging");
      try { els.ticketCard.setPointerCapture(e.pointerId); } catch (_e) {}
    };

    const onMove = (e) => {
      if (!dragging || completed) return;
      const dx = Math.abs(e.clientX - startX);
      moved = Math.max(moved, dx);
      const cardW = Math.max(160, els.ticketCard.clientWidth || 260);
      tearProgress = Math.max(0, Math.min(1, dx / (cardW * 0.52)));
      els.ticketTearFill.style.width = `calc((100% - 24px) * ${tearProgress.toFixed(3)})`;
      const tilt = tearProgress * 7.5;
      const drop = tearProgress * 18;
      els.ticketStub.style.transform = `translate3d(${(tearProgress * 8).toFixed(1)}px, ${drop.toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
      if (tearProgress >= 0.85) completeTear();
    };

    const onUp = () => {
      if (!dragging || completed) return;
      dragging = false;
      els.ticketStub.classList.remove("dragging");
      if (moved < 12 || tearProgress >= 0.48) {
        // 轻点副券或划过半程即丝滑撕开入场
        completeTear();
      } else {
        tearProgress = 0;
        els.ticketTearFill.style.width = "0%";
        els.ticketStub.style.transform = "";
      }
    };

    els.ticketCard.addEventListener("pointerdown", onDown);
    els.ticketCard.addEventListener("pointermove", onMove);
    els.ticketCard.addEventListener("pointerup", onUp);
    els.ticketCard.addEventListener("pointercancel", onUp);
  }

  // -------------------------------------------------------------------------
  // 3. 1:1 严格零裁切画幅尺寸计算（彻底解决手机竖屏四格漫裁切！）
  // -------------------------------------------------------------------------
  let opticalCtx = null;

  function fitStageBox() {
    const scene = state.activeScene;
    const aspect = scene && Number(scene.aspect) > 0 ? Number(scene.aspect) : 2 / 3;
    const zRect = els.stageZone.getBoundingClientRect();
    const availW = Math.max(80, zRect.width);
    const availH = Math.max(80, zRect.height - 8);

    // 严格锁定原生图片宽高比，零裁切 1:1 完整显示
    let boxW = Math.min(availW, availH * aspect);
    let boxH = boxW / aspect;
    if (boxH > availH) {
      boxH = availH;
      boxW = boxH * aspect;
    }
    boxW = Math.max(80, Math.floor(boxW));
    boxH = Math.max(80, Math.floor(boxH));

    els.stageViewport.style.width = `${boxW}px`;
    els.stageViewport.style.height = `${boxH}px`;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (state.engineInstance) {
      state.engineInstance.resize(boxW, boxH, dpr);
    }

    const railRect = els.opticalCanvas.getBoundingClientRect();
    if (railRect.width > 0 && railRect.height > 0) {
      els.opticalCanvas.width = Math.round(railRect.width * dpr);
      els.opticalCanvas.height = Math.round(railRect.height * dpr);
      opticalCtx = els.opticalCanvas.getContext("2d");
      if (opticalCtx) opticalCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // -------------------------------------------------------------------------
  // 4. 场景挂载、零剧透字幕浮现、S10 片尾入口与一键完整放映
  // -------------------------------------------------------------------------
  function setCaptionRevealed(flag) {
    const next = Boolean(flag);
    if (state.captionRevealed === next) return;
    state.captionRevealed = next;
    els.sceneCaption.classList.toggle("revealed", next);
  }

  function updateSlotsVisibility(engineKey) {
    els.slotTorn.hidden = engineKey !== "torn-carousel";
    els.slotWaterfall.hidden = engineKey !== "starry-waterfall";
    els.slotCinema.hidden = engineKey !== "cinema-loupe-burn";
    els.slotCollage.hidden = engineKey !== "collage-stage";

    els.finaleSepDot.hidden = true;
    els.btnEnterFinale.hidden = true;

    if (engineKey === "starry-waterfall") {
      els.btnShowRapids.classList.add("active");
      els.btnShowStarfall.classList.remove("active");
    } else if (engineKey === "cinema-loupe-burn") {
      els.cinemaHintText.hidden = false;
      els.cinemaSepDot.hidden = false;
      els.cinemaHoldBtn.hidden = false;
      els.cinemaHoldBtn.classList.remove("charging");
      els.cinemaHoldLabel.textContent = "长按片尾";
      els.cinemaHoldFill.style.width = "0%";
      els.cinemaResetBtn.hidden = true;
    } else if (engineKey === "collage-stage") {
      els.btnShowRaw.classList.add("active");
      els.btnShowMemory.classList.remove("active");
    }
  }

  function handleEngineTelemetry(info) {
    if (!info) return;
    if (typeof info.energy === "number" && Number.isFinite(info.energy)) {
      state.engineEnergy = Math.max(0.08, Math.min(1.3, info.energy));
    }

    const eng = state.activeEngineKey;
    const p = typeof info.progress === "number" ? Math.max(0, Math.min(1, info.progress)) : 0;

    if (eng === "torn-carousel") {
      setCaptionRevealed(p >= 0.25);
      const notch = Math.floor((p * 100) / 14);
      if (notch !== state.lastTickNotch && state.lastTickNotch !== -1) {
        playMusicBoxNote(notch);
      }
      state.lastTickNotch = notch;
    } else if (eng === "starry-waterfall") {
      setCaptionRevealed(p >= 0.25);
      const isStar = p >= 0.5;
      els.btnShowRapids.classList.toggle("active", !isStar);
      els.btnShowStarfall.classList.toggle("active", isStar);
    } else if (eng === "cinema-loupe-burn") {
      if (typeof info.charge === "number") {
        els.cinemaHoldFill.style.width = `${Math.round(Math.max(0, Math.min(1, info.charge)) * 100)}%`;
      }
      const phase = info.phase || "loupe";
      if (phase === "burning" || phase === "exploded") {
        setCaptionRevealed(true);
      } else if (phase === "loupe") {
        setCaptionRevealed(false);
      }
      if (phase !== state.lastCinemaPhase) {
        if (phase === "burning") {
          playCinemaBoomSfx();
          els.cinemaHoldBtn.classList.remove("charging");
          els.cinemaHoldLabel.textContent = "正在点亮…";
          els.cinemaHoldFill.style.width = "100%";
        } else if (phase === "exploded") {
          els.cinemaHintText.hidden = true;
          els.cinemaSepDot.hidden = true;
          els.cinemaHoldBtn.hidden = true;
          els.cinemaResetBtn.hidden = false;
        } else if (phase === "loupe") {
          els.cinemaHintText.hidden = false;
          els.cinemaSepDot.hidden = false;
          els.cinemaHoldBtn.hidden = false;
          els.cinemaHoldLabel.textContent = "长按片尾";
          els.cinemaHoldFill.style.width = "0%";
          els.cinemaResetBtn.hidden = true;
        }
        state.lastCinemaPhase = phase;
      }
    } else if (eng === "collage-stage") {
      setCaptionRevealed(p >= 0.25);
      const isMem = p >= 0.5;
      els.btnShowRaw.classList.toggle("active", !isMem);
      els.btnShowMemory.classList.toggle("active", isMem);
      // 终章 S10 展开超过 50% 后极淡浮现「进入片尾」入口
      if (state.activeScene && state.activeScene.id === "S10") {
        const showFinale = p >= 0.5;
        els.finaleSepDot.hidden = !showFinale;
        els.btnEnterFinale.hidden = !showFinale;
      }
    }
  }

  function syncPagerUi(idx) {
    const total = SCENES.length;
    els.pagerCurrent.textContent = String(idx + 1).padStart(2, "0");
    els.pagerTotal.textContent = String(total).padStart(2, "0");

    Array.from(els.pagerDots.querySelectorAll(".pager-dot")).forEach((dot, i) => {
      dot.classList.toggle("active", i === idx);
    });
    Array.from(els.timelineList.querySelectorAll(".timeline-item")).forEach((row, i) => {
      row.classList.toggle("active", i === idx);
    });
  }

  async function mountSceneByIndex(idx, revealValue = 0) {
    if (!SCENES.length || !window.EriFXEngines) return;
    const safeIdx = ((idx % SCENES.length) + SCENES.length) % SCENES.length;
    const scene = SCENES[safeIdx];
    const seq = ++state.mountSeq;

    state.activeIdx = safeIdx;
    state.activeScene = scene;
    state.activeEngineKey = scene.engine || "collage-stage";
    state.lastTickNotch = -1;
    state.lastCinemaPhase = "";
    state.burnHolding = false;
    state.autoStage = "rawHold";
    state.autoTimer = 0;
    state.autoBurnFired = false;
    setCaptionRevealed(false);

    if (state.engineInstance) {
      try { state.engineInstance.destroy(); } catch (_e) {}
      state.engineInstance = null;
    }
    els.engineMount.innerHTML = "";
    els.stageViewport.classList.remove("fading");

    els.sceneMeta.textContent = [scene.date, scene.place].filter(Boolean).join(" · ");
    els.sceneCaption.textContent = scene.caption || "";

    updateSlotsVisibility(state.activeEngineKey);
    syncPagerUi(safeIdx);
    // 先算一次精确 1:1 尺寸避免闪跳
    fitStageBox();

    let media = state.mediaCache.get(scene.id);
    if (!media) {
      media = await window.EriFXEngines.loadSceneMedia(scene);
      state.mediaCache.set(scene.id, media);
    }
    if (seq !== state.mountSeq) return;

    const instance = window.EriFXEngines.create(state.activeEngineKey, {
      container: els.engineMount,
      scene,
      media,
      onTelemetry: handleEngineTelemetry,
      onAction: () => {},
    });
    state.engineInstance = instance;

    if (state.activeEngineKey === "torn-carousel" && typeof instance.mountCrankCanvas === "function") {
      instance.mountCrankCanvas(els.brassCrankCanvas);
    }

    fitStageBox();

    const revNum = typeof revealValue === "number" ? revealValue : revealValue ? 1 : 0;
    if (revNum > 0) {
      if (state.activeEngineKey === "torn-carousel") {
        instance.setParam("progress", revNum < 1 ? revNum : 0.72);
      } else if (state.activeEngineKey === "starry-waterfall") {
        instance.setParam("progress", revNum < 1 ? revNum : 0.78);
      } else if (state.activeEngineKey === "cinema-loupe-burn") {
        instance.trigger("triggerBurn");
      } else {
        instance.setParam("progress", revNum);
      }
    }
  }

  function setAutoScreening(flag) {
    const next = Boolean(flag);
    state.autoScreening = next;
    els.autoPlayBtn.classList.toggle("active", next);
    els.autoPlayBtn.textContent = next ? "放映中" : "放映";
    if (next) {
      if (!state.audioUnlocked && state.audioEnabled) unlockAndPlayMusic();
      closeOverlay(els.indexOverlay);
      closeOverlay(els.companionOverlay);
      closeOverlay(els.starmapOverlay);
      state.autoStage = "rawHold";
      state.autoTimer = 0;
      state.autoBurnFired = false;
      if (state.activeIdx >= SCENES.length - 1 && state.captionRevealed) {
        mountSceneByIndex(0, 0);
      }
    } else {
      els.stageViewport.classList.remove("fading");
    }
  }

  function updateAutoScreening(dt) {
    if (!state.autoScreening || !state.engineInstance) return;
    const eng = state.activeEngineKey;
    state.autoTimer += dt;

    if (state.autoStage === "rawHold") {
      const holdDur = eng === "cinema-loupe-burn" ? 2.1 : 1.5;
      if (state.autoTimer >= holdDur) {
        state.autoStage = "revealing";
        state.autoTimer = 0;
        if (eng === "cinema-loupe-burn" && !state.autoBurnFired) {
          state.autoBurnFired = true;
          state.engineInstance.trigger("triggerBurn");
        }
      }
    } else if (state.autoStage === "revealing") {
      const dur = eng === "cinema-loupe-burn" ? 2.2 : 2.6;
      const u = Math.min(1, state.autoTimer / dur);
      const eased = u * u * (3 - 2 * u);
      if (eng !== "cinema-loupe-burn") {
        state.engineInstance.setParam("progress", eased);
      }
      if (u >= 1) {
        state.autoStage = "admireHold";
        state.autoTimer = 0;
      }
    } else if (state.autoStage === "admireHold") {
      if (state.autoTimer >= 4.4) {
        state.autoStage = "fading";
        state.autoTimer = 0;
        els.stageViewport.classList.add("fading");
      }
    } else if (state.autoStage === "fading") {
      if (state.autoTimer >= 0.46) {
        if (state.activeIdx + 1 < SCENES.length) {
          mountSceneByIndex(state.activeIdx + 1, 0);
        } else {
          setAutoScreening(false);
          openCredits();
        }
      }
    }
  }

  function stepScene(delta) {
    if (state.autoScreening) setAutoScreening(false);
    mountSceneByIndex(state.activeIdx + delta, 0);
  }

  // -------------------------------------------------------------------------
  // 5. 左侧 35mm 光学音轨 + 音频淡入/闪避 + 主渲染循环
  // -------------------------------------------------------------------------
  function drawOpticalSoundtrack(t) {
    if (!opticalCtx) return;
    const w = els.opticalCanvas.clientWidth;
    const h = els.opticalCanvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    opticalCtx.clearRect(0, 0, w, h);
    const voicePlaying = Boolean(state.activeVoice && state.activeVoice.playing);
    const musicActive = state.audioEnabled && state.audioUnlocked;
    const targetEnergy = voicePlaying ? 0.92 : Math.max(musicActive ? 0.34 : 0.16, state.engineEnergy);
    state.smoothedEnergy += (targetEnergy - state.smoothedEnergy) * 0.1;
    const energy = Math.max(0.16, Math.min(1.1, state.smoothedEnergy));

    const cx = w * 0.62;
    const maxHalf = w * 0.28;
    const step = 4;
    const speed = voicePlaying ? 6.2 : 2.1 + energy * 3.0;

    opticalCtx.beginPath();
    for (let y = 0; y <= h; y += step) {
      const phase = y * 0.052 - t * speed;
      const env = 0.45 + 0.35 * Math.sin(y * 0.015 - t * 1.2) + 0.2 * Math.cos(y * 0.038 + t * 1.9);
      const carrier = Math.abs(Math.sin(phase) * 0.65 + Math.sin(phase * 2.3 + 0.7) * 0.35);
      const amp = Math.max(0.6, Math.min(maxHalf, maxHalf * energy * Math.max(0.16, env) * carrier));
      if (y === 0) opticalCtx.moveTo(cx + amp, y);
      else opticalCtx.lineTo(cx + amp, y);
    }
    for (let y = h; y >= 0; y -= step) {
      const phase = y * 0.052 - t * speed;
      const env = 0.45 + 0.35 * Math.sin(y * 0.015 - t * 1.2) + 0.2 * Math.cos(y * 0.038 + t * 1.9);
      const carrier = Math.abs(Math.sin(phase) * 0.65 + Math.sin(phase * 2.3 + 0.7) * 0.35);
      const amp = Math.max(0.6, Math.min(maxHalf, maxHalf * energy * Math.max(0.16, env) * carrier));
      opticalCtx.lineTo(cx - amp, y);
    }
    opticalCtx.closePath();
    opticalCtx.fillStyle = "rgba(223, 192, 141, 0.72)";
    opticalCtx.fill();
  }

  function tick(ts) {
    if (!state.lastRafTs) state.lastRafTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - state.lastRafTs) / 1000));
    state.lastRafTs = ts;
    state.simTime += dt;

    // 音频平滑淡入与 -10dB 人声闪避（duckTarget = 0.316 when voice plays）
    state.duckTarget = state.activeVoice && state.activeVoice.playing ? 0.316 : 1.0;
    state.duckFactor += (state.duckTarget - state.duckFactor) * Math.min(1, dt * 4.5);
    if (state.audioEnabled && state.audioUnlocked) {
      state.ostFadeVol = Math.min(0.72, state.ostFadeVol + dt * 0.34);
      if (els.ostAudio && state.ostPlaying) {
        els.ostAudio.volume = Math.max(0, Math.min(1, state.ostFadeVol * state.duckFactor));
      }
      if (state.ambientGain && state.audioCtx && !state.ostPlaying) {
        state.ambientGain.gain.setTargetAtTime(0.95 * state.duckFactor, state.audioCtx.currentTime, 0.16);
      }
    }

    const overlayActive =
      !els.ticketCurtain.classList.contains("dismissed") ||
      els.indexOverlay.classList.contains("open") ||
      els.companionOverlay.classList.contains("open") ||
      els.starmapOverlay.classList.contains("open") ||
      state.creditsOpen;

    if (state.engineInstance && !overlayActive) {
      updateAutoScreening(dt);
      state.engineInstance.update(dt, state.simTime);
      state.engineInstance.render();
    }

    if (state.activeVoice && state.activeVoice.playing && state.activeVoice.audio) {
      const v = state.activeVoice;
      v.elapsed = v.audio.currentTime || 0;
      if (v.audio.duration && Number.isFinite(v.audio.duration)) v.duration = v.audio.duration;
      updateVoiceVisual(v);
    }

    if (state.creditsOpen && !state.creditsPaused) {
      if (state.creditsOffset > state.creditsMaxScroll) {
        state.creditsOffset = Math.max(state.creditsMaxScroll, state.creditsOffset - dt * 32);
        els.creditsRoll.style.transform = `translate3d(0, ${state.creditsOffset.toFixed(1)}px, 0)`;
      }
    }

    drawOpticalSoundtrack(ts / 1000);
    requestAnimationFrame(tick);
  }

  // -------------------------------------------------------------------------
  // 6. 时间线目录、伴读音轨（有真实录音自动显条＋-10dB闪避，无录音静净不报错）、山城星图与片尾
  // -------------------------------------------------------------------------
  function renderPagerAndTimeline() {
    els.pagerDots.innerHTML = "";
    els.timelineList.innerHTML = "";

    SCENES.forEach((sc, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "pager-dot";
      dot.setAttribute("aria-label", `第 ${i + 1} 幕`);
      dot.addEventListener("click", () => {
        if (state.autoScreening) setAutoScreening(false);
        mountSceneByIndex(i, 0);
      });
      els.pagerDots.appendChild(dot);

      const row = document.createElement("button");
      row.type = "button";
      row.className = "timeline-item";
      const label = sc.indexLabel || [sc.date, sc.place].filter(Boolean).join(" · ");
      row.innerHTML = `<span class="tl-num">${String(i + 1).padStart(2, "0")}</span><span class="tl-label">${escapeHtml(label)}</span>`;
      row.addEventListener("click", () => {
        closeOverlay(els.indexOverlay);
        if (state.autoScreening) setAutoScreening(false);
        mountSceneByIndex(i, 0);
      });
      els.timelineList.appendChild(row);
    });
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `00:${String(s).padStart(2, "0")}`;
  }

  function stopActiveVoice() {
    const v = state.activeVoice;
    if (!v) return;
    v.playing = false;
    if (v.audio) v.audio.pause();
    v.cardEl.classList.remove("playing");
    v.playBtn.textContent = "▶";
    state.activeVoice = null;
  }

  function updateVoiceVisual(v) {
    const ratio = Math.max(0, Math.min(1, v.elapsed / Math.max(0.1, v.duration)));
    const count = v.bars.length;
    const headIdx = Math.min(count - 1, Math.floor(ratio * count));
    v.bars.forEach((bar, i) => {
      bar.classList.toggle("played", i / count <= ratio && v.elapsed > 0);
      bar.classList.toggle("active-head", v.playing && i === headIdx);
    });
    v.timeEl.textContent = `${formatSec(v.elapsed)} / ${formatSec(v.duration)}`;
  }

  async function probeVoiceSrc(primary, alt) {
    const candidates = [primary, alt].filter(Boolean);
    if (!candidates.length) return "";
    if (window.location.protocol !== "file:") {
      for (const url of candidates) {
        try {
          const res = await fetch(url, { method: "HEAD" });
          if (res.ok) return url;
        } catch (_e) {}
      }
      return "";
    }
    // file:// 下静默探测真实音频能否解码
    for (const url of candidates) {
      const ok = await new Promise((resolve) => {
        const a = new Audio();
        let done = false;
        const fin = (flag) => {
          if (done) return;
          done = true;
          a.src = "";
          resolve(flag);
        };
        a.addEventListener("loadedmetadata", () => fin(true), { once: true });
        a.addEventListener("error", () => fin(false), { once: true });
        a.src = url;
        setTimeout(() => fin(false), 1200);
      });
      if (ok) return url;
    }
    return "";
  }

  function renderCompanionReels(reels) {
    els.reelList.innerHTML = "";
    (reels || []).forEach((reel) => {
      const group = document.createElement("article");
      group.className = "reel-group";

      const header = document.createElement("button");
      header.type = "button";
      header.className = "reel-header";
      header.setAttribute("aria-expanded", "false");
      header.innerHTML = `
        <div class="reel-header-left">
          <div class="reel-code-row">
            <span class="reel-code">${escapeHtml(reel.code || "")}</span>
            <span class="spoiler-tag">${escapeHtml(reel.spoilerHint || "默认折起")}</span>
          </div>
          <div class="reel-title">${escapeHtml(reel.title || "")}</div>
        </div>
        <span class="reel-chevron" aria-hidden="true">▾</span>
      `;

      const body = document.createElement("div");
      body.className = "reel-body";

      (reel.cards || []).forEach((card, cIdx) => {
        const cardEl = document.createElement("div");
        cardEl.className = "note-card";

        const dur = Number(card.durationSec) > 0 ? Number(card.durationSec) : 15;
        const barCount = 26;
        const heights = Array.from({ length: barCount }, (_, i) => {
          const h = 28 + Math.round(60 * Math.abs(Math.sin((i + 1) * 0.62 + cIdx * 1.7 + (reel.code || "").length)));
          return Math.min(92, Math.max(24, h));
        });

        cardEl.innerHTML = `
          <div class="note-meta">
            <span>${escapeHtml(card.cue || "")}</span>
            <span>${escapeHtml(card.pageHint || "")}</span>
          </div>
          <p class="note-text">${escapeHtml(card.note || "")}</p>
          <div class="voice-bar" hidden>
            <button type="button" class="voice-play-btn" aria-label="播放原声伴读">▶</button>
            <div class="voice-wave-wrap">
              <div class="voice-bars" title="点击波形跳转">
                ${heights.map((h) => `<span style="height:${h}%"></span>`).join("")}
              </div>
              <div class="voice-sub">
                <span>${escapeHtml(card.voiceLabel || "原声伴读")}</span>
                <span class="voice-time">00:00 / ${formatSec(dur)}</span>
              </div>
            </div>
          </div>
        `;

        const voiceBarEl = cardEl.querySelector(".voice-bar");
        const playBtn = cardEl.querySelector(".voice-play-btn");
        const barsWrap = cardEl.querySelector(".voice-bars");
        const bars = Array.from(barsWrap.querySelectorAll("span"));
        const timeEl = cardEl.querySelector(".voice-time");

        // 仅当真实本人录音文件存在时才显现语音条，无录音时安静保留纯粹文字，零错误占位
        probeVoiceSrc(card.audio, card.audioAlt).then((validUrl) => {
          if (!validUrl) return;
          voiceBarEl.hidden = false;
          const audio = new Audio(validUrl);
          audio.preload = "metadata";

          const voiceObj = {
            cardEl: voiceBarEl,
            playBtn,
            bars,
            timeEl,
            duration: dur,
            elapsed: 0,
            playing: false,
            audio,
          };

          audio.addEventListener("loadedmetadata", () => {
            if (audio.duration && Number.isFinite(audio.duration)) {
              voiceObj.duration = audio.duration;
              updateVoiceVisual(voiceObj);
            }
          });
          audio.addEventListener("ended", () => {
            voiceObj.elapsed = 0;
            updateVoiceVisual(voiceObj);
            stopActiveVoice();
          });

          playBtn.addEventListener("click", () => {
            if (state.activeVoice === voiceObj && voiceObj.playing) {
              stopActiveVoice();
              return;
            }
            stopActiveVoice();
            voiceObj.playing = true;
            state.activeVoice = voiceObj;
            voiceBarEl.classList.add("playing");
            playBtn.textContent = "❚❚";
            audio.currentTime = voiceObj.elapsed;
            audio.play().catch(() => stopActiveVoice());
            updateVoiceVisual(voiceObj);
          });

          barsWrap.addEventListener("click", (ev) => {
            const rect = barsWrap.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
            voiceObj.elapsed = ratio * voiceObj.duration;
            if (audio.duration && Number.isFinite(audio.duration)) {
              audio.currentTime = voiceObj.elapsed;
            }
            updateVoiceVisual(voiceObj);
          });
        });

        body.appendChild(cardEl);
      });

      header.addEventListener("click", () => {
        const isOpen = group.classList.toggle("open");
        header.setAttribute("aria-expanded", String(isOpen));
      });

      group.appendChild(header);
      group.appendChild(body);
      els.reelList.appendChild(group);
    });
  }

  function renderEndCredits(credits) {
    const c = credits || {};
    const blocksHtml = (c.blocks || [])
      .map(
        (b) => `
        <div class="credits-block">
          <div class="credits-role">${escapeHtml(b.role || "")}</div>
          <div class="credits-name">${(b.lines || []).map(escapeHtml).join("<br/>")}</div>
        </div>`
      )
      .join("");

    els.creditsRoll.innerHTML = `
      <div class="credits-heading">${escapeHtml(c.title || "再见绘梨 · 私人放映记录")}</div>
      <div class="credits-sub">${escapeHtml(c.subtitle || "")}</div>
      ${blocksHtml}
      ${c.letter ? `<div class="credits-letter">${escapeHtml(c.letter).replace(/\n/g, "<br/>")}</div>` : ""}
      <div class="credits-fin">${escapeHtml(c.fin || "完")}</div>
    `;
  }

  function openOverlay(el) {
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
  }

  function closeOverlay(el) {
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
    if (el === els.starmapOverlay && state.starmapInstance) {
      state.starmapInstance.stop();
    }
  }

  function openStarmap() {
    if (state.autoScreening) setAutoScreening(false);
    closeOverlay(els.companionOverlay);
    closeCredits();
    openOverlay(els.starmapOverlay);

    if (!state.starmapInstance && typeof window.EriChongqingStarMap === "function") {
      state.starmapInstance = window.EriChongqingStarMap({
        canvas: els.starmapCanvas,
        onSelectLandmark: (lm) => {
          state.selectedLandmark = lm;
          els.starmapCardMeta.textContent = `${lm.date} · ${lm.name}`;
          els.starmapCardNote.textContent = lm.note;
          els.starmapJumpBtn.hidden = !lm.sceneId;
        },
      });
    }
    if (state.starmapInstance) {
      requestAnimationFrame(() => {
        state.starmapInstance.resize();
        state.starmapInstance.start();
        if (!state.selectedLandmark && state.starmapInstance.landmarks && state.starmapInstance.landmarks.length) {
          const defLm = state.starmapInstance.landmarks[1] || state.starmapInstance.landmarks[0];
          state.starmapInstance.setActiveId(defLm.id);
          state.selectedLandmark = defLm;
          els.starmapCardMeta.textContent = `${defLm.date} · ${defLm.name}`;
          els.starmapCardNote.textContent = defLm.note;
        }
      });
    }
  }

  function openCredits() {
    if (state.autoScreening) setAutoScreening(false);
    closeOverlay(els.companionOverlay);
    closeOverlay(els.starmapOverlay);
    state.creditsOpen = true;
    state.creditsPaused = false;
    els.creditsPauseBtn.textContent = "暂停";
    openOverlay(els.creditsOverlay);
    resetCreditsPosition();
  }

  function resetCreditsPosition() {
    const stageH = els.creditsStage.clientHeight || window.innerHeight * 0.85;
    const rollH = els.creditsRoll.scrollHeight || 960;
    state.creditsOffset = stageH * 0.78;
    state.creditsMaxScroll = -(rollH - stageH * 0.56);
    els.creditsRoll.style.transform = `translate3d(0, ${state.creditsOffset.toFixed(1)}px, 0)`;
  }

  function closeCredits() {
    state.creditsOpen = false;
    closeOverlay(els.creditsOverlay);
  }

  // -------------------------------------------------------------------------
  // 7. 绑定交互与启动
  // -------------------------------------------------------------------------
  function bindEvents() {
    els.audioToggleBtn.addEventListener("click", () => {
      if (!state.audioUnlocked) {
        state.audioUnlocked = true;
        setAudioEnabled(true);
        return;
      }
      setAudioEnabled(!state.audioEnabled);
    });

    els.autoPlayBtn.addEventListener("click", () => {
      setAutoScreening(!state.autoScreening);
    });

    // 轻触画面或发条随时暂停自动放映，丝滑接管手动把玩
    const pauseAutoOnManual = () => {
      if (state.autoScreening) setAutoScreening(false);
    };
    els.stageViewport.addEventListener("pointerdown", pauseAutoOnManual, { passive: true });
    els.brassCrankCanvas.addEventListener("pointerdown", pauseAutoOnManual, { passive: true });

    els.companionOpenBtn.addEventListener("click", () => {
      if (state.autoScreening) setAutoScreening(false);
      openOverlay(els.companionOverlay);
    });
    els.companionCloseBtn.addEventListener("click", () => closeOverlay(els.companionOverlay));
    els.indexOpenBtn.addEventListener("click", () => {
      if (state.autoScreening) setAutoScreening(false);
      openOverlay(els.indexOverlay);
    });
    els.indexCloseBtn.addEventListener("click", () => closeOverlay(els.indexOverlay));

    els.starmapOpenBtn.addEventListener("click", openStarmap);
    els.creditsStarmapBtn.addEventListener("click", openStarmap);
    els.starmapCloseBtn.addEventListener("click", () => closeOverlay(els.starmapOverlay));
    els.starmapJumpBtn.addEventListener("click", () => {
      const lm = state.selectedLandmark;
      closeOverlay(els.starmapOverlay);
      if (lm && lm.sceneId) {
        const idx = SCENES.findIndex((s) => s.id === lm.sceneId);
        if (idx >= 0) mountSceneByIndex(idx, 0);
      }
    });

    els.prevSceneBtn.addEventListener("click", () => stepScene(-1));
    els.nextSceneBtn.addEventListener("click", () => stepScene(1));

    // S04 激流 / 星河轻切换
    els.btnShowRapids.addEventListener("click", () => {
      pauseAutoOnManual();
      if (state.engineInstance) state.engineInstance.setParam("progress", 0);
    });
    els.btnShowStarfall.addEventListener("click", () => {
      pauseAutoOnManual();
      if (state.engineInstance) state.engineInstance.setParam("progress", 1);
    });

    // S02 长按片尾与重回暗场
    const startHold = (e) => {
      e.preventDefault();
      pauseAutoOnManual();
      state.burnHolding = true;
      els.cinemaHoldBtn.classList.add("charging");
      els.cinemaHoldLabel.textContent = "继续按住…";
      if (state.engineInstance) state.engineInstance.trigger("burnHoldStart");
    };
    const endHold = () => {
      if (!state.burnHolding) return;
      state.burnHolding = false;
      els.cinemaHoldBtn.classList.remove("charging");
      if (state.engineInstance) state.engineInstance.trigger("burnHoldEnd");
    };
    els.cinemaHoldBtn.addEventListener("pointerdown", startHold);
    els.cinemaHoldBtn.addEventListener("pointerup", endHold);
    els.cinemaHoldBtn.addEventListener("pointercancel", endHold);
    els.cinemaHoldBtn.addEventListener("pointerleave", endHold);
    els.cinemaResetBtn.addEventListener("click", () => {
      pauseAutoOnManual();
      if (state.engineInstance) state.engineInstance.trigger("reset");
    });

    // 其余 10 幕：原片 / 回忆 + S10 进入片尾
    els.btnShowRaw.addEventListener("click", () => {
      pauseAutoOnManual();
      if (state.engineInstance) state.engineInstance.setParam("progress", 0);
    });
    els.btnShowMemory.addEventListener("click", () => {
      pauseAutoOnManual();
      if (state.engineInstance) state.engineInstance.setParam("progress", 1);
    });
    els.btnEnterFinale.addEventListener("click", openCredits);

    // 片尾演职员表
    els.unlockCreditsBtn.addEventListener("click", openCredits);
    els.creditsCloseBtn.addEventListener("click", closeCredits);
    els.creditsReplayBtn.addEventListener("click", () => {
      state.creditsPaused = false;
      els.creditsPauseBtn.textContent = "暂停";
      resetCreditsPosition();
    });
    const toggleCreditsPause = () => {
      state.creditsPaused = !state.creditsPaused;
      els.creditsPauseBtn.textContent = state.creditsPaused ? "继续" : "暂停";
    };
    els.creditsPauseBtn.addEventListener("click", toggleCreditsPause);
    els.creditsStage.addEventListener("click", toggleCreditsPause);

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.creditsOpen) closeCredits();
        closeOverlay(els.companionOverlay);
        closeOverlay(els.indexOverlay);
        closeOverlay(els.starmapOverlay);
        return;
      }
      if (
        !els.ticketCurtain.classList.contains("dismissed") ||
        state.creditsOpen ||
        els.companionOverlay.classList.contains("open") ||
        els.indexOverlay.classList.contains("open") ||
        els.starmapOverlay.classList.contains("open")
      ) {
        return;
      }
      if (e.key === "ArrowLeft") stepScene(-1);
      else if (e.key === "ArrowRight") stepScene(1);
    });

    // 严格监听容器尺寸变化与移动端地址栏伸缩，确保任何视口下画幅 1:1 零裁切
    window.addEventListener("resize", fitStageBox);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", fitStageBox);
    }
    if (typeof ResizeObserver === "function" && els.stageZone) {
      const ro = new ResizeObserver(() => fitStageBox());
      ro.observe(els.stageZone);
    }
  }

  async function boot() {
    initFilmGrain();
    if (DATA.title) els.appTitle.textContent = DATA.title;
    if (DATA.companionIntro) els.companionIntro.textContent = DATA.companionIntro;

    renderPagerAndTimeline();
    renderCompanionReels(DATA.companionReels || []);
    renderEndCredits(DATA.credits || {});
    bindEvents();

    const qp = new URLSearchParams(window.location.search);
    const reqSceneId = (qp.get("scene") || "").trim().toUpperCase();
    let initialIdx = SCENES.findIndex((s) => s.id.toUpperCase() === reqSceneId);
    if (initialIdx < 0) {
      initialIdx = Math.max(0, SCENES.findIndex((s) => s.id === DATA.defaultSceneId));
    }

    const skipTicket =
      qp.get("ticket") !== "1" &&
      (qp.get("skipTicket") === "1" ||
        Boolean(reqSceneId) ||
        qp.get("starmap") === "1" ||
        qp.get("companion") === "1" ||
        qp.get("credits") === "1" ||
        qp.get("autoplay") === "1");
    initTicketCurtain(skipTicket);

    const rawRev = qp.get("reveal");
    const revealQa = rawRev !== null && Number.isFinite(Number(rawRev)) ? Number(rawRev) : 0;
    await mountSceneByIndex(initialIdx, revealQa);

    if (qp.get("autoplay") === "1") setAutoScreening(true);
    if (qp.get("index") === "1") openOverlay(els.indexOverlay);
    if (qp.get("companion") === "1") openOverlay(els.companionOverlay);
    if (qp.get("starmap") === "1") openStarmap();
    if (qp.get("credits") === "1") openCredits();

    fitStageBox();
    requestAnimationFrame(tick);
  }

  boot();
})();
