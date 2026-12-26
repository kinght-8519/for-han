(() => {
  'use strict';
  const M = (window.__MOBIUS_ENGINE__ = window.__MOBIUS_ENGINE__ || {});
  const clipUrl = './assets/foley/mobius_morph_chime.mp3';
  const duration = 11.5;
  const notes = [74, 76, 78, 81, 83, 86, 88, 90, 93, 98].map(n => 440 * 2 ** ((n - 69) / 12));
  // 与导演的点亮中线及原声一致。最后一秒留给录音厅的自然余响。
  const cues = [0, 3.22, 6.21, ...notes.map((_, i) => 7.74 + .09 * i), 9.8];

  function createSoundscape(cinemaAudio) {
    let disposed = false, running = false, ducked = false, seconds = 0, cursor = 0;
    let ac, master, sequence, air, clip, waiting, lastSync, drift, recording;
    const fading = new Set(), lastTap = [];
    const enabled = () => !disposed && !document.hidden && cinemaAudio?.isEnabled?.() &&
      !['silent', 'vacuum'].includes(cinemaAudio.getMode?.());

    function duck(on) {
      if (ducked === on) return;
      ducked = on;
      cinemaAudio.duck?.(on ? -6 : 0, on ? .42 : .82);
    }

    // 主放映机没有公开音频节点。只创建自己的轻量声场，收场时不动主时钟。
    function awaken() {
      if (!enabled()) return false;
      try {
        if (!ac) {
          const Context = window.AudioContext || window.webkitAudioContext;
          if (!Context) return false;
          ac = new Context();
          master = ac.createGain();
          master.connect(ac.destination);
          // 高频先在反射里耗散，避免高八度连续点亮时堆出硬边。
          const room = ac.createDelay(.2), felt = ac.createBiquadFilter();
          const feedback = ac.createGain(), wet = ac.createGain();
          room.delayTime.value = .067;
          felt.type = 'lowpass'; felt.frequency.value = 2100;
          feedback.gain.value = .39; wet.gain.value = .115;
          master.connect(room).connect(felt);
          felt.connect(feedback).connect(room);
          felt.connect(wet).connect(ac.destination);
        }
        if (ac.state === 'suspended' || ac.state === 'interrupted') ac.resume().catch(() => {});
        return true;
      } catch {
        ac?.close?.().catch(() => {});
        ac = master = air = null;
        return false;
      }
    }

    function envelope(source, dest, t, level, attack, length) {
      const env = ac.createGain(), gain = env.gain;
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(level, t + attack);
      gain.exponentialRampToValueAtTime(level * .32, t + attack + (length - attack) * .24);
      gain.exponentialRampToValueAtTime(.00001, t + length);
      gain.linearRampToValueAtTime(0, t + length + .01);
      source.connect(env).connect(dest);
    }

    function partial(dest, t, hz, level, attack, length, endHz = hz) {
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      if (hz !== endHz) osc.frequency.exponentialRampToValueAtTime(endHz, t + attack);
      envelope(osc, dest, t, level, attack, length);
      osc.start(t); osc.stop(t + length + .015);
    }

    function crystal(dest, t, i, strength) {
      const f = notes[i], peak = strength * (.059 - i * .0029);
      // 晶体第二振型略偏离整倍频，越高越轻；短泛音先消退，留下圆润基音。
      partial(dest, t, f, peak, .012 + i * .0007, 1.72 - i * .05);
      partial(dest, t + .003, f * 2.006, peak * (.155 - i * .011), .019, .54);
    }

    function silver(dest, t, strength) {
      const chord = [notes[0] / 4, notes[3] / 4, notes[0] / 2, notes[2] / 2, notes[1]];
      chord.forEach((hz, i) => partial(dest, t + .037 * i, hz,
        strength * [.044, .031, .023, .015, .007][i], .19 + .035 * i, 2.58 - i * .12));
    }

    function breath(t, length, startHz, endHz, level) {
      if (!air) {
        air = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
        const data = air.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const src = ac.createBufferSource(), band = ac.createBiquadFilter();
      src.buffer = air; band.type = 'bandpass'; band.Q.value = .92;
      band.frequency.setValueAtTime(startHz, t);
      band.frequency.exponentialRampToValueAtTime(endHz, t + length * .72);
      src.connect(band);
      envelope(band, sequence, t, level, length * .39, length);
      src.start(t); src.stop(t + length + .015);
    }

    function cue(index, t) {
      if (index === 0) {
        breath(t, .41, 1250, 480, .048);
        [0, 3, 5, 6].forEach((n, i) => partial(sequence, t + i * .185,
          notes[n] / 2, .046 / (1 + .52 * i), .028, 2.5));
      } else if (index === 1) {
        breath(t, 2.93, 330, 1880, .069);
        [0, 1, 2, 3, 4, 5].forEach((n, i) => partial(sequence, t + .14 * i,
          notes[n] / 2, .021 - i * .0018, .066, 2.07));
      } else if (index === 2) {
        breath(t, 1.97, 480, 2720, .055);
        // 两条银丝由低到高合入纯五度，收在第一颗亮前。
        partial(sequence, t, notes[0] / 4, .035, .98, 1.87, notes[0]);
        partial(sequence, t + .12, notes[3] / 4, .016, .93, 1.68, notes[3]);
      } else if (index === cues.length - 1) silver(sequence, t, 1.24);
      else crystal(sequence, t, index - 3, .69);
    }

    function synth() {
      if (!ac || (ac.state !== 'running' && !navigator.userActivation?.isActive)) return;
      if (!sequence) {
        sequence = ac.createGain(); sequence.connect(master);
      }
      // 十颗共用一次时钟读数，避免帧抖动改变敲击间隔。跳帧不挤奏旧音。
      const now = ac.currentTime;
      while (cursor < cues.length && cues[cursor] <= seconds + .32) {
        const i = cursor++, delta = cues[i] - seconds;
        if (delta < (i < 3 ? -1.1 : -.085)) continue;
        const at = now + Math.max(.003, delta);
        cue(i, at);
        if (i >= 3 && i < cues.length - 1) {
          while (cursor < cues.length - 1) {
            cue(cursor, at + cues[cursor] - cues[i]);
            cursor++;
          }
        }
      }
    }

    function retire(el, immediate) {
      el.onerror = el.onwaiting = el.onplaying = el.onloadedmetadata = null;
      const level = el.volume, start = performance.now();
      fading.add(el);
      function release() {
        if (!fading.has(el)) return;
        const p = (performance.now() - start) / 85;
        if (!immediate && enabled() && !el.paused && p < 1) {
          el.volume = level * (1 - p) ** 2;
          requestAnimationFrame(release);
        } else {
          fading.delete(el); el.muted = true; el.pause();
          el.removeAttribute('src'); el.load();
        }
      }
      release();
    }

    function dropClip(immediate) {
      if (!clip) return;
      const old = clip; clip = null;
      if (old.stop) old.stop(immediate);
      else retire(old, immediate);
    }

    // 建场的长帧会送来过时的时间戳。连续两帧同向偏离才校时，避开十颗琴音的起音段。
    function needsSync(clock) {
      const previous = drift;
      drift = clock - seconds;
      if (seconds >= 7.67 && seconds <= 8.65) return false;
      return Math.abs(drift) > .13 && Math.sign(drift) * previous > .13;
    }

    // 静态站可能不支持分段响应。整轨解码后按放映秒数起播，拖动续播不回片头。
    async function webSample() {
      const context = ac, take = clip = { loading: true, stop() {} };
      try {
        if (!recording) {
          recording = fetch(clipUrl).then(response => {
            if (!response.ok || response.status === 206) throw new Error('录音未收齐');
            return response.arrayBuffer();
          }).then(bytes => context.decodeAudioData(bytes));
        }
        const buffer = await recording;
        if (clip !== take || !running || !enabled()) return;
        // 若弱网恰好跨过第一颗点亮，留给已排好的十音完整收束，下一次重播复用录音。
        if (buffer.duration < duration || (sequence && seconds >= 7.6 && seconds < 8.65)) {
          dropClip(true); return;
        }
        const play = () => {
          const src = context.createBufferSource(), level = context.createGain();
          const now = context.currentTime;
          take.origin = now - seconds;
          src.buffer = buffer;
          level.gain.setValueAtTime(0, now);
          level.gain.linearRampToValueAtTime(.68, now + .032);
          src.connect(level).connect(context.destination);
          src.start(now, seconds);
          take.stop = immediate => {
            const end = context.currentTime;
            if (immediate) level.disconnect();
            else {
              level.gain.cancelScheduledValues(end);
              level.gain.setTargetAtTime(0, end, .014);
            }
            src.stop(end + (immediate ? 0 : .1));
          };
        };
        play(); take.loading = false; waiting = null;
        stopSynth(false);
        take.sync = () => {
          if (needsSync(context.currentTime - take.origin)) {
            take.stop(false); play(); lastSync = seconds;
          }
        };
      } catch {
        recording = null;
        if (clip === take) dropClip(true);
      }
    }

    function sample() {
      // 只认构建清单。双击打开时直接播放媒体，避免本地文件跨源取流。
      const files = window.__AVAILABLE_MEDIA__;
      if (!Array.isArray(files) || !files.includes(clipUrl)) return;
      waiting = seconds; lastSync = -1; drift = 0;
      if (location.protocol !== 'file:' && ac) { webSample(); return; }
      if (!window.Audio) return;
      const el = clip = new Audio();
      const fail = () => { if (clip === el) dropClip(true); };
      el.onerror = fail;
      el.onwaiting = () => { if (waiting == null) waiting = seconds; };
      el.onplaying = () => { waiting = null; };
      const seek = () => {
        try { el.currentTime = seconds; } catch { fail(); }
      };
      el.onloadedmetadata = () => { if (seconds > .045) seek(); };
      const resume = seconds > 0;
      el.volume = resume ? 0 : .68; el.preload = 'auto'; el.src = clipUrl;
      if (resume) {
        seek();
        if (clip !== el) return;
        const start = performance.now();
        const rise = () => {
          if (clip !== el) return;
          const p = Math.min(1, (performance.now() - start) / 95);
          el.volume = .68 * p;
          if (p < 1) requestAnimationFrame(rise);
        };
        requestAnimationFrame(rise);
      }
      try { el.play()?.catch(fail); } catch { fail(); }
    }

    function activate() {
      cursor = 0;
      while (cursor < cues.length && cues[cursor] < seconds - .00001) cursor++;
      duck(true);
      awaken();
      sample();
    }

    function stopSynth(immediate) {
      if (sequence) {
        const bus = sequence;
        sequence = null;
        if (immediate) bus.disconnect();
        else {
          bus.gain.setTargetAtTime(0, ac.currentTime, .014);
          setTimeout(() => bus.disconnect(), 110);
        }
      }
    }

    function halt(immediate) {
      duck(false);
      dropClip(immediate);
      stopSynth(immediate);
    }

    function startSequence(timelineT = 0) {
      if (disposed) return;
      halt(false);
      seconds = Number.isFinite(timelineT) ? Math.max(0, Math.min(1, timelineT)) * duration : 0;
      running = seconds < duration;
      if (!running || !enabled()) return;
      activate();
      if (!clip) synth();
    }

    function updateSequence(timelineT) {
      if (!running || !Number.isFinite(timelineT)) return;
      seconds = Math.max(0, Math.min(1, timelineT)) * duration;
      if (!enabled()) {
        if (ducked) silence();
      } else if (seconds < duration) {
        if (!ducked) activate();
        if (clip?.loading) {
          // 首次解码遇上画面建场可能延后几帧，先用合成垫底，录音就绪后淡接。
          if (seconds - waiting > .24) synth();
        } else if (clip) {
          if ((waiting != null && seconds - waiting > .6) || clip.ended) dropClip(true);
          else if (clip.sync && seconds - lastSync > .6) clip.sync();
          else if (clip.readyState >= 2 && !clip.seeking && seconds - lastSync > .6 &&
                   needsSync(clip.currentTime)) {
            lastSync = seconds;
            try { clip.currentTime = seconds; } catch { dropClip(true); }
          }
        }
        // 采样已包含十颗琴音，播放顺利时不叠加第二份音阶。
        if (!clip) synth();
      }
      if (seconds >= duration) { running = false; duck(false); }
    }

    function stopSequence() {
      if (!running) return;
      running = false; halt(false);
    }

    function playGemNote(i) {
      if (!Number.isInteger(i) || i < 0 || i >= notes.length || !awaken()) return;
      const now = ac.currentTime;
      if (now - lastTap[i] < .105) return;
      lastTap[i] = now;
      crystal(master, now + .003, i, 1);
    }

    function playSilverShimmer() {
      if (!awaken()) return;
      const now = ac.currentTime;
      if (now - lastTap[10] < .85) return;
      lastTap[10] = now;
      silver(master, now + .004, .84);
    }

    function silence() {
      halt(true);
      for (const el of [...fading]) retire(el, true);
      if (ac) {
        master?.disconnect();
        ac.close().catch(() => {});
        ac = master = air = null;
      }
      lastTap.length = 0;
    }

    function change() {
      if (!enabled()) silence();
      else if (running && !ducked) activate();
    }
    const off = window.CINEMA?.state?.on('audio:change', change);
    document.addEventListener('visibilitychange', change);
    function destroy() {
      if (disposed) return;
      disposed = true; running = false;
      off?.(); document.removeEventListener('visibilitychange', change);
      silence();
    }
    return { startSequence, updateSequence, stopSequence, playGemNote, playSilverShimmer, destroy };
  }
  M.audio = { createSoundscape };
})();
