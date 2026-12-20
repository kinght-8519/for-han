/* 《再见绘梨》私人放映厅 — 极简美术馆留白主控（零剧透浮现、35mm 静谧音轨与伴读浮层） */
(() => {
  "use strict";

  const DATA = window.__SCENES_V2__ || { scenes: [], companionReels: [], credits: {} };
  const SCENES = Array.isArray(DATA.scenes) ? DATA.scenes : [];

  const els = {
    grainOverlay: document.getElementById("grainOverlay"),
    opticalCanvas: document.getElementById("opticalTrackCanvas"),
    appTitle: document.getElementById("appTitle"),
    companionOpenBtn: document.getElementById("companionOpenBtn"),
    audioToggleBtn: document.getElementById("audioToggleBtn"),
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
    creditsOverlay: document.getElementById("creditsOverlay"),
    creditsStage: document.getElementById("creditsStage"),
    creditsRoll: document.getElementById("creditsRoll"),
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
    audioEnabled: false,
    audioCtx: null,
    lastTickNotch: -1,
    lastCinemaPhase: "",
    burnHolding: false,
    activeVoice: null,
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
  // 1. 细腻 35mm 胶片微粒与可选轻拟音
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
    if (!state.audioEnabled) return null;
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

  function playMusicBoxNote(stepIdx) {
    const ac = ensureAudioCtx();
    if (!ac) return;
    try {
      const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      const freq = pentatonic[Math.abs(stepIdx) % pentatonic.length];
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.04, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.55);
    } catch (_e) {}
  }

  function playCinemaBoomSfx() {
    const ac = ensureAudioCtx();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(132, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.68);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    } catch (_e) {}
  }

  // -------------------------------------------------------------------------
  // 2. 场景挂载、防剧透字幕浮现与极简交互联动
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
    setCaptionRevealed(false);

    if (state.engineInstance) {
      try { state.engineInstance.destroy(); } catch (_e) {}
      state.engineInstance = null;
    }
    els.engineMount.innerHTML = "";

    // 调整画幅纵横比与横竖留白
    const ratio = Number(scene.aspect) > 0 ? Number(scene.aspect) : 2 / 3;
    const clampedRatio = Math.max(0.64, Math.min(1.62, ratio));
    els.stageViewport.style.aspectRatio = clampedRatio.toFixed(4);
    els.stageViewport.classList.toggle("is-landscape", clampedRatio > 1.12);

    // 仅展示时间与重庆地点，绝无剧透词
    els.sceneMeta.textContent = [scene.date, scene.place].filter(Boolean).join(" · ");
    els.sceneCaption.textContent = scene.caption || "";

    updateSlotsVisibility(state.activeEngineKey);
    syncPagerUi(safeIdx);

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

    resizeAll();

    // 仅用于测试链接 ?reveal=1 或 ?reveal=0.56 查看展开态，正常进入永远 100% 零剧透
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

  function stepScene(delta) {
    mountSceneByIndex(state.activeIdx + delta, false);
  }

  // -------------------------------------------------------------------------
  // 3. 左侧极淡 35mm 光学音轨与主循环
  // -------------------------------------------------------------------------
  let opticalCtx = null;

  function resizeAll() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const stageRect = els.stageViewport.getBoundingClientRect();
    if (state.engineInstance && stageRect.width > 0 && stageRect.height > 0) {
      state.engineInstance.resize(stageRect.width, stageRect.height, dpr);
    }

    const railRect = els.opticalCanvas.getBoundingClientRect();
    if (railRect.width > 0 && railRect.height > 0) {
      els.opticalCanvas.width = Math.round(railRect.width * dpr);
      els.opticalCanvas.height = Math.round(railRect.height * dpr);
      opticalCtx = els.opticalCanvas.getContext("2d");
      if (opticalCtx) opticalCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function drawOpticalSoundtrack(t) {
    if (!opticalCtx) return;
    const w = els.opticalCanvas.clientWidth;
    const h = els.opticalCanvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    opticalCtx.clearRect(0, 0, w, h);
    const voicePlaying = Boolean(state.activeVoice && state.activeVoice.playing);
    const targetEnergy = voicePlaying ? 0.92 : state.engineEnergy;
    state.smoothedEnergy += (targetEnergy - state.smoothedEnergy) * 0.1;
    const energy = Math.max(0.18, Math.min(1.1, state.smoothedEnergy));

    const cx = w * 0.62;
    const maxHalf = w * 0.28;
    const step = 4;
    const speed = voicePlaying ? 6.4 : 2.1 + energy * 3.0;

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

    const overlayActive =
      els.indexOverlay.classList.contains("open") ||
      els.companionOverlay.classList.contains("open") ||
      state.creditsOpen;

    if (state.engineInstance && !overlayActive) {
      state.engineInstance.update(dt, state.simTime);
      state.engineInstance.render();
    }

    if (state.activeVoice && state.activeVoice.playing) {
      const v = state.activeVoice;
      if (v.audio) {
        v.elapsed = v.audio.currentTime || 0;
      } else {
        v.elapsed += dt;
        if (v.elapsed >= v.duration) {
          v.elapsed = 0;
          updateVoiceVisual(v);
          stopActiveVoice();
        }
      }
      if (state.activeVoice === v) updateVoiceVisual(v);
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
  // 4. 极简时间线索引、防剧透伴读浮层与片尾演职员表
  // -------------------------------------------------------------------------
  function renderPagerAndTimeline() {
    els.pagerDots.innerHTML = "";
    els.timelineList.innerHTML = "";

    SCENES.forEach((sc, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "pager-dot";
      dot.setAttribute("aria-label", `第 ${i + 1} 幕`);
      dot.addEventListener("click", () => mountSceneByIndex(i, false));
      els.pagerDots.appendChild(dot);

      const row = document.createElement("button");
      row.type = "button";
      row.className = "timeline-item";
      const label = sc.indexLabel || [sc.date, sc.place].filter(Boolean).join(" · ");
      row.innerHTML = `<span class="tl-num">${String(i + 1).padStart(2, "0")}</span><span class="tl-label">${escapeHtml(label)}</span>`;
      row.addEventListener("click", () => {
        closeOverlay(els.indexOverlay);
        mountSceneByIndex(i, false);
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
          <div class="voice-bar">
            <button type="button" class="voice-play-btn" aria-label="播放伴读语音">▶</button>
            <div class="voice-wave-wrap">
              <div class="voice-bars" title="点击波形跳转">
                ${heights.map((h) => `<span style="height:${h}%"></span>`).join("")}
              </div>
              <div class="voice-sub">
                <span>${escapeHtml(card.voiceLabel || "伴读语音")}</span>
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

        const voiceObj = {
          cardEl: voiceBarEl,
          playBtn,
          bars,
          timeEl,
          duration: dur,
          elapsed: 0,
          playing: false,
          audio: card.audio ? new Audio(card.audio) : null,
        };

        if (voiceObj.audio) {
          voiceObj.audio.preload = "none";
          voiceObj.audio.addEventListener("ended", () => {
            voiceObj.elapsed = 0;
            updateVoiceVisual(voiceObj);
            stopActiveVoice();
          });
        }

        playBtn.addEventListener("click", () => {
          if (state.activeVoice === voiceObj && voiceObj.playing) {
            stopActiveVoice();
            return;
          }
          stopActiveVoice();
          if (voiceObj.elapsed >= voiceObj.duration - 0.1) voiceObj.elapsed = 0;
          voiceObj.playing = true;
          state.activeVoice = voiceObj;
          voiceBarEl.classList.add("playing");
          playBtn.textContent = "❚❚";
          if (voiceObj.audio) {
            voiceObj.audio.currentTime = voiceObj.elapsed;
            voiceObj.audio.play().catch(() => {
              voiceObj.audio = null;
            });
          }
          updateVoiceVisual(voiceObj);
        });

        barsWrap.addEventListener("click", (ev) => {
          const rect = barsWrap.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
          voiceObj.elapsed = ratio * voiceObj.duration;
          if (voiceObj.audio && !Number.isNaN(voiceObj.audio.duration)) {
            voiceObj.audio.currentTime = voiceObj.elapsed;
          }
          updateVoiceVisual(voiceObj);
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
  }

  function openCredits() {
    closeOverlay(els.companionOverlay);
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
  // 5. 绑定极简交互并启动
  // -------------------------------------------------------------------------
  function bindEvents() {
    els.audioToggleBtn.addEventListener("click", () => {
      state.audioEnabled = !state.audioEnabled;
      els.audioToggleBtn.classList.toggle("active", state.audioEnabled);
      els.audioToggleBtn.textContent = state.audioEnabled ? "声音开" : "声音";
      if (state.audioEnabled) {
        ensureAudioCtx();
        playMusicBoxNote(2);
      }
    });

    els.companionOpenBtn.addEventListener("click", () => openOverlay(els.companionOverlay));
    els.companionCloseBtn.addEventListener("click", () => closeOverlay(els.companionOverlay));
    els.indexOpenBtn.addEventListener("click", () => openOverlay(els.indexOverlay));
    els.indexCloseBtn.addEventListener("click", () => closeOverlay(els.indexOverlay));

    els.prevSceneBtn.addEventListener("click", () => stepScene(-1));
    els.nextSceneBtn.addEventListener("click", () => stepScene(1));

    // S04 激流 / 星河轻切换
    els.btnShowRapids.addEventListener("click", () => {
      if (state.engineInstance) state.engineInstance.setParam("progress", 0);
    });
    els.btnShowStarfall.addEventListener("click", () => {
      if (state.engineInstance) state.engineInstance.setParam("progress", 1);
    });

    // S02 长按片尾与重回暗场
    const startHold = (e) => {
      e.preventDefault();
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
      if (state.engineInstance) state.engineInstance.trigger("reset");
    });

    // 其余 10 幕：极淡「原片 / 回忆」丝滑切换
    els.btnShowRaw.addEventListener("click", () => {
      if (state.engineInstance) state.engineInstance.setParam("progress", 0);
    });
    els.btnShowMemory.addEventListener("click", () => {
      if (state.engineInstance) state.engineInstance.setParam("progress", 1);
    });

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
        return;
      }
      if (state.creditsOpen || els.companionOverlay.classList.contains("open") || els.indexOverlay.classList.contains("open")) {
        return;
      }
      if (e.key === "ArrowLeft") stepScene(-1);
      else if (e.key === "ArrowRight") stepScene(1);
    });

    window.addEventListener("resize", resizeAll);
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

    const rawRev = qp.get("reveal");
    const revealQa = rawRev !== null && Number.isFinite(Number(rawRev)) ? Number(rawRev) : 0;
    await mountSceneByIndex(initialIdx, revealQa);

    if (qp.get("index") === "1") openOverlay(els.indexOverlay);
    if (qp.get("companion") === "1") openOverlay(els.companionOverlay);
    if (qp.get("credits") === "1") openCredits();

    resizeAll();
    requestAnimationFrame(tick);
  }

  boot();
})();
