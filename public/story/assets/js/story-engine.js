/* AptiWise Policy Story engine
 * Draws a 7-scene animated story on a 720x1280 canvas.
 * Usage: const s = new PolicyStory(canvas); s.set({...data}); s.play();
 */
(function (global) {
  'use strict';

  var W = 720, H = 1280, GY = 790, DUR = 5, N = 7, TOTAL = DUR * N;

  var C = {
    deep: '#23306B', gold: '#E9A21A', goldD: '#B97A06', leaf: '#2E8B57', leafD: '#226B43',
    sky1: '#8FD3F4', sky2: '#E6F6FF', skin: '#C98B5E', skinC: '#D9A074', hair: '#2B1D16',
    rose: '#E05A7A', teal: '#1E9AA8', saffron: '#F28C28', muted: '#5B6185', text: '#3A4170'
  };

  var GOAL_YEARS = { edu: 15, marriage: 20, retire: 20, home: 15, family: 20 };

  function ease(t) { t = Math.min(Math.max(t, 0), 1); return 1 - Math.pow(1 - t, 3); }
  function clamp(t, a, b) { return Math.min(Math.max((t - a) / (b - a), 0), 1); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function inr(n) { return '₹' + Math.round(Math.max(0, n || 0)).toLocaleString('en-IN'); }

  // Captions format amounts with money(); narration() swaps in a spoken form ("10 lakh rupees").
  var money = inr;
  function shortNum(x) { return String(Math.round(x * 100) / 100); }
  function spokenMoney(n, lang) {
    n = Math.round(Math.max(0, n || 0));
    var rupees = lang === 'ta' ? ' ரூபாய்' : ' rupees';
    if (n >= 10000000) return shortNum(n / 10000000) + (lang === 'ta' ? ' கோடி' : ' crore') + rupees;
    if (n >= 100000) return shortNum(n / 100000) + (lang === 'ta' ? ' லட்சம்' : ' lakh') + rupees;
    return n.toLocaleString('en-IN') + rupees;
  }

  /* ---------- everyday comparison for the daily premium ----------
   The first item that costs MORE than the daily premium is used: "less than one ___".
   Prices are typical Tamil Nadu prices; above the last item there is no comparison. */
  var COMPARE = [
    { key: 'tea', price: 15, en: 'Less than one cup of tea.', ta: 'ஒரு டீ விலையை விடக் குறைவு!',
      shortEn: 'less than one tea', shortTa: 'ஒரு டீ-யை விடக் குறைவு' },
    { key: 'coffee', price: 30, en: 'Less than one cup of coffee.', ta: 'ஒரு காபி விலையை விடக் குறைவு!',
      shortEn: 'less than one coffee', shortTa: 'ஒரு காபியை விடக் குறைவு' },
    { key: 'meal', price: 120, en: 'Less than one meal.', ta: 'ஒரு வேளை சாப்பாட்டு விலையை விடக் குறைவு!',
      shortEn: 'less than one meal', shortTa: 'ஒரு சாப்பாட்டை விடக் குறைவு' },
    { key: 'petrol', price: 210, en: 'Less than two litres of petrol.', ta: 'இரண்டு லிட்டர் பெட்ரோல் விலையை விடக் குறைவு!',
      shortEn: 'less than 2 litres of petrol', shortTa: '2 லிட்டர் பெட்ரோலை விடக் குறைவு' },
    { key: 'dinner', price: 800, en: 'Less than one family dinner at a hotel.', ta: 'குடும்பத்துடன் ஒரு ஹோட்டல் சாப்பாட்டு விலையை விடக் குறைவு!',
      shortEn: 'less than a family hotel dinner', shortTa: 'ஒரு குடும்ப ஹோட்டல் சாப்பாட்டை விடக் குறைவு' },
    { key: 'movie', price: 1500, en: 'Less than one family movie outing.', ta: 'குடும்பத்துடன் ஒரு சினிமா செலவை விடக் குறைவு!',
      shortEn: 'less than a family movie outing', shortTa: 'ஒரு குடும்ப சினிமா செலவை விடக் குறைவு' }
  ];
  function dailyCompare(pd) {
    for (var k = 0; k < COMPARE.length; k++) if (pd < COMPARE[k].price) return COMPARE[k];
    return null;
  }

  /* ---------- copy (English / Tamil) ---------- */
  var L = {
    en: {
      goal: function (d) {
        var b = d.ben || 'the child';
        return { edu: b + "'s education", marriage: b + "'s marriage", retire: 'a peaceful retirement',
          home: 'a home of their own', family: 'a safe future for the family' }[d.goal];
      },
      intro: function (d) {
        var b = d.ben || 'the child';
        return { edu: d.cust + ' loves ' + b + ' more than anything.', marriage: d.cust + ' loves ' + b + ' more than anything.',
          retire: d.cust + ' works hard every day for the family.', home: d.cust + ' and the family live in a rented house.',
          family: d.cust + ' takes care of the whole family.' }[d.goal];
      },
      daily: function (d, pd) {
        var item = dailyCompare(pd);
        return ['Just ' + money(pd) + ' a day.',
          (item ? item.en : 'A small daily amount for the family\'s future.') + ' That is ' + money(d.monthly) + ' a month.'];
      },
      caps: function (d, pd, n) {
        var g = L.en.goal(d);
        return [
          ['This is ' + d.cust + '.', L.en.intro(d)],
          [d.cust + "'s dream: " + g + '.', 'Big dreams need a plan' + (d.plan ? '. ' + d.cust + ' chooses ' + d.plan + '.' : '.')],
          L.en.daily(d, pd),
          ['Protected from day one.', 'If something happens to ' + d.cust + ', the family gets ' + money(d.sa) + '.'],
          ['Year after year, the plan keeps working.', money(d.monthly) + ' a month, until ' + (d.year + d.years) + '.'],
          ['Goal reached: ' + g + '.', 'Premiums paid over ' + d.years + ' years: ' + money(d.monthly * 12 * d.years) + '. Cover all along: ' + money(d.sa) + '.'],
          [d.closing || 'Plan your future today.', 'Illustration only. Actual benefits as per the policy document.']
        ];
      },
      perDay: 'per day', cover: 'cover', year: 'Year', quote: 'Your quotation',
      advisor: 'Your insurance advisor', cta: 'Call or WhatsApp today', ctaNoPhone: 'Talk to your advisor today', goalShort: { edu: 'Education', marriage: 'Marriage', retire: 'Retirement', home: 'Own home', family: 'Family protection' }
    },
    ta: {
      goal: function (d) {
        var b = d.ben ? d.ben + '-இன்' : 'குழந்தையின்';
        return { edu: b + ' கல்வி', marriage: b + ' திருமணம்', retire: 'நிம்மதியான ஓய்வுக்காலம்',
          home: 'சொந்த வீடு', family: 'குடும்பத்தின் பாதுகாப்பான எதிர்காலம்' }[d.goal];
      },
      intro: function (d) {
        var b = d.ben || 'குழந்தை';
        return { edu: d.cust + ' அவர்களுக்கு ' + b + ' தான் உலகம்.', marriage: d.cust + ' அவர்களுக்கு ' + b + ' தான் உலகம்.',
          retire: d.cust + ' குடும்பத்திற்காக தினமும் உழைக்கிறார்.', home: d.cust + ' குடும்பத்துடன் வாடகை வீட்டில் வசிக்கிறார்.',
          family: d.cust + ' முழு குடும்பத்தையும் கவனித்துக்கொள்கிறார்.' }[d.goal];
      },
      daily: function (d, pd) {
        var item = dailyCompare(pd);
        return ['ஒரு நாளைக்கு வெறும் ' + money(pd) + '.',
          (item ? item.ta : 'குடும்பத்தின் எதிர்காலத்திற்காக ஒரு சிறிய தினசரி தொகை.') + ' மாதம் ' + money(d.monthly) + '.'];
      },
      caps: function (d, pd, n) {
        var g = L.ta.goal(d);
        return [
          ['இவர் ' + d.cust + '.', L.ta.intro(d)],
          [d.cust + ' அவர்களின் கனவு: ' + g + '.', 'பெரிய கனவுக்கு ஒரு திட்டம் வேண்டும்' + (d.plan ? '. ' + d.cust + ' தேர்ந்தெடுத்தது ' + d.plan + '.' : '.')],
          L.ta.daily(d, pd),
          ['முதல் நாளிலிருந்தே பாதுகாப்பு.', d.cust + ' அவர்களுக்கு ஏதேனும் நேர்ந்தால், குடும்பத்திற்கு ' + money(d.sa) + ' கிடைக்கும்.'],
          ['ஆண்டுகள் செல்ல, திட்டம் வேலை செய்கிறது.', 'மாதம் ' + money(d.monthly) + ', ' + (d.year + d.years) + ' வரை.'],
          ['இலக்கு நிறைவேறியது: ' + g + '.', d.years + ' ஆண்டுகளில் செலுத்தும் பிரீமியம்: ' + money(d.monthly * 12 * d.years) + '. காப்பீடு: ' + money(d.sa) + '.'],
          [d.closing || 'இன்றே உங்கள் எதிர்காலத்தைத் திட்டமிடுங்கள்.', 'இது விளக்கத்திற்கு மட்டுமே. பலன்கள் பாலிசி ஆவணத்தின்படி.']
        ];
      },
      perDay: 'ஒரு நாளைக்கு', cover: 'காப்பீடு', year: 'ஆண்டு', quote: 'உங்கள் கொட்டேஷன்',
      advisor: 'உங்கள் காப்பீட்டு ஆலோசகர்', cta: 'இன்றே அழையுங்கள் / WhatsApp', ctaNoPhone: 'இன்றே ஆலோசகரிடம் பேசுங்கள்', goalShort: { edu: 'கல்வி', marriage: 'திருமணம்', retire: 'ஓய்வுக்காலம்', home: 'சொந்த வீடு', family: 'குடும்பப் பாதுகாப்பு' }
    }
  };

  function PolicyStory(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    this.durs = [];
    for (var k = 0; k < N; k++) this.durs.push(DUR);
    this.total = TOTAL;
    this.T = DUR * 0.6;
    this.playing = false;
    this.loop = false;
    this.onTick = null;
    this.onEnd = null;
    this.d = PolicyStory.normalize({});
    var self = this, last = 0;
    function frame(now) {
      if (self.playing) {
        self.T += Math.min(0.1, (now - last) / 1000);
        if (self.T >= self.total) {
          if (self.loop) { self.T = 0; }
          else { self.T = self.total - 0.001; self.playing = false; if (self.onEnd) self.onEnd(); }
        }
      }
      last = now;
      self.render();
      if (self.onTick) self.onTick(self.T / self.total);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  PolicyStory.TOTAL = TOTAL;
  PolicyStory.GOAL_YEARS = GOAL_YEARS;
  PolicyStory.inr = inr;
  /** The everyday item a daily premium is compared with, or null above the last item. */
  PolicyStory.dailyCompare = dailyCompare;
  PolicyStory.normalize = function (o) {
    var goal = GOAL_YEARS[o.goal] ? o.goal : 'edu';
    return {
      cust: (o.cust || '').trim() || 'Ravi Kumar',
      ben: (o.ben || '').trim(),
      goal: goal,
      sa: +o.sa || 0,
      monthly: +o.monthly || 0,
      years: Math.max(1, Math.round(+o.years || GOAL_YEARS[goal])),
      plan: (o.plan || '').trim(),
      closing: (o.closing || '').trim(),
      adv: (o.adv || '').trim(),
      phone: (o.phone || '').trim(),
      // Family: customer is a man or a woman; the husband/wife is shown unless turned off; 1-2 children
      custG: o.custG === 'f' ? 'f' : 'm',
      spouse: !(o.spouse === false || o.spouse === 'off' || o.spouse === 'false'),
      kidG: o.kidG === 'boy' ? 'boy' : 'girl',
      kids: +o.kids === 2 ? 2 : 1,
      advPhoto: o.advPhoto || null,
      lang: o.lang === 'ta' ? 'ta' : 'en',
      photo: o.photo || null,
      benPhoto: o.benPhoto || null,
      quote: o.quote || null,
      year: new Date().getFullYear()
    };
  };

  PolicyStory.prototype.play = function () { if (this.T >= this.total - 0.01) this.T = 0; this.playing = true; };
  PolicyStory.prototype.pause = function () { this.playing = false; };
  PolicyStory.prototype.restart = function () { this.T = 0; this.playing = true; };
  PolicyStory.prototype.seek = function (sec) { this.T = Math.min(Math.max(sec, 0), this.total - 0.001); };

  /** Seconds per scene (each at least 5). Pass nothing to reset to the default 5 s scenes. */
  PolicyStory.prototype.setDurations = function (secs) {
    this.durs = [];
    for (var k = 0; k < N; k++) this.durs.push(Math.max(DUR, (secs && +secs[k]) || DUR));
    this.total = this.durs.reduce(function (a, b) { return a + b; }, 0);
    if (this.T > this.total) this.T = this.total - 0.001;
  };
  PolicyStory.prototype.sceneStart = function (i) {
    var t = 0;
    for (var k = 0; k < i && k < N; k++) t += this.durs[k];
    return t;
  };
  PolicyStory.prototype.sceneIndex = function (sec) {
    var t = sec === undefined ? this.T : sec, acc = 0;
    for (var k = 0; k < N; k++) { acc += this.durs[k]; if (t < acc) return k; }
    return N - 1;
  };

  /** The words a narrator should say for each scene: caption heading + line, amounts in words. */
  PolicyStory.prototype.narration = function () {
    var d = this.d, S = L[d.lang], pd = d.monthly * 12 / 365, n = 1;
    money = function (x) { return spokenMoney(x, d.lang); };
    var caps;
    try { caps = S.caps(d, pd, n); } finally { money = inr; }
    var lines = caps.map(function (c) { return (c[0] + ' ' + c[1]).replace(/\s+/g, ' ').trim(); });
    if (d.adv) lines[N - 1] += d.lang === 'ta' ? ' \u0ba4\u0bca\u0b9f\u0bb0\u0bcd\u0baa\u0bc1\u0b95\u0bcd\u0b95\u0bc1: ' + d.adv + '.' : ' Talk to ' + d.adv + '.';
    return lines;
  };
  /* Seconds of cross-fade between scenes */
  var XF = 0.5;

  /** Ken Burns: a slow push-in through each scene, plus a small zoom as a new scene fades in. */
  function camera(ctx, t, ts) {
    var z = 1 + 0.04 * Math.min(Math.max(t, 0), 1) + (ts < XF ? 0.05 * (1 - ease(ts / XF)) : 0);
    ctx.translate(360, 520); ctx.scale(z, z); ctx.translate(-360, -520);
  }

  PolicyStory.prototype.set = function (o) { this.d = PolicyStory.normalize(o); this._ver = (this._ver || 0) + 1; };

  /* The last frame of a scene, kept to cross-fade into the next one. */
  PolicyStory.prototype._snapshot = function (k) {
    var key = k + '|' + (this._ver || 0) + '|' + this.durs[k];
    if (this._snap && this._snap.key === key) return this._snap.cv;
    var cv = (this._snap && this._snap.cv) || document.createElement('canvas');
    cv.width = W; cv.height = 860;
    var ctx = cv.getContext('2d'), d = this.d, S = L[d.lang], pd = d.monthly * 12 / 365;
    var g = new Gfx(ctx, d); g.now = this.sceneStart(k + 1) - 0.001;
    var t = this.durs[k] / DUR;
    ctx.save(); ctx.clearRect(0, 0, W, 860); camera(ctx, t, 99); SCENES[k](g, t, d, S, pd, 1); ctx.restore();
    this._snap = { key: key, cv: cv };
    return cv;
  };

  PolicyStory.prototype.render = function () {
    var ctx = this.ctx, d = this.d, S = L[d.lang];
    // Scene animations run on a 5-second scale; a longer scene (to fit the voice) holds its last pose
    // while living details (blinking, rain, steam, confetti) keep moving.
    var i = this.sceneIndex(), ts = this.T - this.sceneStart(i), t = ts / DUR;
    var pd = d.monthly * 12 / 365, n = 1;
    var g = new Gfx(ctx, d); g.now = this.T;
    ctx.save(); ctx.clearRect(0, 0, W, H);
    ctx.beginPath(); ctx.rect(0, 0, W, 860); ctx.clip();
    camera(ctx, t, ts);
    SCENES[i](g, t, d, S, pd, n);
    ctx.restore();
    if (i > 0 && ts < XF && typeof document !== 'undefined') {
      ctx.globalAlpha = 1 - ease(ts / XF); ctx.drawImage(this._snapshot(i - 1), 0, 0); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#E9EEF8'; ctx.fillRect(0, 860, W, H - 860);
    caption(g, i, t, S.caps(d, pd, n)[i], d.lang);
    g.pill(S.goalShort[d.goal], 32, 30);
    g.brand();
    if (i === 0 && t < 0.08) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - t / 0.08) + ')'; ctx.fillRect(0, 0, W, H); }
  };

  /* ---------- drawing primitives ---------- */
  function Gfx(ctx, d) { this.c = ctx; this.d = d; this.now = 0; }
  var G = Gfx.prototype;
  G.rr = function (x, y, w, h, r, f) { var c = this.c; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fillStyle = f; c.fill(); };
  G.circ = function (x, y, r, f) { var c = this.c; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, Math.PI * 2); c.fillStyle = f; c.fill(); };
  G.poly = function (pts, f) { var c = this.c; c.beginPath(); c.moveTo(pts[0], pts[1]); for (var k = 2; k < pts.length; k += 2) c.lineTo(pts[k], pts[k + 1]); c.closePath(); c.fillStyle = f; c.fill(); };
  G.font = function (w, s, fam) { this.c.font = w + ' ' + s + 'px ' + (fam === 'd' ? "'Baloo Thambi 2'" : "'Hind Madurai'") + ', sans-serif'; };
  G.lines = function (text, maxW) {
    var c = this.c, words = String(text).split(' '), line = [], out = [];
    for (var k = 0; k < words.length; k++) {
      var tst = line.concat(words[k]).join(' ');
      if (c.measureText(tst).width > maxW && line.length) { out.push(line); line = [words[k]]; } else line.push(words[k]);
    }
    out.push(line);
    return out;
  };
  G.wrap = function (text, x, y, maxW, lh, align) {
    var c = this.c, ls = this.lines(text, maxW); c.textAlign = align || 'left';
    for (var j = 0; j < ls.length; j++) c.fillText(ls[j].join(' '), x, y + j * lh);
    return ls.length;
  };
  /* Words appear one after another (prog 0..1), each rising slightly into place. */
  G.wrapReveal = function (text, x, y, maxW, lh, prog) {
    var c = this.c, ls = this.lines(text, maxW), total = 0, j, k;
    for (j = 0; j < ls.length; j++) total += ls[j].length;
    var idx = 0, space = c.measureText(' ').width, base = c.globalAlpha;
    c.textAlign = 'left';
    for (j = 0; j < ls.length; j++) {
      var xx = x;
      for (k = 0; k < ls[j].length; k++) {
        var a = Math.min(Math.max(prog * (total + 2) - idx, 0), 1);
        if (a > 0) { c.globalAlpha = base * a; c.fillText(ls[j][k], xx, y + j * lh + (1 - ease(a)) * 14); }
        xx += c.measureText(ls[j][k]).width + space; idx++;
      }
    }
    c.globalAlpha = base;
    return ls.length;
  };
  G.sky = function (a, b) { var c = this.c, gr = c.createLinearGradient(0, 0, 0, GY); gr.addColorStop(0, a); gr.addColorStop(1, b); c.fillStyle = gr; c.fillRect(-40, -40, W + 80, H + 80); };
  G.ground = function (c1, c2) { this.rr(-40, GY, W + 80, 160, 0, c1); var c = this.c; c.fillStyle = c2; for (var k = 0; k < 13; k++) { c.beginPath(); c.ellipse(k * 62, GY + 8, 22, 6, 0, 0, Math.PI * 2); c.fill(); } };
  G.sun = function (x, y, r, rot) {
    var c = this.c; c.save(); c.translate(x, y); c.rotate(rot); c.strokeStyle = '#FFD45C'; c.lineWidth = 7; c.lineCap = 'round';
    for (var k = 0; k < 10; k++) { c.rotate(Math.PI / 5); c.beginPath(); c.moveTo(r + 12, 0); c.lineTo(r + 30, 0); c.stroke(); }
    c.restore(); this.circ(x, y, r, '#FFC83D');
  };
  G.cloud = function (x, y, s, col) { var c = this.c; c.fillStyle = col; c.beginPath(); c.arc(x, y, 30 * s, 0, 7); c.arc(x + 34 * s, y - 16 * s, 38 * s, 0, 7); c.arc(x + 74 * s, y, 30 * s, 0, 7); c.rect(x, y - 6 * s, 74 * s, 36 * s); c.fill(); };
  /* A few birds flapping across the sky */
  G.birds = function (y0, col) {
    var c = this.c, now = this.now; c.strokeStyle = col || 'rgba(40,50,80,.55)'; c.lineWidth = 4; c.lineCap = 'round';
    for (var k = 0; k < 3; k++) {
      var x = ((k * 190 + now * 45) % 900) - 90, y = y0 + k * 34 + Math.sin(now * 1.3 + k) * 8, f = 8 + Math.sin(now * 9 + k * 2) * 7;
      c.beginPath(); c.moveTo(x - 16, y - f); c.quadraticCurveTo(x - 7, y - 3, x, y); c.quadraticCurveTo(x + 7, y - 3, x + 16, y - f); c.stroke();
    }
  };
  G.house = function (x, s, build, o) {
    var c = this.c; s = s || 1; build = build === undefined ? 1 : build; o = o || {};
    c.save(); c.translate(x, GY); c.scale(s, s);
    var h = 190 * Math.min(1, build / 0.7);
    this.rr(0, -h, 190, h, 6, o.wall || '#F6E3C3');
    c.strokeStyle = 'rgba(160,110,60,.25)'; c.lineWidth = 2;
    for (var y = -24; y > -h; y -= 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(190, y); c.stroke(); }
    if (build < 0.7 && build > 0) { // scaffolding while it is being built
      c.strokeStyle = '#8A6A3A'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(-14, 0); c.lineTo(-14, -h - 30); c.moveTo(204, 0); c.lineTo(204, -h - 30); c.moveTo(-14, -h - 10); c.lineTo(204, -h - 10); c.stroke();
    }
    if (build > 0.7) {
      var r = clamp(build, 0.7, 1);
      c.globalAlpha = r; c.fillStyle = '#C2462E'; c.beginPath(); c.moveTo(-20, -180); c.lineTo(95, -270); c.lineTo(210, -180); c.closePath(); c.fill();
      this.rr(72, -110, 48, 110, 6, '#7A4A2A'); this.rr(18, -150, 40, 40, 4, '#8FD3F4'); this.rr(134, -150, 40, 40, 4, '#8FD3F4');
      if (o.thoranam) { // mango-leaf thoranam over the door, swaying a little
        c.strokeStyle = '#7A4A2A'; c.lineWidth = 3; c.beginPath(); c.moveTo(56, -122); c.lineTo(136, -122); c.stroke();
        for (var k = 0; k < 7; k++) {
          var lx = 60 + k * 12, sw = Math.sin(this.now * 3 + k) * 0.12;
          c.save(); c.translate(lx, -122); c.rotate(sw); c.fillStyle = k % 2 ? '#3E9B4F' : '#2E7D3E';
          c.beginPath(); c.ellipse(0, 12, 5, 13, 0, 0, Math.PI * 2); c.fill(); c.restore();
        }
        this.circ(56, -122, 6, '#F28C28'); this.circ(136, -122, 6, '#F28C28');
      }
      c.globalAlpha = 1;
    }
    c.restore();
  };
  G.tree = function (x, s) { this.rr(x - 8 * s, GY - 90 * s, 16 * s, 90 * s, 4, '#7A4A2A'); this.circ(x, GY - 110 * s, 50 * s, C.leaf); this.circ(x - 28 * s, GY - 85 * s, 34 * s, C.leafD); this.circ(x + 30 * s, GY - 88 * s, 36 * s, C.leafD); };
  G.banana = function (x, s) { // banana tree, tied at temple and wedding entrances
    var c = this.c, now = this.now; c.save(); c.translate(x, GY); c.scale(s, s);
    this.rr(-9, -200, 18, 200, 8, '#7FA34A');
    for (var k = 0; k < 5; k++) {
      var a = -Math.PI / 2 + (k - 2) * 0.55 + Math.sin(now * 1.6 + k) * 0.05;
      c.save(); c.translate(0, -195); c.rotate(a); c.fillStyle = k % 2 ? '#3E9B4F' : '#2E8B57';
      c.beginPath(); c.ellipse(55, 0, 60, 16, 0, 0, Math.PI * 2); c.fill(); c.restore();
    }
    c.restore();
  };
  G.coconut = function (x, s) {
    var c = this.c, now = this.now; c.save(); c.translate(x, GY); c.scale(s, s);
    c.strokeStyle = '#8A6A3A'; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-20, -150, 10, -300); c.stroke();
    for (var k = 0; k < 6; k++) {
      var a = k * Math.PI / 3 + Math.sin(now * 1.4 + k) * 0.06;
      c.save(); c.translate(10, -300); c.rotate(a); c.fillStyle = k % 2 ? '#2E8B57' : '#3E9B4F';
      c.beginPath(); c.ellipse(60, 10, 64, 12, 0.25, 0, Math.PI * 2); c.fill(); c.restore();
    }
    this.circ(2, -292, 10, '#7A4A2A'); this.circ(18, -290, 10, '#7A4A2A');
    c.restore();
  };
  G.kolam = function (x, y, s) { // dotted kolam on the ground
    var c = this.c; c.save(); c.translate(x, y); c.scale(s, s * 0.35);
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 4;
    c.beginPath(); c.arc(0, 0, 60, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 34, 0, 7); c.stroke();
    for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4; this.circ(Math.cos(a) * 47, Math.sin(a) * 47, 5, '#FFFFFF'); }
    c.restore();
  };
  G.coin = function (x, y, r) { var c = this.c; this.circ(x, y, r, C.gold); this.circ(x, y, r * 0.78, '#F7C548'); c.fillStyle = C.goldD; this.font(800, r * 1.1, 'd'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('₹', x, y + r * 0.08); c.textBaseline = 'alphabetic'; };
  G.heart = function (x, y, s, col) { var c = this.c; c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col; c.beginPath(); c.moveTo(0, 12); c.bezierCurveTo(-30, -10, -14, -34, 0, -18); c.bezierCurveTo(14, -34, 30, -10, 0, 12); c.fill(); c.restore(); };
  G.sparkle = function (x, y, r, col) {
    var c = this.c; c.fillStyle = col || '#FFFFFF'; c.beginPath();
    c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill();
  };
  /* Falling pieces: confetti or flower petals */
  G.falling = function (t, cols, petals) {
    var c = this.c;
    for (var k = 0; k < 56; k++) {
      var x = (k * 137) % W, sp = 200 + (k * 53) % 220, y = (((k * 71) % 300) + t * sp * 1.4) % 1000 - 120, col = cols[k % cols.length];
      c.save(); c.translate(x + Math.sin(t * 6 + k) * 14, y); c.rotate(t * 5 + k); c.fillStyle = col;
      if (petals) { c.beginPath(); c.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2); c.fill(); } else c.fillRect(-7, -4, 14, 8);
      c.restore();
    }
  };
  /* tea glass (South Indian tumbler style) with steam */
  G.tea = function (x, y, s, t) {
    var c = this.c; c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(-40, -110); c.lineTo(40, -110); c.lineTo(30, 0); c.lineTo(-30, 0); c.closePath(); c.fill();
    c.fillStyle = '#B5713A'; c.beginPath(); c.moveTo(-36, -84); c.lineTo(36, -84); c.lineTo(30, -4); c.lineTo(-30, -4); c.closePath(); c.fill();
    c.fillStyle = '#E8C9A0'; c.fillRect(-36, -90, 72, 10);
    c.strokeStyle = 'rgba(80,90,120,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-40, -110); c.lineTo(-30, 0); c.lineTo(30, 0); c.lineTo(40, -110); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 5; c.lineCap = 'round';
    for (var k = -1; k <= 1; k++) {
      c.beginPath();
      for (var j = 0; j <= 10; j++) { var yy = -120 - j * 8, xx = k * 16 + Math.sin(j * 0.7 + t * 10 + k) * 7; if (j === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy); }
      c.stroke();
    }
    c.restore();
  };

  /* Everyday items for the daily-premium comparison. Origin = bottom centre. */
  G.item = function (key, t) {
    var c = this.c, self = this;
    function steam(x, y, h) {
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 6; c.lineCap = 'round';
      for (var k = -1; k <= 1; k++) {
        c.beginPath();
        for (var j = 0; j <= 10; j++) { var yy = y - j * h / 10, xx = x + k * 22 + Math.sin(j * 0.7 + t * 10 + k) * 9; if (j === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy); }
        c.stroke();
      }
    }
    if (key === 'tea') { this.tea(0, 0, 1.7, t); return; }
    if (key === 'coffee') {
      // South Indian filter coffee: steel dabara (bowl) with a tumbler in it
      c.fillStyle = '#AEB8C4'; c.beginPath(); c.moveTo(-120, -70); c.lineTo(120, -70); c.lineTo(90, 0); c.lineTo(-90, 0); c.closePath(); c.fill();
      c.fillStyle = '#D5DCE4'; c.beginPath(); c.ellipse(0, -70, 120, 18, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#C3CCD6'; c.beginPath(); c.moveTo(-58, -230); c.lineTo(58, -230); c.lineTo(46, -64); c.lineTo(-46, -64); c.closePath(); c.fill();
      c.fillStyle = '#E3E8EE'; c.fillRect(-58, -236, 116, 12);
      c.fillStyle = '#8B5A2B'; c.beginPath(); c.ellipse(0, -224, 54, 9, 0, 0, Math.PI * 2); c.fill();
      steam(0, -244, 90);
      return;
    }
    if (key === 'meal') {
      // Meal on a banana leaf
      c.save(); c.rotate(-0.08);
      c.fillStyle = '#2E8B57'; c.beginPath(); c.ellipse(0, -60, 210, 70, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#226B43'; c.lineWidth = 5; c.beginPath(); c.moveTo(-200, -60); c.lineTo(200, -60); c.stroke();
      c.restore();
      this.circ(-10, -78, 52, '#FFFFFF'); this.circ(-10, -84, 40, '#F7F7F2');
      this.circ(90, -86, 24, '#E08A2C'); this.circ(130, -58, 20, '#F2C94C'); this.circ(-110, -60, 22, '#7CB342');
      this.circ(-130, -100, 26, '#F6E3C3'); this.circ(60, -40, 16, '#C0392B');
      steam(-10, -140, 70);
      return;
    }
    if (key === 'petrol') {
      // Fuel pump
      this.rr(-80, -250, 140, 250, 18, '#E05A3A'); this.rr(-60, -226, 100, 64, 8, '#FFFFFF');
      c.fillStyle = '#23306B'; this.font(800, 40, 'd'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('2L', -10, -193); c.textBaseline = 'alphabetic';
      this.rr(-90, -14, 160, 14, 6, '#8A3020');
      c.strokeStyle = '#2B2B2B'; c.lineWidth = 10; c.lineCap = 'round';
      c.beginPath(); c.moveTo(60, -200); c.quadraticCurveTo(130, -200, 120, -110); c.stroke();
      this.rr(104, -120, 34, 54, 8, '#2B2B2B');
      return;
    }
    if (key === 'dinner') {
      // Family dinner: table with four plates
      c.fillStyle = '#B5733A'; c.beginPath(); c.ellipse(0, -70, 220, 70, 0, 0, Math.PI * 2); c.fill();
      this.rr(-16, -70, 32, 70, 6, '#8A5428');
      [[-120, -78], [-40, -100], [40, -100], [120, -78]].forEach(function (p, i) {
        self.circ(p[0], p[1], 32, '#FFFFFF'); self.circ(p[0], p[1], 20, ['#E08A2C', '#7CB342', '#F2C94C', '#C0392B'][i]);
      });
      steam(0, -120, 70);
      return;
    }
    if (key === 'movie') {
      // Cinema ticket
      c.save(); c.rotate(-0.12);
      this.rr(-180, -200, 360, 170, 20, '#E9A21A');
      this.circ(-180, -115, 24, '#FFF6E0'); this.circ(180, -115, 24, '#FFF6E0');
      c.setLineDash([10, 10]); c.strokeStyle = '#B97A06'; c.lineWidth = 5; c.beginPath(); c.moveTo(90, -190); c.lineTo(90, -40); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#7A4B00'; this.font(800, 70, 'd'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('\u2605', -40, -115); c.fillText('4', 135, -115);
      c.textBaseline = 'alphabetic'; c.restore();
      return;
    }
    // No everyday comparison (very large premium): the family's future
    c.save(); c.translate(0, -130); c.scale(1.6, 1.6); this.goalIcon('family', 0, 0, 1); c.restore();
  };

  /* ---------- people ----------
     style: 'man' | 'woman' | 'girl' | 'boy'. They blink, breathe and can walk, wave, clap and celebrate.
     o: { shirt, pants, skin, hair, img, saree, blouse, walk (0..1), step (phase), wave (0..1), clap, happy,
          cap, gown, scroll, garland, bride, groom, old, glasses, bob, seed } */
  G.face = function (r, o) {
    var c = this.c, now = this.now, st = o.style || 'man', fem = st === 'woman' || st === 'girl';
    var hair = o.hair || (o.old ? '#D7D7D7' : C.hair), skin = o.skin;
    if (o.img) {
      var img = o.img;
      c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip();
      var k = Math.max(2 * r / img.width, 2 * r / img.height);
      c.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k);
      c.restore(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); return;
    }
    // hair behind the head
    if (st === 'woman') {
      c.fillStyle = hair; c.beginPath(); c.ellipse(0, -r * 0.18, r * 1.1, r * 0.98, 0, 0, Math.PI * 2); c.fill();
      this.circ(r * 0.82, -r * 0.5, r * 0.36, hair);
      for (var j = 0; j < 7; j++) { var a = -2.2 + j * 0.42; this.circ(r * 0.82 + Math.cos(a) * r * 0.42, -r * 0.5 + Math.sin(a) * r * 0.42, r * 0.09, '#FFFFFF'); } // jasmine
    } else if (st === 'girl') {
      var sw = Math.sin(now * 3 + (o.seed || 0)) * r * 0.05;
      this.circ(-r * 1.02 + sw, r * 0.3, r * 0.34, hair); this.circ(r * 1.02 + sw, r * 0.3, r * 0.34, hair);
      this.circ(-r * 0.9, r * 0.05, r * 0.12, C.rose); this.circ(r * 0.9, r * 0.05, r * 0.12, C.rose);
    }
    this.circ(-r * 0.97, r * 0.06, r * 0.17, skin); this.circ(r * 0.97, r * 0.06, r * 0.17, skin); // ears
    this.circ(0, 0, r, skin);
    // hair on top (women have a centre parting)
    c.fillStyle = hair; c.beginPath();
    if (fem) c.arc(0, -r * 0.3, r * 0.98, Math.PI, Math.PI * 2); else c.arc(0, -4, r + 2, Math.PI * 1.05, Math.PI * 1.95);
    c.closePath(); c.fill();
    if (fem) { // side hair framing the forehead, and a centre parting
      c.beginPath(); c.ellipse(-r * 0.62, -r * 0.3, r * 0.42, r * 0.3, 0.5, 0, Math.PI * 2); c.ellipse(r * 0.62, -r * 0.3, r * 0.42, r * 0.3, -0.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = skin; c.lineWidth = r * 0.07; c.beginPath(); c.moveTo(0, -r * 1.25); c.lineTo(0, -r * 0.62); c.stroke();
    }
    // eyebrows
    c.strokeStyle = o.old ? '#A9A9A9' : '#2B1D16'; c.lineWidth = r * 0.06; c.lineCap = 'round';
    var lift = o.happy ? -r * 0.05 : 0;
    c.beginPath(); c.moveTo(-r * 0.5, -r * 0.2 + lift); c.lineTo(-r * 0.24, -r * 0.24 + lift); c.moveTo(r * 0.24, -r * 0.24 + lift); c.lineTo(r * 0.5, -r * 0.2 + lift); c.stroke();
    // eyes: a short blink every few seconds
    var blink = ((now + (o.seed || 0) * 1.37) % 3.6) < 0.13;
    if (blink) { c.strokeStyle = '#1A1210'; c.lineWidth = r * 0.07; c.beginPath(); c.moveTo(-r * 0.46, r * 0.02); c.lineTo(-r * 0.26, r * 0.02); c.moveTo(r * 0.26, r * 0.02); c.lineTo(r * 0.46, r * 0.02); c.stroke(); }
    else {
      this.circ(-r * 0.36, r * 0.02, r * 0.1, '#1A1210'); this.circ(r * 0.36, r * 0.02, r * 0.1, '#1A1210');
      this.circ(-r * 0.33, -r * 0.02, r * 0.035, '#FFFFFF'); this.circ(r * 0.39, -r * 0.02, r * 0.035, '#FFFFFF');
    }
    if (o.glasses) { c.strokeStyle = '#3A3A3A'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(-r * 0.36, r * 0.02, r * 0.21, 0, 7); c.moveTo(r * 0.57, r * 0.02); c.arc(r * 0.36, r * 0.02, r * 0.21, 0, 7); c.moveTo(-r * 0.15, 0); c.lineTo(r * 0.15, 0); c.stroke(); }
    this.circ(-r * 0.56, r * 0.3, r * 0.14, 'rgba(224,90,122,.18)'); this.circ(r * 0.56, r * 0.3, r * 0.14, 'rgba(224,90,122,.18)'); // cheeks
    if (st === 'man') { c.fillStyle = o.old ? '#BDBDBD' : '#2B1D16'; c.beginPath(); c.ellipse(0, r * 0.26, r * 0.3, r * 0.08, 0, 0, Math.PI * 2); c.fill(); } // moustache
    // mouth
    if (o.happy) { c.fillStyle = '#7A2E1F'; c.beginPath(); c.arc(0, r * 0.38, r * 0.24, 0, Math.PI); c.closePath(); c.fill(); this.circ(0, r * 0.52, r * 0.1, '#E07A7A'); }
    else { c.beginPath(); c.arc(0, r * 0.3, r * 0.3, 0.2 * Math.PI, 0.8 * Math.PI); c.lineWidth = r * 0.09; c.strokeStyle = '#5A2E1A'; c.stroke(); }
    if (st === 'woman') { this.circ(0, -r * 0.34, r * 0.07, o.bride ? C.gold : '#C0392B'); this.circ(-r * 0.97, r * 0.3, r * 0.08, C.gold); this.circ(r * 0.97, r * 0.3, r * 0.08, C.gold); }
  };

  G.person = function (x, s, o) {
    var c = this.c, self = this, now = this.now, st = o.style || 'man', seed = o.seed || 0;
    var walk = o.walk || 0, ph = o.step || 0;
    var swing = Math.sin(ph) * 0.42 * walk;
    var breathe = Math.sin(now * 2.3 + seed) * 2.2;
    var bob = (o.bob || 0) - Math.abs(Math.sin(ph)) * 8 * walk;
    c.save(); c.translate(x, GY); c.scale(s, s); c.translate(0, bob);
    c.lineCap = 'round';
    // legs, swinging from the hip when walking
    function leg(dx, ang) {
      c.save(); c.translate(dx, -112); c.rotate(ang);
      if (st === 'boy') { self.rr(-10, 0, 20, 112, 9, o.skin); self.rr(-12, 0, 24, 48, 8, o.pants); }
      else if (st === 'girl') self.rr(-9, 0, 18, 112, 9, o.pants || o.skin);
      else self.rr(-10, 0, 20, 112, 9, o.pants);
      self.rr(-15, 100, 30, 12, 6, st === 'woman' ? '#8A5428' : '#2A2A2A');
      c.restore();
    }
    leg(-16, swing); leg(16, -swing);
    c.save(); c.translate(0, breathe * 0.4);
    // body
    var shirt = o.shirt;
    if (st === 'woman') {
      var saree = o.saree || shirt, blouse = o.blouse || '#5B2C6F';
      this.poly([-40, -150, 40, -150, 56, -6, -56, -6], saree);
      this.rr(-56, -22, 112, 14, 4, C.gold);
      this.rr(-38, -232, 76, 96, 22, blouse);
      c.strokeStyle = saree; c.lineWidth = 30; c.beginPath(); c.moveTo(-30, -236); c.lineTo(34, -126); c.stroke(); // pallu
      c.strokeStyle = C.gold; c.lineWidth = 5; c.beginPath(); c.moveTo(-18, -246); c.lineTo(48, -134); c.stroke();
    } else if (st === 'girl') {
      this.poly([-32, -232, 32, -232, 56, -92, -56, -92], shirt);
      this.rr(-56, -102, 112, 10, 4, 'rgba(255,255,255,.55)');
    } else {
      this.rr(-42, -232, 84, 132, 24, shirt);
      if (st === 'man' && !o.gown) { this.poly([-14, -232, 14, -232, 0, -208], 'rgba(0,0,0,.18)'); this.circ(0, -190, 3.5, 'rgba(0,0,0,.25)'); this.circ(0, -162, 3.5, 'rgba(0,0,0,.25)'); }
      if (st === 'man' && o.groom) { this.rr(-44, -128, 88, 128, 10, '#FFFDF5'); this.rr(-44, -128, 88, 8, 2, C.gold); } // veshti
    }
    if (o.gown) { this.poly([-40, -236, 40, -236, 60, -16, -60, -16], '#14182E'); this.poly([-12, -236, 12, -236, 0, -200], C.gold); }
    // arms
    var sleeve = st === 'woman' ? (o.blouse || '#5B2C6F') : (o.gown ? '#14182E' : shirt);
    function arm(sx, ex, ey) {
      c.lineWidth = 18; c.strokeStyle = st === 'woman' ? o.skin : sleeve;
      c.beginPath(); c.moveTo(sx, -214); c.lineTo(ex, ey); c.stroke();
      if (st === 'woman') { c.strokeStyle = sleeve; c.beginPath(); c.moveTo(sx, -214); c.lineTo(lerp(sx, ex, 0.3), lerp(-214, ey, 0.3)); c.stroke(); }
      self.circ(ex, ey, 11, o.skin);
    }
    var lx = -60 - swing * 50, ly = -128, w = o.wave || 0;
    var rx = lerp(60 + swing * 50, 64, w), ry = lerp(-128, -300, w) + Math.sin(now * 12 + seed) * 10 * w * (o.still ? 0 : 1);
    if (o.clap) { var gap = 6 + Math.abs(Math.sin(now * 11 + seed)) * 18; lx = -gap; ly = -178; rx = gap; ry = -178; }
    if (o.scroll) { rx = 46; ry = -176; }
    arm(-36, lx, ly); arm(36, rx, ry);
    if (o.scroll) { c.save(); c.translate(rx + 4, ry - 6); c.rotate(-0.5); this.rr(-8, -34, 16, 68, 6, '#FFF7E0'); this.rr(-9, -4, 18, 8, 2, '#C0392B'); c.restore(); }
    if (o.cup) { c.save(); c.translate(rx + 6, ry - 10); this.tea(0, 0, 0.32, now); c.restore(); }
    if (o.garland) { for (var k = 0; k < 14; k++) { var a = Math.PI * (0.15 + 0.7 * k / 13); this.circ(Math.cos(a) * 44, -232 + Math.sin(a) * 70, 9, k % 2 ? '#F7B731' : '#F28C28'); } }
    this.rr(-9, -248, 18, 20, 6, o.skin);
    c.save(); c.translate(0, -284); c.rotate(Math.sin(now * 1.1 + seed) * 0.03 + (o.happy ? Math.sin(now * 6 + seed) * 0.04 : 0));
    this.face(st === 'girl' || st === 'boy' ? 48 : 44, o);
    if (o.cap) {
      c.fillStyle = '#14182E'; c.beginPath(); c.moveTo(-60, -42); c.lineTo(0, -66); c.lineTo(60, -42); c.lineTo(0, -20); c.closePath(); c.fill();
      this.rr(-30, -44, 60, 18, 4, '#14182E'); c.strokeStyle = C.gold; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -44); c.lineTo(48, -40); c.lineTo(50, -8 + Math.sin(now * 5) * 3); c.stroke(); this.circ(50, -6 + Math.sin(now * 5) * 3, 6, C.gold);
    }
    if (o.bride) { for (var b = 0; b < 9; b++) { var ba = Math.PI * (1.1 + 0.8 * b / 8); this.circ(Math.cos(ba) * 46, -4 + Math.sin(ba) * 46, 6, b % 2 ? '#FFFFFF' : '#F7B731'); } }
    c.restore();
    c.restore(); c.restore();
  };

  /* The customer and the husband/wife (the opposite of the customer), and the children. */
  G.adult = function (x, isCust, o) {
    var d = this.d, female = isCust ? d.custG === 'f' : d.custG !== 'f';
    var base = female
      ? { style: 'woman', saree: isCust ? C.teal : '#B03A6E', blouse: isCust ? '#0B5B63' : '#6B2B58', skin: C.skinC, seed: isCust ? 1 : 2 }
      : { style: 'man', shirt: isCust ? C.teal : '#3B6FD8', pants: '#2F3A66', skin: C.skin, seed: isCust ? 1 : 2 };
    if (isCust) base.img = d.photo;
    this.person(x, female ? 1.05 : 1.12, Object.assign(base, o || {}));
  };
  G.child = function (x, s, o, second) {
    var d = this.d, girl = second ? d.kidG !== 'girl' : d.kidG === 'girl';
    var base = girl
      ? { style: 'girl', shirt: second ? C.saffron : C.rose, pants: second ? '#7A4B00' : '#6B2B58', skin: C.skinC, seed: second ? 4 : 3 }
      : { style: 'boy', shirt: second ? C.saffron : '#3B8ED8', pants: '#3B4A7A', skin: C.skin, seed: second ? 4 : 3 };
    if (!second) base.img = d.benPhoto;
    this.person(x, s, Object.assign(base, o || {}));
  };
  G.pill = function (text, x, y) { var c = this.c; this.font(700, 26, 'd'); var w = c.measureText(text).width + 40; this.rr(x, y, w, 48, 24, 'rgba(20,24,60,.78)'); c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(text, x + 20, y + 33); };
  G.brand = function () { var c = this.c; this.font(700, 22, 'd'); c.textAlign = 'right'; c.fillStyle = '#8A90B4'; c.fillText('aptiwise.org', W - 52, 1222); };

  G.goalIcon = function (goal, x, y, s) {
    var c = this.c; c.save(); c.translate(x, y); c.scale(s, s);
    if (goal === 'edu') {
      this.rr(-60, -10, 56, 72, 6, '#3B6FD8'); this.rr(4, -10, 56, 72, 6, '#E05A7A'); this.rr(-4, -12, 8, 76, 3, '#F6E3C3');
      c.fillStyle = '#14182E'; c.beginPath(); c.moveTo(-60, -40); c.lineTo(0, -64); c.lineTo(60, -40); c.lineTo(0, -18); c.closePath(); c.fill();
    } else if (goal === 'marriage') {
      c.lineWidth = 12; c.strokeStyle = C.gold; c.beginPath(); c.arc(-24, 10, 38, 0, 7); c.stroke(); c.beginPath(); c.arc(24, 10, 38, 0, 7); c.stroke();
      c.fillStyle = '#BFE9FF'; c.beginPath(); c.moveTo(-24, -46); c.lineTo(-12, -32); c.lineTo(-24, -20); c.lineTo(-36, -32); c.closePath(); c.fill();
    } else if (goal === 'retire') {
      c.strokeStyle = '#7A4A2A'; c.lineWidth = 12; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-50, -50); c.lineTo(-30, 20); c.lineTo(40, 20); c.stroke();
      c.beginPath(); c.moveTo(-40, 20); c.lineTo(-50, 60); c.moveTo(30, 20); c.lineTo(40, 60); c.stroke();
      c.beginPath(); c.arc(0, 60, 70, Math.PI * 1.15, Math.PI * 1.85, true); c.stroke();
      this.tea(62, 10, 0.35, 0);
    } else if (goal === 'home') {
      c.fillStyle = '#C2462E'; c.beginPath(); c.moveTo(-70, -10); c.lineTo(0, -66); c.lineTo(70, -10); c.closePath(); c.fill();
      this.rr(-54, -12, 108, 76, 4, '#F6E3C3'); this.rr(-14, 18, 28, 46, 3, '#7A4A2A');
    } else {
      c.fillStyle = C.deep; c.beginPath(); c.moveTo(0, -66); c.lineTo(58, -44); c.lineTo(52, 20); c.quadraticCurveTo(30, 56, 0, 70); c.quadraticCurveTo(-30, 56, -52, 20); c.lineTo(-58, -44); c.closePath(); c.fill();
      this.heart(0, 4, 1.5, C.rose);
    }
    c.restore();
  };

  /* The family standing together, centred on `center`. p = 0..1 growth of the children.
     opts: { center, grow, gap (spacing factor), all: {...} for everyone, custO, spO, kidO, kid2O }
     Returns the x position of each member (cust, sp, kid, kid2). */
  function family(g, d, opts) {
    opts = opts || {};
    var p = opts.grow === undefined ? 0 : opts.grow, gap = opts.gap || 1, all = opts.all || {};
    var list = [{ k: 'cust', w: 150 }];
    if (d.spouse) list.push({ k: 'sp', w: 140 });
    if (d.goal !== 'retire') { list.push({ k: 'kid', w: 122 }); if (d.kids === 2) list.push({ k: 'kid2', w: 106 }); }
    var total = 0, k; for (k = 0; k < list.length; k++) total += list[k].w * gap;
    var x = (opts.center || 360) - total / 2, pos = {};
    for (k = 0; k < list.length; k++) { pos[list[k].k] = x + list[k].w * gap / 2; x += list[k].w * gap; }
    function o(extra) { return Object.assign({}, all, extra || {}); }
    if (pos.kid2 !== undefined) g.child(pos.kid2, lerp(0.5, 0.86, p), o(opts.kid2O), true);
    if (pos.kid !== undefined) g.child(pos.kid, lerp(0.62, 1.0, p), o(opts.kidO), false);
    if (pos.sp !== undefined) g.adult(pos.sp, false, o(opts.spO));
    g.adult(pos.cust, true, o(opts.custO));
    return pos;
  }
  function lerpColor(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = Math.round(lerp(pa >> 16, pb >> 16, t)), gg = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
    return 'rgb(' + r + ',' + gg + ',' + bl + ')';
  }
  function card(g, x, y, w, h) { g.rr(x, y, w, h, 26, 'rgba(255,255,255,.94)'); }
  /* Walking in: everyone walks while `t` is in [a, b], then stands. */
  function walking(t, a, b) { var k = clamp(t, a, b); return { k: ease(k), walk: k < 1 ? 1 : 0, step: t * DUR * 9 }; }

  /* Goal backdrops for the "goal reached" scene */
  function college(g, d) {
    var c = g.c, ta = d.lang === 'ta';
    g.rr(90, GY - 420, 540, 420, 6, '#F3E6CF');
    g.poly([66, GY - 420, 360, GY - 540, 654, GY - 420], '#C9B48E');
    g.rr(66, GY - 428, 588, 16, 3, '#E5D7BA');
    for (var k = 0; k < 5; k++) { g.rr(120 + k * 110, GY - 410, 34, 390, 4, '#FFFFFF'); g.rr(112 + k * 110, GY - 420, 50, 14, 3, '#E5D7BA'); }
    g.rr(70, GY - 24, 580, 24, 3, '#D8C7A6');
    g.rr(260, GY - 484, 200, 46, 10, C.deep);
    c.fillStyle = '#FFFFFF'; g.font(800, ta ? 26 : 28, 'd'); c.textAlign = 'center'; c.fillText(ta ? 'கல்லூரி' : 'COLLEGE', 360, GY - 452);
  }
  function mandapam(g) {
    var c = g.c, now = g.now;
    g.rr(100, GY - 34, 520, 34, 6, '#A93226'); g.rr(100, GY - 34, 520, 6, 2, C.gold);
    [130, 250, 470, 590].forEach(function (x) { g.rr(x - 12, GY - 400, 24, 370, 6, '#C0392B'); for (var k = 0; k < 6; k++) g.rr(x - 14, GY - 380 + k * 62, 28, 8, 3, C.gold); });
    g.poly([90, GY - 400, 360, GY - 470, 630, GY - 400], '#C0392B'); g.rr(90, GY - 408, 540, 16, 4, C.gold);
    for (var s = 0; s < 6; s++) { // marigold strings swaying
      var x0 = 110 + s * 92, sw = Math.sin(now * 2 + s) * 3;
      for (var m = 0; m < 9; m++) g.circ(x0 + 46 + Math.cos(Math.PI * m / 8) * -44 + sw, GY - 392 + Math.sin(Math.PI * m / 8) * 30, 7, m % 2 ? '#F7B731' : '#F28C28');
    }
    g.banana(48, 1.05); g.banana(672, 1.05);
    c.globalAlpha = 1;
  }
  function temple(g) {
    var x = 470, base = GY - 120;
    g.rr(x - 150, base, 300, 120, 4, '#E8C48A');
    var tiers = 6, w = 220, h = 54;
    for (var k = 0; k < tiers; k++) {
      var ww = w - k * 30, y = base - (k + 1) * h;
      g.poly([x - ww / 2, y + h, x + ww / 2, y + h, x + ww / 2 - 12, y, x - ww / 2 + 12, y], k % 2 ? '#D9A85B' : '#E8B96A');
      for (var j = 0; j < 4; j++) g.rr(x - ww / 2 + 24 + j * (ww - 48) / 3 - 6, y + 14, 12, 26, 4, 'rgba(120,70,20,.35)');
    }
    var top = base - tiers * h;
    g.rr(x - 50, top - 20, 100, 20, 8, '#C9A050');
    for (var m = -1; m <= 1; m++) { g.circ(x + m * 30, top - 32, 10, C.gold); g.poly([x + m * 30 - 4, top - 40, x + m * 30 + 4, top - 40, x + m * 30, top - 58], C.gold); }
    g.rr(x - 34, base + 40, 68, 80, 30, '#7A4A2A');
  }

  /* ---------- scenes ---------- */
  var SCENES = [
    // 0. Meet the family: they walk in, the customer waves, a heart pops up
    function (g, t, d) {
      var now = g.now;
      g.sky(C.sky1, C.sky2); g.sun(600, 170, 56, t * 0.6);
      g.cloud(60 + now * 14, 190, 1, '#fff'); g.cloud(330 + now * 9, 120, 0.8, '#fff'); g.birds(250);
      g.ground(C.leaf, C.leafD);
      if (d.goal === 'home') { g.rr(20, GY - 170, 170, 170, 4, '#B9B2A6'); g.rr(70, GY - 100, 44, 100, 4, '#6B5B4B'); g.font(700, 22, 'd'); g.c.fillStyle = '#4A4038'; g.c.textAlign = 'center'; g.c.fillText(d.lang === 'ta' ? 'வாடகைக்கு' : 'TO LET', 105, GY - 125); }
      else g.house(10, 0.85);
      g.tree(670, 0.8);
      var w = walking(t, 0, 0.42), c = g.c;
      c.save(); c.translate(lerp(440, 0, w.k), 0);
      var pos = family(g, d, { center: 410, all: { walk: w.walk, step: w.step }, custO: { wave: ease(clamp(t, 0.46, 0.58)) } });
      c.restore();
      var h = ease(clamp(t, 0.6, 0.78)); if (h > 0) g.heart(pos.cust + 40, lerp(520, 400, h), 1.4 * h, C.rose);
    },
    // 1. The dream: a thought bubble grows from the customer
    function (g, t, d) {
      var now = g.now;
      g.sky('#B7A6F0', '#F1EDFF'); g.ground(C.leaf, C.leafD); g.tree(40, 1);
      for (var s = 0; s < 6; s++) g.sparkle((s * 131) % 700 + 10, 60 + (s * 71) % 260, 8 + 5 * Math.sin(now * 3 + s), 'rgba(255,255,255,.85)');
      var pos = family(g, d, { center: d.spouse || d.kids === 2 ? 300 : 280, custO: { happy: t > 0.5 } });
      var b = ease(clamp(t, 0.1, 0.45)), c = g.c, hx = pos.cust + 30;
      g.circ(hx + 40, 400, 11 * b, '#fff'); g.circ(hx + 90, 350, 17 * b, '#fff');
      c.save(); c.globalAlpha = b; c.beginPath(); c.ellipse(510, 210, 180 * b, 125 * b, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore();
      if (b > 0.6) g.goalIcon(d.goal, 510, 214 + Math.sin(now * 2.5) * 5, ease(clamp(t, 0.35, 0.6)));
    },
    // 2. The daily premium, compared with an everyday expense that fits the amount
    function (g, t, d, S, pd) {
      var now = g.now;
      g.sky('#FFE3A8', '#FFF6E0'); g.ground('#D9A35B', '#C28A42');
      var c = g.c, k = ease(clamp(t, 0.05, 0.35)), item = dailyCompare(pd);
      card(g, 110, lerp(150, 110, k), 500, 210);
      c.globalAlpha = k; c.textAlign = 'center'; c.fillStyle = C.deep; g.font(800, 92, 'd'); c.fillText(inr(pd), 360, lerp(270, 230, k));
      c.fillStyle = C.muted; g.font(600, 32, 'b'); c.fillText(S.perDay, 360, lerp(320, 280, k)); c.globalAlpha = 1;
      for (var m = 0; m < 3; m++) { // coins dropping into place
        var cy = clamp(t, 0.12 + m * 0.07, 0.3 + m * 0.07); if (cy > 0) g.coin(150 + m * 42, lerp(-60, 340 - m * 6, ease(cy)), 22);
      }
      var a = ease(clamp(t, 0.3, 0.55));
      if (a > 0) {
        c.save(); c.translate(360, GY - 40 + (1 - a) * 40 + Math.sin(now * 2) * 3); c.scale(lerp(0.5, 1, a), lerp(0.5, 1, a));
        g.item(item ? item.key : 'future', now / DUR);
        c.restore();
      }
      var e = ease(clamp(t, 0.55, 0.75));
      if (e > 0) {
        var label = item ? (d.lang === 'ta' ? item.shortTa : item.shortEn) : (d.lang === 'ta' ? 'குடும்பத்தின் எதிர்காலத்திற்காக' : "for the family's future");
        c.globalAlpha = e; g.font(800, d.lang === 'ta' ? 30 : 36, 'd');
        var w = Math.min(620, c.measureText(label).width + 56);
        g.rr(360 - w / 2, 360, w, 64, 32, '#FFFFFF');
        c.fillStyle = C.goldD; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(label, 360, 393, 580);
        c.textBaseline = 'alphabetic'; c.globalAlpha = 1;
      }
    },
    // 3. Protection: rain and lightning, then the umbrella opens over the whole family
    function (g, t, d, S) {
      var c = g.c, now = g.now;
      g.sky('#5D6C95', '#AFBBD6'); g.ground('#3F7D5A', '#336A4B');
      var u = ease(clamp(t, 0.12, 0.42)), cx = 360, R = d.spouse || d.kids === 2 ? 330 : 290;
      c.strokeStyle = 'rgba(220,235,255,.8)'; c.lineWidth = 3;
      for (var k = 0; k < 50; k++) {
        var x = (k * 53 + now * 60) % W, y = ((k * 97) + now * 900) % GY;
        if (u > 0.9 && Math.abs(x - cx) < R * u && y > 330) continue; // the umbrella keeps the family dry
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - 8, y + 26); c.stroke();
      }
      g.cloud(30 + Math.sin(now * 0.5) * 10, 110, 1.3, '#3E4A6E'); g.cloud(380 - Math.sin(now * 0.4) * 12, 90, 1.5, '#46537A');
      family(g, d, { center: 360, gap: 0.92, all: { happy: u > 0.95 } });
      c.save(); c.translate(cx, 330); c.scale(u * R / 280, u);
      var cols = [C.gold, C.deep, C.gold, C.deep, C.gold, C.deep];
      for (var j = 0; j < 6; j++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 280, Math.PI + j * Math.PI / 6, Math.PI + (j + 1) * Math.PI / 6); c.closePath(); c.fillStyle = cols[j]; c.fill(); }
      c.restore();
      c.strokeStyle = '#14182E'; c.lineWidth = 8; c.beginPath(); c.moveTo(cx, 330 - 280 * u + 20); c.lineTo(cx, 470); c.stroke();
      var fl = clamp(t, 0.03, 0.08); if (fl > 0 && fl < 1) { c.fillStyle = 'rgba(255,255,255,' + (0.5 * Math.sin(fl * Math.PI)) + ')'; c.fillRect(-40, -40, W + 80, 900); }
      var e = ease(clamp(t, 0.4, 0.62));
      if (e > 0) { c.globalAlpha = e; g.rr(165, lerp(160, 130, e), 400, 110, 55, '#fff'); c.fillStyle = C.deep; g.font(800, 56, 'd'); c.textAlign = 'center'; c.fillText(inr(d.sa), cx, lerp(222, 192, e)); g.font(600, 24, 'b'); c.fillStyle = C.muted; c.fillText(S.cover, cx, lerp(252, 222, e)); c.globalAlpha = 1; }
    },
    // 4. Years pass: the sun crosses the sky, trees and children grow, the year counts up
    function (g, t, d, S) {
      var c = g.c, p = ease(clamp(t, 0.1, 0.85)), arc = clamp(t, 0, 1);
      g.sky(C.sky1, C.sky2); g.sun(lerp(90, 630, arc), 330 - Math.sin(arc * Math.PI) * 170, 42, t); g.ground(C.leaf, C.leafD);
      if (d.goal === 'home') { g.house(440, 1.1, p); family(g, d, { center: 210, gap: 0.72, grow: p * 0.4 }); }
      else {
        g.tree(60, lerp(0.3, 1, p)); g.tree(665, lerp(0.25, 0.9, p));
        family(g, d, { grow: p, center: 360, custO: d.goal === 'retire' ? { hair: lerpColor('#2B1D16', '#D7D7D7', p) } : {}, spO: d.goal === 'retire' ? { hair: lerpColor('#2B1D16', '#D7D7D7', p) } : {} });
      }
      card(g, 150, 90, 420, 190);
      c.fillStyle = C.muted; g.font(600, 28, 'b'); c.textAlign = 'center'; c.fillText(S.year, 360, 140);
      c.fillStyle = C.deep; g.font(800, 96, 'd'); c.fillText(String(Math.round(lerp(d.year, d.year + d.years, p))), 360, 240);
      g.rr(180, 256, 360, 8, 4, '#DADDEB'); g.rr(180, 256, 360 * p, 8, 4, C.gold);
    },
    // 5. Goal reached: a scene made for each goal
    function (g, t, d) {
      var c = g.c, now = g.now;
      var jump = -Math.abs(Math.sin(now * 7)) * 12 * ease(clamp(t, 0, 0.3)), wave = ease(clamp(t, 0.2, 0.4));
      var sp = d.spouse, two = d.kids === 2, girl = d.kidG === 'girl';
      if (d.goal === 'edu') {
        g.sky('#9ED8F5', '#EAF7FF'); g.ground(C.leaf, C.leafD); college(g, d);
        g.falling(now / DUR, [C.rose, C.gold, C.teal, C.deep, C.saffron]);
        g.child(360, 1.02, { cap: true, gown: true, scroll: true, happy: true, bob: jump });
        g.adult(sp ? 175 : 200, true, { clap: true, happy: true });
        if (sp) g.adult(545, false, { clap: true, happy: true });
        if (two) g.child(sp ? 650 : 530, 0.82, { wave: wave, happy: true }, true);
      } else if (d.goal === 'marriage') {
        g.sky('#FFD9A8', '#FFF3E0'); g.ground('#C9A27A', '#B58A5E'); mandapam(g);
        g.falling(now / DUR, ['#F7B731', '#F28C28', '#FFFFFF', '#E05A7A'], true);
        // the child and their partner on the stage, both garlanded
        var bride = girl ? { style: 'woman', saree: '#C0392B', blouse: '#7B1E1E', skin: C.skinC, bride: true, garland: true, happy: true, seed: 3, img: d.benPhoto }
                         : { style: 'woman', saree: '#C0392B', blouse: '#7B1E1E', skin: C.skinC, bride: true, garland: true, happy: true, seed: 5 };
        var groom = girl ? { style: 'man', shirt: '#FFF6E0', pants: '#FFFDF5', skin: C.skin, groom: true, garland: true, happy: true, seed: 5 }
                         : { style: 'man', shirt: '#FFF6E0', pants: '#FFFDF5', skin: C.skin, groom: true, garland: true, happy: true, seed: 3, img: d.benPhoto };
        // parents in front, a little smaller, so the couple on the stage stays clear
        g.person(305, 1.08, Object.assign(groom, { bob: -34 }));
        g.person(425, 1.02, Object.assign(bride, { bob: -34 }));
        c.save(); c.translate(0, 40);
        g.adult(sp ? 150 : 165, true, { clap: true, happy: true });
        if (sp) g.adult(575, false, { clap: true, happy: true });
        if (two) g.child(sp ? 670 : 590, 0.72, { wave: wave, happy: true }, true);
        c.restore();
      } else if (d.goal === 'retire') {
        g.sky('#F7A65C', '#FFE6C7'); g.ground(C.leaf, C.leafD); temple(g); g.coconut(70, 1); g.birds(170, 'rgba(90,50,30,.5)');
        var w = walking(t, 0, 0.55);
        var x0 = lerp(150, 250, w.k), old = { old: true, glasses: true, walk: w.walk, step: w.step, happy: t > 0.55 };
        if (sp) { g.adult(x0 + 120, false, Object.assign({}, old, { glasses: false })); }
        g.adult(x0, true, old);
      } else if (d.goal === 'home') {
        g.sky(C.sky1, C.sky2); g.ground(C.leaf, C.leafD); g.house(450, 1.1, 1, { thoranam: true, wall: '#FFF1D6' });
        g.banana(680, 0.7); g.kolam(555, GY + 40, 1.1);
        g.falling(now / DUR, ['#F7B731', '#F28C28', '#FFFFFF'], true);
        family(g, d, { center: 225, gap: d.spouse && two ? 0.8 : 0.9, grow: 0.5, all: { happy: true }, custO: { wave: wave }, kidO: { bob: jump } });
        var kk = ease(clamp(t, 0.3, 0.55)); if (kk > 0) { c.save(); c.translate(560, 300); c.rotate(Math.sin(now * 3) * 0.15); c.scale(kk, kk); g.circ(0, 0, 26, C.gold); g.circ(0, 0, 11, '#FFF3D6'); g.rr(20, -6, 70, 12, 4, C.gold); g.rr(70, 6, 10, 16, 2, C.gold); c.restore(); }
      } else {
        g.sky('#FFD27A', '#FFF3D6'); g.ground(C.leaf, C.leafD); g.house(500, 0.9, 1); g.tree(80, 0.9);
        var sh = ease(clamp(t, 0.15, 0.45));
        if (sh > 0) { // a warm glow around the family
          var gl = c.createRadialGradient(330, 560, 20, 330, 560, 340 * sh); gl.addColorStop(0, 'rgba(255,255,255,.75)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = gl; c.fillRect(-40, 0, W + 80, 860);
        }
        g.falling(now / DUR, [C.rose, C.gold, C.teal, C.deep, C.saffron]);
        family(g, d, { grow: 1, center: 330, all: { happy: true }, custO: { wave: wave }, kidO: { bob: jump }, kid2O: { bob: jump * 0.7 } });
        g.heart(330, 300, 2 * ease(clamp(t, 0.3, 0.5)) * (1 + Math.sin(now * 5) * 0.05), C.rose);
      }
      if (d.goal === 'edu' || d.goal === 'home') {
        var e = ease(clamp(t, 0.25, 0.55));
        if (e > 0) { c.save(); c.globalAlpha = e; c.translate(d.goal === 'edu' ? 600 : 130, 150); c.scale(lerp(0.4, 0.62, e), lerp(0.4, 0.62, e)); g.circ(0, 0, 100, '#fff'); g.goalIcon(d.goal, 0, 6, 0.95); c.restore(); }
      }
    },
    // 6. The advisor: photo, name, phone and a call to action (or the quotation)
    function (g, t, d, S) {
      var c = g.c, now = g.now, gr = c.createLinearGradient(0, 0, 0, 860); gr.addColorStop(0, '#23306B'); gr.addColorStop(1, '#3B4C9E'); c.fillStyle = gr; c.fillRect(-40, -40, W + 80, 940);
      for (var k = 0; k < 26; k++) g.circ((k * 173) % W, (k * 91) % 760, 2 + (k % 3), 'rgba(255,255,255,' + (0.3 + 0.3 * Math.sin(now * 3 + k)) + ')');
      var e = ease(clamp(t, 0.05, 0.35));
      c.textAlign = 'center';
      if (d.quote) {
        var q = d.quote, boxW = 440, boxH = 420, sc = Math.min(boxW / q.width, boxH / q.height), qw = q.width * sc, qh = q.height * sc;
        var qy = lerp(150, 110, e);
        c.globalAlpha = e; c.fillStyle = '#fff'; g.font(700, 28, 'd'); c.fillText(S.quote, 360, qy - 16);
        g.rr(360 - qw / 2 - 12, qy, qw + 24, qh + 24, 16, '#fff'); c.drawImage(q, 360 - qw / 2, qy + 12, qw, qh);
        advisorStrip(g, d, S, Math.min(qy + qh + 60, 640), now);
        c.globalAlpha = 1;
      } else {
        c.globalAlpha = e;
        advisorCard(g, d, S, lerp(150, 110, e), now);
        c.globalAlpha = 1;
      }
    }
  ];

  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  function avatar(g, d, x, y, r) {
    var c = g.c;
    g.circ(x, y, r + 8, '#FFFFFF');
    if (d.advPhoto) {
      var img = d.advPhoto, k = Math.max(2 * r / img.width, 2 * r / img.height);
      c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.drawImage(img, x - img.width * k / 2, y - img.height * k / 2, img.width * k, img.height * k); c.restore();
    } else if (d.adv) {
      g.circ(x, y, r, '#0F766E'); c.fillStyle = '#FFFFFF'; g.font(800, r * 0.8, 'd'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(initials(d.adv), x, y + r * 0.06); c.textBaseline = 'alphabetic';
    } else g.coin(x, y, r);
  }
  var PHONE = 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z';
  function phoneIcon(g, x, y, s, col) {
    var c = g.c; if (typeof Path2D === 'undefined') return;
    c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = col; c.lineWidth = 2.4; c.lineJoin = 'round'; c.stroke(new Path2D(PHONE)); c.restore();
  }
  function ctaButton(g, d, S, y, now) {
    var c = g.c, pulse = 1 + 0.035 * Math.sin(now * 5);
    c.save(); c.translate(360, y + 40); c.scale(pulse, pulse);
    g.rr(-230, -40, 460, 80, 40, C.gold);
    c.fillStyle = '#2A1A00'; g.font(800, d.lang === 'ta' ? 30 : 34, 'd'); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(d.phone ? S.cta : S.ctaNoPhone, 0, 2, 420); c.textBaseline = 'alphabetic';
    c.restore();
  }
  function advisorCard(g, d, S, y0, now) {
    var c = g.c;
    g.rr(70, y0, 580, 640, 34, '#FFFFFF');
    avatar(g, d, 360, y0 + 120, 86);
    c.textAlign = 'center';
    c.fillStyle = C.muted; g.font(600, 28, 'b'); c.fillText(S.advisor, 360, y0 + 262);
    c.fillStyle = C.deep; g.font(800, 50, 'd'); c.fillText(d.adv || 'AptiWise', 360, y0 + 322, 540);
    if (d.phone) {
      g.rr(130, y0 + 352, 460, 82, 41, '#E7F6EE');
      g.font(800, 42, 'd'); var tw = c.measureText(d.phone).width;
      phoneIcon(g, 360 - tw / 2 - 52, y0 + 374, 1.6, '#14532D');
      c.fillStyle = '#14532D'; c.textAlign = 'center'; c.fillText(d.phone, 360 + 22, y0 + 408);
    }
    ctaButton(g, d, S, y0 + (d.phone ? 462 : 372), now);
    if (d.plan) { c.fillStyle = C.muted; g.font(600, 24, 'b'); c.textAlign = 'center'; c.fillText(d.plan, 360, y0 + (d.phone ? 600 : 510)); }
  }
  function advisorStrip(g, d, S, y, now) {
    var c = g.c;
    g.rr(80, y, 560, 120, 24, '#FFFFFF');
    avatar(g, d, 150, y + 60, 42);
    c.textAlign = 'left'; c.fillStyle = C.deep; g.font(800, 34, 'd'); c.fillText(d.adv || S.advisor, 214, y + 52, 400);
    c.fillStyle = '#14532D'; g.font(800, 32, 'd'); c.fillText(d.phone || '', 214, y + 94, 400);
    ctaButton(g, d, S, y + 140, now);
  }

  function caption(g, i, t, cap, lang) {
    var c = g.c, ta = lang === 'ta';
    g.rr(32, 880, 656, 370, 32, '#FFFFFF'); g.rr(32, 880, 656, 10, 0, C.gold);
    // progress dots for the 7 scenes
    for (var k = 0; k < N; k++) g.circ(70 + k * 26, 922, k === i ? 8 : 6, k <= i ? C.gold : '#DADDEB');
    c.fillStyle = C.deep; g.font(800, ta ? 40 : 48, 'd');
    var lh = ta ? 54 : 56, n = g.wrapReveal(cap[0], 64, 1000, 592, lh, clamp(t, 0.02, 0.3));
    c.globalAlpha = ease(clamp(t, 0.22, 0.38)); c.fillStyle = C.text; g.font(500, ta ? 26 : 30, 'b');
    g.wrap(cap[1], 64, 1000 + n * lh + 14, 592, ta ? 38 : 42);
    c.globalAlpha = 1;
  }

  global.PolicyStory = PolicyStory;
})(window);
