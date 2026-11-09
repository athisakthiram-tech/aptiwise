/* AptiWise Policy Story music
 * Original background music generated in the browser with the Web Audio API,
 * so there is no copyrighted track to license. Style: soft South Indian feel,
 * Mohanam scale (C D E G A), tanpura-like drone, plucked veena-like melody,
 * light tabla-like taps. It follows the story: gentle at the start, quieter in
 * the rain scene, celebratory when the goal is reached.
 *
 * Also plays a music file the advisor chooses (mixed the same way).
 * music.stream() returns an audio MediaStream for recording into the video.
 */
(function (global) {
  'use strict';

  // Note frequencies (equal temperament, C4 = 261.63 Hz)
  var NOTE = {
    C2: 65.41, G2: 98.0, A2: 110.0, C3: 130.81, D3: 146.83, E3: 164.81, G3: 196.0, A3: 220.0,
    C4: 261.63, D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0,
    C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, C6: 1046.5
  };

  // 4 bars x 16 eighth-note steps. '.' = rest. Melody in Mohanam.
  var MELODY = [
    'C4 . E4 . G4 . A4 . G4 . E4 . D4 . . .',
    'E4 . G4 . A4 . C5 . A4 . G4 . E4 . . .',
    'G4 . A4 . G4 . E4 . D4 . E4 . D4 . C4 .',
    'D4 . E4 . G4 . E4 . D4 . C4 . . . . .'
  ].join(' ').split(' ');
  var BASS = ['C3', 'A2', 'G2', 'C3']; // one root per bar
  var BELLS = ['C5', 'E5', 'G5', 'A5', 'C6', 'A5', 'G5', 'E5'];

  var STYLES = {
    gentle: { bpm: 80, tabla: 0.7, bells: 0.0, lead: 1.0 },
    festive: { bpm: 96, tabla: 1.0, bells: 0.5, lead: 1.0 }
  };

  // How each of the 7 scenes changes the music (0 = scene 1)
  var SCENE_MIX = [
    { lead: 0.9, tabla: 0.4, bells: 0.0, drone: 1.0 }, // meet the family
    { lead: 1.0, tabla: 0.5, bells: 0.3, drone: 1.0 }, // the dream
    { lead: 1.0, tabla: 1.0, bells: 0.0, drone: 0.8 }, // daily premium comparison
    { lead: 0.6, tabla: 0.2, bells: 0.0, drone: 1.2 }, // protection in the rain
    { lead: 1.0, tabla: 1.0, bells: 0.2, drone: 0.8 }, // years pass
    { lead: 1.1, tabla: 1.2, bells: 1.0, drone: 0.7 }, // goal reached
    { lead: 0.8, tabla: 0.0, bells: 0.4, drone: 1.0 }  // advisor card
  ];

  function StoryMusic() {
    this.ctx = null;
    this.style = 'gentle';
    this.volume = 0.8;
    this.playing = false;
    this.sceneOf = function () { return 0; };
    this.fileEl = null;
    this.fileUrl = null;
    this._fileNode = null;
    this._timer = null;
    this._drone = null;
    this._voice = null;      // { buffers: AudioBuffer[], starts: number[] }
    this._voiceNodes = [];
  }

  StoryMusic.prototype.ensure = function () {
    if (this.ctx) return true;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    var ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    // Make-up gain after the compressor so the music is clearly audible on phone speakers
    var post = ctx.createGain();
    post.gain.value = 1.8;
    // Music goes through its own bus so it can be turned down under the voice-over.
    this.bus = ctx.createGain();
    this.bus.connect(this.master);
    this.master.connect(comp);
    comp.connect(post);
    post.connect(ctx.destination);
    this.dest = ctx.createMediaStreamDestination();
    post.connect(this.dest);
    this.noise = makeNoise(ctx);
    return true;
  };

  /** Create and resume the audio engine. Call directly inside a tap, before any waiting. */
  StoryMusic.prototype.unlock = function () {
    if (this.ensure() && this.ctx.state === 'suspended') this.ctx.resume();
  };

  /** 'gentle' | 'festive' | 'file' | 'off' */
  StoryMusic.prototype.setStyle = function (style) {
    var wasPlaying = this.playing;
    if (wasPlaying) this._halt(0.2);
    this.style = style;
    if (wasPlaying && style !== 'off') this.start(this._lastStart || 0);
  };

  StoryMusic.prototype.setFile = function (file) {
    if (this.fileUrl) URL.revokeObjectURL(this.fileUrl);
    this.fileUrl = file ? URL.createObjectURL(file) : null;
    if (!this.fileEl) {
      this.fileEl = new Audio();
      this.fileEl.preload = 'auto';
    }
    this.fileEl.src = this.fileUrl || '';
  };

  StoryMusic.prototype.hasMusic = function () {
    return this.style === 'gentle' || this.style === 'festive' || (this.style === 'file' && !!this.fileUrl);
  };
  StoryMusic.prototype.hasSound = function () {
    return this.hasMusic() || !!this._voice;
  };

  /** Decode voice clips (ArrayBuffers of MP3) and return their AudioBuffers. */
  StoryMusic.prototype.decodeVoice = function (arrayBuffers) {
    if (!this.ensure()) return Promise.reject(new Error('Audio is not supported in this browser.'));
    var ctx = this.ctx;
    return Promise.all(arrayBuffers.map(function (ab) {
      return new Promise(function (resolve, reject) {
        var p = ctx.decodeAudioData(ab, resolve, reject);
        if (p && p.then) p.then(resolve, reject);
      });
    }));
  };

  /** Voice-over: one AudioBuffer per scene, started at that scene's start time (seconds). null clears it. */
  StoryMusic.prototype.setVoice = function (buffers, starts) {
    this._stopVoice();
    this._voice = buffers ? { buffers: buffers, starts: starts } : null;
  };

  StoryMusic.prototype._stopVoice = function () {
    this._voiceNodes.forEach(function (n) { try { n.stop(); } catch (e) { /* already stopped */ } });
    this._voiceNodes = [];
  };

  /** Start (or restart) from a story time in seconds. Call from a click so the browser allows sound. */
  StoryMusic.prototype.start = function (storySeconds) {
    if (!this.hasSound() || !this.ensure()) return;
    var ctx = this.ctx, self = this;
    if (ctx.state === 'suspended') ctx.resume();
    this._halt(0);
    this._lastStart = storySeconds || 0;
    this.playing = true;
    var now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0, now);
    this.master.gain.linearRampToValueAtTime(this.volume, now + 0.6);
    // Duck the music under the voice-over
    this.bus.gain.setValueAtTime(this._voice ? 0.32 : 1, now);
    this._startVoice(storySeconds || 0, now);
    if (!this.hasMusic()) return;

    if (this.style === 'file') {
      if (!this.fileUrl) return;
      if (!this._fileNode) { this._fileNode = ctx.createMediaElementSource(this.fileEl); this._fileNode.connect(this.bus); }
      try { this.fileEl.currentTime = this.fileEl.duration ? (storySeconds % this.fileEl.duration) : 0; } catch (e) { /* not loaded yet */ }
      var p = this.fileEl.play(); if (p && p.catch) p.catch(function () {});
      return;
    }

    var st = STYLES[this.style];
    var stepDur = 60 / st.bpm / 2;
    this._step = Math.floor((storySeconds || 0) / stepDur) % 64;
    this._next = now + 0.05;
    this._drone = startDrone(ctx, this.bus);
    this._timer = setInterval(function () { self._schedule(st, stepDur); }, 40);
    this._schedule(st, stepDur);
  };

  StoryMusic.prototype._schedule = function (st, stepDur) {
    var ctx = this.ctx;
    while (this._next < ctx.currentTime + 0.2) {
      var mix = SCENE_MIX[Math.min(SCENE_MIX.length - 1, Math.max(0, this.sceneOf()))];
      var s = this._step, t = this._next, inBar = s % 16;
      if (this._drone) this._drone.level(mix.drone, t);
      var m = MELODY[s];
      if (m && m !== '.') pluck(ctx, this.bus, NOTE[m], t, 0.17 * mix.lead * st.lead);
      if (inBar === 0) pluck(ctx, this.bus, NOTE[BASS[Math.floor(s / 16)]], t, 0.16, true);
      var tb = mix.tabla * st.tabla;
      if (tb > 0) {
        if (inBar === 0 || inBar === 6 || inBar === 8) tablaLow(ctx, this.bus, this.noise, t, 0.32 * tb);
        if (inBar === 4 || inBar === 12) tablaHigh(ctx, this.bus, this.noise, t, 0.16 * tb);
        if (tb >= 1 && (inBar === 2 || inBar === 10 || inBar === 14)) tablaHigh(ctx, this.bus, this.noise, t, 0.07 * tb);
      }
      var bl = Math.max(mix.bells, st.bells * (mix.bells > 0 ? 1 : 0));
      if (bl > 0 && inBar % 2 === 0) bell(ctx, this.bus, NOTE[BELLS[(s / 2) % BELLS.length]], t, 0.05 * bl);
      this._step = (s + 1) % 64;
      this._next += stepDur;
    }
  };

  StoryMusic.prototype._startVoice = function (storySeconds, now) {
    this._stopVoice();
    if (!this._voice) return;
    var ctx = this.ctx, self = this, v = this._voice;
    var voiceGain = ctx.createGain();
    voiceGain.gain.value = 1.1;
    voiceGain.connect(this.master);
    v.buffers.forEach(function (buf, i) {
      if (!buf) return;
      var lead = 0.35; // a short pause after each scene appears, before the voice starts
      var at = v.starts[i] + lead;
      if (at + buf.duration <= storySeconds) return; // already spoken
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(voiceGain);
      var offset = Math.max(0, storySeconds - at);
      src.start(now + Math.max(0, at - storySeconds) + 0.05, offset);
      self._voiceNodes.push(src);
    });
  };

  StoryMusic.prototype._halt = function (fade) {
    this._stopVoice();
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    if (this._drone) { this._drone.stop(fade); this._drone = null; }
    if (this.fileEl) this.fileEl.pause();
    this.playing = false;
  };

  /** Pause now (short fade). */
  StoryMusic.prototype.pause = function () {
    if (!this.ctx) return;
    var now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.15);
    this._halt(0.15);
  };

  /** Fade out over `seconds` and stop. */
  StoryMusic.prototype.fadeOut = function (seconds) {
    if (!this.ctx || !this.playing) return;
    var self = this, now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + seconds);
    this.playing = false;
    setTimeout(function () { if (!self.playing) self._halt(0); }, seconds * 1000 + 50);
  };

  /** Audio stream to add to a MediaRecorder, or null when there is no sound. */
  StoryMusic.prototype.stream = function () {
    if (!this.hasSound() || !this.ensure()) return null;
    return this.dest.stream;
  };

  /* ---------- instruments ---------- */
  function makeNoise(ctx) {
    var len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Veena-like pluck: bright attack, quick decay, slight pitch bend into the note
  function pluck(ctx, out, freq, t, vol, bass) {
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'triangle'; o2.type = 'sawtooth';
    var dur = bass ? 1.6 : 0.9;
    o1.frequency.setValueAtTime(freq * 0.985, t); o1.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
    o2.frequency.setValueAtTime(freq * 0.985, t); o2.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
    var g2 = ctx.createGain(); g2.gain.value = bass ? 0.15 : 0.35;
    f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(bass ? 900 : 3200, t); f.frequency.exponentialRampToValueAtTime(bass ? 300 : 900, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(out);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  function bell(ctx, out, freq, t, vol) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o2.type = 'sine';
    o.frequency.value = freq; o2.frequency.value = freq * 2.76;
    var g2 = ctx.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(t + 1.25); o2.stop(t + 1.25);
  }

  // Low tabla (bayan-like): pitched thump that bends down
  function tablaLow(ctx, out, noise, t, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.25);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
  }

  // High tabla (dayan-like): short ringing tap
  function tablaHigh(ctx, out, noise, t, vol) {
    var n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.1);
    var o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 520;
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(vol * 0.6, t + 0.003); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.2);
  }

  // Tanpura-like drone on Sa and Pa with a slowly moving filter
  function startDrone(ctx, out) {
    var g = ctx.createGain(), f = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 4;
    lfo.frequency.value = 0.25; lfoGain.gain.value = 350;
    lfo.connect(lfoGain); lfoGain.connect(f.frequency);
    var base = 0.035;
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(base, ctx.currentTime + 1.2);
    var oscs = [NOTE.C2, NOTE.G2, NOTE.C3, NOTE.C3 * 1.003].map(function (fr) {
      var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); return o;
    });
    f.connect(g); g.connect(out); lfo.start();
    var last = 1;
    return {
      level: function (x, t) { if (x !== last) { last = x; g.gain.setTargetAtTime(base * x, t, 0.5); } },
      stop: function (fade) {
        var now = ctx.currentTime;
        g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0, now + (fade || 0.05));
        var end = now + (fade || 0.05) + 0.05;
        oscs.forEach(function (o) { o.stop(end); }); lfo.stop(end);
      }
    };
  }

  global.StoryMusic = StoryMusic;
})(window);
