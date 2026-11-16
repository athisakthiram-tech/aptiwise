/* AptiWise Story Maker page logic */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var story = new PolicyStory($('cv'));
  var inr = PolicyStory.inr;
  var lang = 'en';
  var media = { photo: null, benPhoto: null, quote: null, advPhoto: null };
  var yearsTouched = false;
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

  /* ---------- advisor details remembered on this device ---------- */
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  ['adv', 'phone'].forEach(function (k) { var v = store('aw-story-' + k); if (v) $(k).value = v; $(k).addEventListener('input', function () { store('aw-story-' + k, $(k).value); }); });

  /* ---------- prefill from the CRM link: maker.html?name=...&adv=... ---------- */
  try {
    var qs = new URLSearchParams(location.search);
    if (qs.get('name')) $('cust').value = qs.get('name').slice(0, 60);
    if (qs.get('adv') && !$('adv').value) { $('adv').value = qs.get('adv').slice(0, 60); store('aw-story-adv', $('adv').value); }
  } catch (e) { /* ignore bad query strings */ }

  function radio(name, def) { var r = document.querySelector('input[name=' + name + ']:checked'); return r ? r.value : def; }
  function goal() { return radio('goal', 'edu'); }

  /* ---------- usage tracking (no customer details: only the action and story settings) ---------- */
  function track(event) {
    try {
      fetch('/api/story/event', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: event,
          goal: goal(),
          lang: lang,
          voice: $('voice') ? $('voice').value : 'off',
          music: $('music') ? $('music').value : 'off'
        })
      }).catch(function () { /* offline or static hosting: ignore */ });
    } catch (e) { /* never block the story */ }
  }

  function data() {
    return {
      cust: $('cust').value, ben: $('ben').value, goal: goal(), sa: $('sa').value, monthly: $('monthly').value,
      years: $('years').value, plan: $('plan').value, closing: $('closing').value,
      adv: $('adv').value, phone: $('phone').value, lang: lang,
      custG: radio('custG', 'm'), spouse: radio('spouse', 'on'), kidG: radio('kidG', 'girl'), kids: radio('kids', '1'),
      photo: media.photo, benPhoto: media.benPhoto, quote: media.quote, advPhoto: media.advPhoto
    };
  }

  function updateDaily() {
    var m = +$('monthly').value || 0, pd = m * 12 / 365, item = PolicyStory.dailyCompare(pd);
    $('perday').textContent = inr(pd);
    $('perday-note').textContent = 'a day, ' + (item ? item.shortEn : "a small amount for the family's future");
  }

  function updateGoalFields() {
    var g = goal(), child = g === 'edu' || g === 'marriage';
    $('ben-wrap').hidden = !child; $('benphoto-wrap').hidden = !(child || g === 'family');
    $('benphoto-wrap').firstChild.textContent = 'Child photo';
    $('kids-wrap').hidden = g === 'retire';
    $('sp-label').textContent = radio('custG', 'm') === 'f' ? 'Show her husband' : 'Show his wife';
    if (!yearsTouched) $('years').value = PolicyStory.GOAL_YEARS[g];
  }

  function refresh() { updateDaily(); story.set(data()); }

  $('form').addEventListener('input', function (e) { if (e.target.id === 'years') yearsTouched = true; refresh(); });
  $('form').addEventListener('change', function (e) {
    if (e.target.name === 'goal') { updateGoalFields(); story.seek(story.sceneStart(5) + 3); }
    else if (e.target.name === 'custG') updateGoalFields();
    else if (e.target.name === 'spouse' || e.target.name === 'kidG' || e.target.name === 'kids') story.seek(3);
    refresh();
  });
  $('form').addEventListener('submit', function (e) { e.preventDefault(); });

  function setLang(l) { lang = l; $('lang-en').setAttribute('aria-pressed', l === 'en'); $('lang-ta').setAttribute('aria-pressed', l === 'ta'); refresh(); }
  $('lang-en').onclick = function () { setLang('en'); };
  $('lang-ta').onclick = function () { setLang('ta'); };

  /* ---------- music ---------- */
  var music = window.StoryMusic ? new window.StoryMusic() : null;
  if (music) {
    music.sceneOf = function () { return story.sceneIndex(); };
    var savedStyle = store('aw-story-music');
    if (savedStyle && savedStyle !== 'file') $('music').value = savedStyle;
    music.setStyle($('music').value);
  } else {
    $('music').disabled = true;
    $('music-msg').textContent = 'Music is not supported in this browser.';
  }
  $('music').addEventListener('change', function () {
    var v = $('music').value;
    $('musicfile-wrap').hidden = v !== 'file';
    if (v !== 'file') store('aw-story-music', v);
    if (music) music.setStyle(v);
    $('music-msg').textContent = v === 'file'
      ? 'Choose a song or tune you have the right to share. It is saved in the video.'
      : v === 'off' ? 'The video will be silent.' : 'Plays with the story and is saved in the video. Tap Play story to hear it.';
  });
  $('musicfile').addEventListener('change', function () {
    var f = $('musicfile').files[0];
    if (music) music.setFile(f || null);
    $('music-msg').textContent = f ? 'Using ' + f.name + '. Tap Play story to hear it.' : 'Choose a music file.';
  });

  /* ---------- playback ---------- */
  var fadeStarted = false;
  story.onTick = function (p) {
    $('prog').style.width = (p * 100) + '%';
    // Fade the music out over the last 1.5 seconds of the story
    if (music && story.playing && !fadeStarted && story.T > story.total - 1.5) { fadeStarted = true; music.fadeOut(1.5); }
  };
  story.onEnd = function () {
    $('play').textContent = 'Play again';
    if (music) music.pause();
    if (recorder && recorder.state === 'recording') setTimeout(function () { recorder.stop(); }, 150);
  };
  /* ---------- voice-over (logged-in advisors; voice made on the AptiWise server) ---------- */
  var voiceCache = {};
  function voiceChoice() { return $('voice').value; } // 'off' | 'female' | 'male'
  function showVoiceMsg(text, link, isError) {
    var el = $('voice-msg');
    el.textContent = text;
    el.classList.toggle('err', !!(link || isError));
    if (link) {
      el.appendChild(document.createTextNode(' '));
      var a = document.createElement('a');
      a.href = link.href; a.textContent = link.label;
      el.appendChild(a);
    }
  }
  function base64ToArrayBuffer(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  /** Gets the voice for the current story and fits the scenes to it. Resolves true when ready to play. */
  function prepareVoice() {
    if (!music || voiceChoice() === 'off') {
      if (music) music.setVoice(null);
      story.setDurations(null);
      return Promise.resolve(true);
    }
    var lines = story.narration(), lang = lang_(), gender = voiceChoice();
    var key = JSON.stringify([lines, lang, gender]);
    var cached = voiceCache[key];
    var job = cached ? Promise.resolve(cached) : fetch('/api/story/voice', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: lines, lang: lang, gender: gender })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) { var e = new Error(body.error || 'Voice-over failed.'); e.code = body.code || res.status; throw e; }
        return music.decodeVoice(body.clips.map(base64ToArrayBuffer));
      });
    }).then(function (buffers) {
      voiceCache = {}; voiceCache[key] = buffers; // keep only the latest story's voice
      return buffers;
    });
    if (!cached) setStatus('Preparing the voice-over...');
    return job.then(function (buffers) {
      // Each scene lasts long enough for its line (+ a short pause); the last one leaves room to fade out.
      story.setDurations(buffers.map(function (b, i) { return 0.35 + b.duration + (i === buffers.length - 1 ? 2.0 : 0.6); }));
      var starts = buffers.map(function (b, i) { return story.sceneStart(i); });
      music.setVoice(buffers, starts);
      if (!cached) setStatus('');
      showVoiceMsg(lang === 'ta' ? 'Voice-over ready. Tip: type names in Tamil letters so they are read correctly.' : 'Voice-over ready.');
      return true;
    }).catch(function (e) {
      music.setVoice(null);
      story.setDurations(null);
      setStatus('');
      if (e.code === 'login_required' || e.code === 401) {
        showVoiceMsg('Voice-over is free for AptiWise members.', { href: '/login?next=/dashboard', label: 'Log in or create a free account' });
      } else {
        showVoiceMsg((e.message || 'Voice-over failed.') + ' You can choose No voice and continue.', null, true);
      }
      return false;
    });
  }
  function lang_() { return lang; }

  var busy = false, playCounted = false;
  function startPlayback(fromStart, then) {
    if (busy) return;
    if (music) music.unlock(); // inside the tap, so the phone allows sound
    busy = true; $('play').disabled = true; $('restart').disabled = true;
    prepareVoice().then(function (ok) {
      busy = false; $('play').disabled = false; $('restart').disabled = false;
      if (!ok) { if (then) then(false); return; }
      // Count a play once per run: the first play, "Start over", or a replay after the end (not pause/resume).
      var newRun = fromStart || !playCounted || story.T >= story.total - 0.01;
      if (fromStart) story.restart(); else story.play();
      if (newRun) { playCounted = true; track('played'); }
      fadeStarted = false;
      if (music) music.start(story.T);
      $('play').textContent = 'Pause';
      if (then) then(true);
    });
  }
  $('play').onclick = function () {
    if (story.playing) { story.pause(); if (music) music.pause(); $('play').textContent = 'Play story'; }
    else startPlayback(false);
  };
  $('restart').onclick = function () { startPlayback(true); };
  $('voice').addEventListener('change', function () {
    store('aw-story-voice', voiceChoice());
    if (story.playing) { story.pause(); if (music) music.pause(); $('play').textContent = 'Play story'; }
    if (voiceChoice() === 'off') { if (music) music.setVoice(null); story.setDurations(null); showVoiceMsg('No voice. Music only.'); }
    else showVoiceMsg('Reads the story aloud in the story language. Free for AptiWise members. Tap Play story to hear it.');
  });
  (function () { var v = store('aw-story-voice'); if (v === 'female' || v === 'male' || v === 'off') $('voice').value = v; })();

  /* ---------- uploads ---------- */
  function readImage(file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = r.result; };
      r.onerror = rej; r.readAsDataURL(file);
    });
  }
  function bindImage(id, key) {
    $(id).addEventListener('change', function () {
      var f = $(id).files[0];
      if (!f) { media[key] = null; refresh(); return; }
      readImage(f).then(function (im) { media[key] = im; refresh(); }).catch(function () { setStatus('That photo could not be opened. Try a JPG or PNG.', true); });
    });
  }
  bindImage('photo', 'photo'); bindImage('benPhoto', 'benPhoto');

  /* The advisor's photo for the last scene: made small and kept on this phone */
  function smallPhoto(im) {
    var s = Math.min(1, 320 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }
  function useAdvPhoto(url) {
    var im = new Image();
    im.onload = function () { media.advPhoto = im; refresh(); };
    im.src = url;
  }
  (function () { var saved = store('aw-story-advphoto'); if (saved) { useAdvPhoto(saved); $('advphoto-msg').textContent = 'Your saved photo is used. Choose another to change it.'; } })();
  $('advPhoto').addEventListener('change', function () {
    var f = $('advPhoto').files[0];
    if (!f) return;
    readImage(f).then(function (im) {
      var url = smallPhoto(im);
      store('aw-story-advphoto', url); useAdvPhoto(url); story.seek(story.sceneStart(6) + 2);
      $('advphoto-msg').textContent = 'Photo saved on this phone. It appears in the last scene.';
    }).catch(function () { setStatus('That photo could not be opened. Try a JPG or PNG.', true); });
  });

  function loadScript(src) {
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function pdfFirstPage(file) {
    var ready = window.pdfjsLib ? Promise.resolve() : loadScript(PDFJS + 'pdf.min.js');
    return ready.then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
      return file.arrayBuffer();
    }).then(function (buf) { return window.pdfjsLib.getDocument({ data: buf }).promise; })
      .then(function (pdf) { return pdf.getPage(1); })
      .then(function (page) {
        var vp = page.getViewport({ scale: 2 }), c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { return c; });
      });
  }
  $('quote').addEventListener('change', function () {
    var f = $('quote').files[0], msg = $('quote-msg');
    if (!f) { media.quote = null; msg.textContent = 'Shown in the last scene. For a PDF, the first page is used.'; refresh(); return; }
    msg.textContent = 'Reading ' + f.name + '...';
    var job = f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? pdfFirstPage(f) : readImage(f);
    job.then(function (img) {
      media.quote = img; msg.textContent = 'Added ' + f.name + '. It appears in scene 7.'; refresh(); story.seek(6 * 5 + 2);
    }).catch(function () { media.quote = null; msg.textContent = 'Could not read that file. Upload a clear photo or a PDF of the quotation.'; refresh(); });
  });

  /* ---------- video ---------- */
  var recorder = null, videoBlob = null, videoFile = null, videoUrl = null, videoName = '';
  function setStatus(t, err) { $('status').textContent = t; $('status').classList.toggle('err', !!err); }
  var canRecord = !!(window.MediaRecorder && $('cv').captureStream);
  if (!canRecord) { $('rec').disabled = true; setStatus('This browser cannot make videos. Use Chrome, or play the story and use your phone screen recorder.'); }

  function lock(on) { $('rec').disabled = on; $('play').disabled = on; $('restart').disabled = on; $('form').querySelectorAll('input,button,select').forEach(function (el) { el.disabled = on; }); }

  $('rec').onclick = function () {
    if (music && music.style === 'file' && !music.fileUrl) { setStatus('Choose a music file first, or pick another music option.', true); return; }
    if (music) music.unlock();
    lock(true);
    prepareVoice().then(function (ok) {
      if (!ok) { lock(false); return; }
      beginRecording();
    });
  };
  function beginRecording() {
    var audio = music ? music.stream() : null;
    var withAudio = !!(audio && audio.getAudioTracks().length);
    var types = withAudio
      ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    var mime = types.filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0] || '';
    var ext = mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
    var chunks = [], canvasStream = $('cv').captureStream(30);
    var stream = withAudio ? new MediaStream(canvasStream.getVideoTracks().concat(audio.getAudioTracks())) : canvasStream;
    try { recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 5000000, audioBitsPerSecond: 128000 } : {}); }
    catch (e) { lock(false); setStatus('Video recording could not start in this browser.', true); return; }
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = function () {
      // Plain type without codec details: Android's share target rejects 'video/mp4;codecs=...'
      var plainType = (mime || 'video/webm').split(';')[0];
      var recorded = new Blob(chunks, { type: plainType });
      setStatus('Finishing the video...');
      // Phones record MP4 in ~3 second pieces with a 0-second length in the header, so galleries and
      // WhatsApp play only the first 3-4 seconds. Rewrite it as one normal MP4 with its real length.
      var fixed = ext === 'mp4' && window.AptiMp4 && recorded.arrayBuffer
        ? recorded.arrayBuffer().then(function (buf) {
            var out = window.AptiMp4.fixMp4(buf);
            return out ? new Blob([out], { type: plainType }) : recorded;
          }).catch(function () { return recorded; })
        : Promise.resolve(recorded);
      fixed.then(function (blob) { finishVideo(blob, plainType); });
    };
    function finishVideo(blob, plainType) {
      track('video_made');
      lock(false);
      videoBlob = blob;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoUrl = URL.createObjectURL(videoBlob);
      var d = PolicyStory.normalize(data());
      // ASCII-only file name: some apps drop files with non-Latin names
      var base = d.cust.normalize('NFKD').replace(/[^A-Za-z0-9 ]/g, '').trim().replace(/\s+/g, '-');
      videoName = (base ? base + '-' : '') + 'policy-story.' + ext;
      videoFile = new File([videoBlob], videoName, { type: plainType });
      $('dl').href = videoUrl; $('dl').setAttribute('download', videoName);
      // Invite the advisor to keep following up with this customer in the CRM
      $('save-lead-name').textContent = d.cust;
      $('save-lead-link').href = '/leads/new?' + new URLSearchParams({ name: d.cust }).toString();
      $('save-lead').hidden = false;
      $('out').hidden = false;
      var canShare = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [videoFile] }));
      $('share').hidden = !canShare;
      setStatus('Video ready (' + (videoBlob.size / 1048576).toFixed(1) + ' MB).' +
        (canShare ? ' Tap Share video and choose WhatsApp.' : ' Tap Download video, then send it from your Gallery or Files.'));
    }
    lock(true); $('out').hidden = true; $('save-lead').hidden = true;
    setStatus('Recording the story, about ' + Math.round(story.total) + ' seconds. Keep this screen open.');
    story.restart(); fadeStarted = false;
    if (music) music.start(0);
    $('play').textContent = 'Pause';
    recorder.start(500);
  };

  $('dl').addEventListener('click', function () { track('downloaded'); });
  $('share').onclick = function () {
    if (!videoFile) return;
    // Share only the file (no title or text): the most widely accepted form on Android.
    navigator.share({ files: [videoFile] })
      .then(function () { track('shared'); setStatus('Shared.'); })
      .catch(function (e) {
        if (e && e.name === 'AbortError') return; // the advisor closed the share menu
        setStatus('Sharing did not open on this phone (' + ((e && (e.name || e.message)) || 'error') +
          '). Tap Download video, then open it in your Gallery or Files and share to WhatsApp.', true);
        $('dl').focus();
      });
  };

  /* ---------- offline support (same service worker as the CRM) ---------- */
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () { /* optional */ });

  /* ---------- start ---------- */
  updateGoalFields(); refresh();
  var fonts = document.fonts ? Promise.all([document.fonts.load("800 40px 'Baloo Thambi 2'"), document.fonts.load("500 30px 'Hind Madurai'"), document.fonts.load("800 40px 'Baloo Thambi 2'", 'தமிழ்')]).catch(function () {}) : Promise.resolve();
  void fonts.then(refresh);
})();
