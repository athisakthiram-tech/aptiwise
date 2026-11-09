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
      advisor: 'Your insurance advisor', goalShort: { edu: 'Education', marriage: 'Marriage', retire: 'Retirement', home: 'Own home', family: 'Family protection' }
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
      advisor: 'உங்கள் காப்பீட்டு ஆலோசகர்', goalShort: { edu: 'கல்வி', marriage: 'திருமணம்', retire: 'ஓய்வுக்காலம்', home: 'சொந்த வீடு', family: 'குடும்பப் பாதுகாப்பு' }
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
      lang: o.lang === 'ta' ? 'ta' : 'en',
      photo: o.photo || null,
      benPhoto: o.benPhoto || null,
      quote: o.quote || null,
      year: new Date().getFullYear()
    };
  };

  PolicyStory.prototype.set = function (o) { this.d = PolicyStory.normalize(o); };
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

  PolicyStory.prototype.render = function () {
    var ctx = this.ctx, d = this.d, S = L[d.lang];
    // Scene animations run on a 5-second scale; a longer scene (to fit the voice) holds its last frame
    // while looping effects (rain, steam, confetti) keep moving.
    var i = this.sceneIndex(), t = (this.T - this.sceneStart(i)) / DUR;
    var pd = d.monthly * 12 / 365, n = 1;
    var g = new Gfx(ctx, d);
    ctx.save(); ctx.clearRect(0, 0, W, H);
    SCENES[i](g, t, d, S, pd, n);
    ctx.restore();
    ctx.fillStyle = '#E9EEF8'; ctx.fillRect(0, 860, W, H - 860);
    caption(g, i, t, S.caps(d, pd, n)[i], d.lang);
    g.pill(S.goalShort[d.goal], 32, 30);
    g.brand();
    if (t < 0.06) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - t / 0.06) + ')'; ctx.fillRect(0, 0, W, H); }
  };

  /* ---------- drawing primitives ---------- */
  function Gfx(ctx, d) { this.c = ctx; this.d = d; }
  var G = Gfx.prototype;
  G.rr = function (x, y, w, h, r, f) { var c = this.c; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fillStyle = f; c.fill(); };
  G.circ = function (x, y, r, f) { var c = this.c; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = f; c.fill(); };
  G.font = function (w, s, fam) { this.c.font = w + ' ' + s + 'px ' + (fam === 'd' ? "'Baloo Thambi 2'" : "'Hind Madurai'") + ', sans-serif'; };
  G.wrap = function (text, x, y, maxW, lh, align) {
    var c = this.c; c.textAlign = align || 'left';
    var words = String(text).split(' '), line = '', lines = [];
    for (var k = 0; k < words.length; k++) {
      var tst = line ? line + ' ' + words[k] : words[k];
      if (c.measureText(tst).width > maxW && line) { lines.push(line); line = words[k]; } else line = tst;
    }
    lines.push(line);
    for (var j = 0; j < lines.length; j++) c.fillText(lines[j], x, y + j * lh);
    return lines.length;
  };
  G.sky = function (a, b) { var c = this.c, gr = c.createLinearGradient(0, 0, 0, GY); gr.addColorStop(0, a); gr.addColorStop(1, b); c.fillStyle = gr; c.fillRect(0, 0, W, H); };
  G.ground = function (c1, c2) { this.rr(-20, GY, W + 40, 140, 0, c1); var c = this.c; c.fillStyle = c2; for (var k = 0; k < 12; k++) { c.beginPath(); c.ellipse(30 + k * 62, GY + 8, 22, 6, 0, 0, Math.PI * 2); c.fill(); } };
  G.sun = function (x, y, r, rot) {
    var c = this.c; c.save(); c.translate(x, y); c.rotate(rot); c.strokeStyle = '#FFD45C'; c.lineWidth = 7; c.lineCap = 'round';
    for (var k = 0; k < 10; k++) { c.rotate(Math.PI / 5); c.beginPath(); c.moveTo(r + 12, 0); c.lineTo(r + 30, 0); c.stroke(); }
    c.restore(); this.circ(x, y, r, '#FFC83D');
  };
  G.cloud = function (x, y, s, col) { var c = this.c; c.fillStyle = col; c.beginPath(); c.arc(x, y, 30 * s, 0, 7); c.arc(x + 34 * s, y - 16 * s, 38 * s, 0, 7); c.arc(x + 74 * s, y, 30 * s, 0, 7); c.rect(x, y - 6 * s, 74 * s, 36 * s); c.fill(); };
  G.house = function (x, s, build) {
    var c = this.c; s = s || 1; build = build === undefined ? 1 : build;
    c.save(); c.translate(x, GY); c.scale(s, s);
    var h = 190 * Math.min(1, build / 0.7);
    this.rr(0, -h, 190, h, 6, '#F6E3C3');
    c.strokeStyle = 'rgba(160,110,60,.25)'; c.lineWidth = 2;
    for (var y = -24; y > -h; y -= 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(190, y); c.stroke(); }
    if (build > 0.7) {
      var r = clamp(build, 0.7, 1);
      c.globalAlpha = r; c.fillStyle = '#C2462E'; c.beginPath(); c.moveTo(-20, -180); c.lineTo(95, -270); c.lineTo(210, -180); c.closePath(); c.fill();
      this.rr(72, -110, 48, 110, 6, '#7A4A2A'); this.rr(18, -150, 40, 40, 4, '#8FD3F4'); this.rr(134, -150, 40, 40, 4, '#8FD3F4'); c.globalAlpha = 1;
    }
    c.restore();
  };
  G.tree = function (x, s) { this.rr(x - 8 * s, GY - 90 * s, 16 * s, 90 * s, 4, '#7A4A2A'); this.circ(x, GY - 110 * s, 50 * s, C.leaf); this.circ(x - 28 * s, GY - 85 * s, 34 * s, C.leafD); this.circ(x + 30 * s, GY - 88 * s, 36 * s, C.leafD); };
  G.coin = function (x, y, r) { var c = this.c; this.circ(x, y, r, C.gold); this.circ(x, y, r * 0.78, '#F7C548'); c.fillStyle = C.goldD; this.font(800, r * 1.1, 'd'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('₹', x, y + r * 0.08); c.textBaseline = 'alphabetic'; };
  G.heart = function (x, y, s, col) { var c = this.c; c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col; c.beginPath(); c.moveTo(0, 12); c.bezierCurveTo(-30, -10, -14, -34, 0, -18); c.bezierCurveTo(14, -34, 30, -10, 0, 12); c.fill(); c.restore(); };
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

  G.face = function (r, img, skin, hair) {
    var c = this.c;
    if (img) {
      c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip();
      var k = Math.max(2 * r / img.width, 2 * r / img.height);
      c.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k);
      c.restore(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); return;
    }
    this.circ(0, 0, r, skin);
    c.fillStyle = hair || C.hair; c.beginPath(); c.arc(0, -4, r + 2, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    this.circ(-r * 0.36, r * 0.02, r * 0.09, '#1A1210'); this.circ(r * 0.36, r * 0.02, r * 0.09, '#1A1210');
    c.beginPath(); c.arc(0, r * 0.25, r * 0.35, 0.15 * Math.PI, 0.85 * Math.PI); c.lineWidth = r * 0.09; c.strokeStyle = '#5A2E1A'; c.lineCap = 'round'; c.stroke();
  };

  G.person = function (x, s, o) {
    var c = this.c; c.save(); c.translate(x, GY); c.scale(s, s); c.translate(0, o.bob || 0);
    this.rr(-26, -112, 20, 112, 9, o.pants); this.rr(6, -112, 20, 112, 9, o.pants);
    this.rr(-32, -10, 30, 12, 6, '#2A2A2A'); this.rr(4, -10, 30, 12, 6, '#2A2A2A');
    if (o.dress) { c.fillStyle = o.shirt; c.beginPath(); c.moveTo(-34, -232); c.lineTo(34, -232); c.lineTo(58, -92); c.lineTo(-58, -92); c.closePath(); c.fill(); }
    else this.rr(-42, -232, 84, 132, 24, o.shirt);
    c.lineCap = 'round'; c.lineWidth = 18; c.strokeStyle = o.shirt;
    c.beginPath(); c.moveTo(-36, -214); c.lineTo(-60, -128); c.stroke(); this.circ(-60, -124, 11, o.skin);
    var w = o.wave || 0, rx = lerp(60, 64, w), ry = lerp(-128, -300, w) + Math.sin((o.t || 0) * 14) * 10 * w;
    c.strokeStyle = o.shirt; c.beginPath(); c.moveTo(36, -214); c.lineTo(rx, ry); c.stroke(); this.circ(rx, ry - 4 * w, 11, o.skin);
    if (o.cup) { c.save(); c.translate(rx + 6, ry - 10); this.tea(0, 0, 0.32, o.t || 0); c.restore(); }
    if (o.garland) { c.lineWidth = 12; for (var k = 0; k < 14; k++) { var a = Math.PI * (0.15 + 0.7 * k / 13); this.circ(Math.cos(a) * 44, -232 + Math.sin(a) * 70, 9, k % 2 ? '#F7B731' : '#F28C28'); } }
    this.rr(-9, -248, 18, 20, 6, o.skin);
    c.save(); c.translate(0, -284); this.face(44, o.img, o.skin, o.hair);
    if (o.cap) {
      c.fillStyle = '#14182E'; c.beginPath(); c.moveTo(-60, -42); c.lineTo(0, -66); c.lineTo(60, -42); c.lineTo(0, -20); c.closePath(); c.fill();
      this.rr(-30, -44, 60, 18, 4, '#14182E'); c.strokeStyle = C.gold; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -44); c.lineTo(48, -40); c.lineTo(50, -8); c.stroke(); this.circ(50, -6, 6, C.gold);
    }
    c.restore(); c.restore();
  };
  G.cust = function (x, o) { var d = this.d; this.person(x, 1.12, Object.assign({ shirt: C.teal, pants: '#2F3A66', skin: C.skin, img: d.photo }, o || {})); };
  G.spouse = function (x, o) { this.person(x, 1.02, Object.assign({ shirt: '#8E44AD', pants: '#5B2C6F', dress: true, skin: C.skinC }, o || {})); };
  G.kid = function (x, s, o) { var d = this.d; this.person(x, s, Object.assign({ shirt: C.rose, pants: '#6B2B58', dress: true, skin: C.skinC, img: d.benPhoto }, o || {})); };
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

  /* family group per goal, used across scenes. p = 0..1 growth */
  function family(g, d, opts) {
    opts = opts || {};
    var p = opts.grow === undefined ? 0 : opts.grow;
    if (d.goal === 'edu' || d.goal === 'marriage') {
      g.cust(opts.cx || 290, opts.custO);
      g.kid(opts.kx || 440, lerp(0.64, 1.02, p), opts.kidO || {});
    } else if (d.goal === 'retire') {
      g.cust(opts.cx || 330, Object.assign({ hair: lerpColor('#2B1D16', '#D7D7D7', p) }, opts.custO || {}));
    } else {
      g.cust(opts.cx || 250, opts.custO);
      g.spouse((opts.cx || 250) + 140, opts.spO || {});
      g.kid((opts.cx || 250) + 260, lerp(0.58, 0.8, p), Object.assign({ shirt: C.saffron, pants: '#3B4A7A', dress: false }, opts.kidO || {}));
    }
  }
  function lerpColor(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = Math.round(lerp(pa >> 16, pb >> 16, t)), gg = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
    return 'rgb(' + r + ',' + gg + ',' + bl + ')';
  }
  function card(g, x, y, w, h) { g.rr(x, y, w, h, 26, 'rgba(255,255,255,.94)'); }

  /* ---------- scenes ---------- */
  var SCENES = [
    // 0. Meet the customer
    function (g, t, d) {
      g.sky(C.sky1, C.sky2); g.sun(590, 170, 58, t * 0.6); g.cloud(80, 180, 1, '#fff'); g.cloud(330, 120, 0.8, '#fff');
      g.ground(C.leaf, C.leafD);
      if (d.goal === 'home') { g.rr(30, GY - 170, 170, 170, 4, '#B9B2A6'); g.rr(80, GY - 100, 44, 100, 4, '#6B5B4B'); g.font(700, 22, 'd'); g.c.fillStyle = '#4A4038'; g.c.textAlign = 'center'; g.c.fillText(d.lang === 'ta' ? 'வாடகைக்கு' : 'TO LET', 115, GY - 125); }
      else g.house(40);
      g.tree(660, 0.8);
      var walk = ease(clamp(t, 0, 0.45));
      if (d.goal === 'retire') g.cust(360, { wave: ease(clamp(t, 0.15, 0.4)), t: t });
      else family(g, d, { cx: d.goal === 'edu' || d.goal === 'marriage' ? 300 : 260, kx: lerp(820, 470, walk), custO: { wave: ease(clamp(t, 0.15, 0.4)), t: t } });
      var h = ease(clamp(t, 0.5, 0.75)); if (h > 0) g.heart(d.goal === 'retire' ? 470 : 400, lerp(560, 470, h), 1.4 * h, C.rose);
    },
    // 1. The dream
    function (g, t, d) {
      g.sky('#B7A6F0', '#F1EDFF'); g.ground(C.leaf, C.leafD); g.tree(70, 1);
      family(g, d, { cx: 220, kx: 370 });
      var b = ease(clamp(t, 0.1, 0.45)), c = g.c;
      g.circ(400, 380, 10 * b, '#fff'); g.circ(440, 330, 16 * b, '#fff');
      c.save(); c.globalAlpha = b; c.beginPath(); c.ellipse(500, 210, 180 * b, 120 * b, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore();
      if (b > 0.6) g.goalIcon(d.goal, 500, 210 + Math.sin(t * 8) * 4, ease(clamp(t, 0.35, 0.6)));
    },
    // 2. The daily premium, compared with an everyday expense that fits the amount
    function (g, t, d, S, pd) {
      g.sky('#FFE3A8', '#FFF6E0'); g.ground('#D9A35B', '#C28A42');
      var c = g.c, k = ease(clamp(t, 0.05, 0.35)), item = dailyCompare(pd);
      card(g, 110, lerp(150, 110, k), 500, 210);
      c.globalAlpha = k; c.textAlign = 'center'; c.fillStyle = C.deep; g.font(800, 92, 'd'); c.fillText(inr(pd), 360, lerp(270, 230, k));
      c.fillStyle = C.muted; g.font(600, 32, 'b'); c.fillText(S.perDay, 360, lerp(320, 280, k)); c.globalAlpha = 1;
      var a = ease(clamp(t, 0.3, 0.55));
      if (a > 0) {
        c.save(); c.translate(360, GY - 40 + (1 - a) * 40); c.scale(lerp(0.5, 1, a), lerp(0.5, 1, a));
        g.item(item ? item.key : 'future', t);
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
    // 3. Protection
    function (g, t, d, S) {
      var c = g.c;
      g.sky('#5D6C95', '#AFBBD6'); g.ground('#3F7D5A', '#336A4B');
      c.strokeStyle = 'rgba(220,235,255,.8)'; c.lineWidth = 3;
      for (var k = 0; k < 46; k++) { var x = (k * 53 + t * 60) % W, y = ((k * 97) + t * 900) % GY; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 8, y + 26); c.stroke(); }
      g.cloud(40, 110, 1.3, '#3E4A6E'); g.cloud(380, 90, 1.5, '#46537A');
      family(g, d, { cx: d.goal === 'family' ? 210 : 290, kx: 440 });
      var u = ease(clamp(t, 0.08, 0.4)), cx = 365;
      c.save(); c.translate(cx, 330); c.scale(u, u);
      var cols = [C.gold, C.deep, C.gold, C.deep, C.gold, C.deep];
      for (var j = 0; j < 6; j++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 280, Math.PI + j * Math.PI / 6, Math.PI + (j + 1) * Math.PI / 6); c.closePath(); c.fillStyle = cols[j]; c.fill(); }
      c.restore();
      c.strokeStyle = '#14182E'; c.lineWidth = 8; c.beginPath(); c.moveTo(cx, 330 - 280 * u + 20); c.lineTo(cx, 470); c.stroke();
      var e = ease(clamp(t, 0.35, 0.6));
      if (e > 0) { c.globalAlpha = e; g.rr(165, lerp(160, 130, e), 400, 110, 55, '#fff'); c.fillStyle = C.deep; g.font(800, 56, 'd'); c.textAlign = 'center'; c.fillText(inr(d.sa), cx, lerp(222, 192, e)); g.font(600, 24, 'b'); c.fillStyle = C.muted; c.fillText(S.cover, cx, lerp(252, 222, e)); c.globalAlpha = 1; }
    },
    // 4. Years pass
    function (g, t, d, S) {
      var c = g.c, p = ease(clamp(t, 0.1, 0.85));
      g.sky(C.sky1, C.sky2); g.sun(110, 140, 46, t); g.ground(C.leaf, C.leafD);
      if (d.goal === 'home') { g.house(420, 1.1, p); g.cust(170, {}); g.spouse(300, {}); }
      else { g.tree(80, lerp(0.3, 1, p)); g.tree(650, lerp(0.25, 0.9, p)); family(g, d, { grow: p, cx: d.goal === 'family' ? 200 : 290, kx: 450 }); }
      card(g, 150, 90, 420, 190);
      c.fillStyle = C.muted; g.font(600, 28, 'b'); c.textAlign = 'center'; c.fillText(S.year, 360, 140);
      c.fillStyle = C.deep; g.font(800, 96, 'd'); c.fillText(String(Math.round(lerp(d.year, d.year + d.years, p))), 360, 240);
      g.rr(180, 256, 360, 8, 4, '#DADDEB'); g.rr(180, 256, 360 * p, 8, 4, C.gold);
    },
    // 5. Goal reached
    function (g, t, d) {
      var c = g.c;
      g.sky('#FFD27A', '#FFF3D6'); g.ground(C.leaf, C.leafD);
      for (var k = 0; k < 60; k++) {
        var x = (k * 137) % W, sp = 200 + (k * 53) % 220, y = (((k * 71) % 300) + t * sp * 1.4) % 1000 - 120, col = [C.rose, C.gold, C.teal, C.deep, C.saffron][k % 5];
        c.save(); c.translate(x + Math.sin(t * 6 + k) * 14, y); c.rotate(t * 5 + k); c.fillStyle = col; c.fillRect(-7, -4, 14, 8); c.restore();
      }
      var jump = -Math.abs(Math.sin(t * 10)) * 10 * ease(clamp(t, 0, 0.3)), wave = ease(clamp(t, 0.2, 0.4));
      if (d.goal === 'edu') { g.cust(260, { wave: wave, t: t }); g.kid(450, 1.02, { cap: true, bob: jump }); }
      else if (d.goal === 'marriage') {
        c.strokeStyle = '#F28C28'; c.lineWidth = 14; c.beginPath(); c.arc(420, GY - 120, 210, Math.PI, 0); c.stroke();
        for (var m = 0; m < 16; m++) { var a = Math.PI + Math.PI * m / 15; g.circ(420 + Math.cos(a) * 210, GY - 120 + Math.sin(a) * 210, 12, m % 2 ? '#F7B731' : '#E05A7A'); }
        g.cust(170, { wave: wave, t: t }); g.kid(420, 1.02, { garland: true, bob: jump });
      }
      else if (d.goal === 'retire') { g.cust(340, { hair: '#D7D7D7', cup: true, wave: 0.6, t: t }); g.tree(600, 1); }
      else if (d.goal === 'home') {
        g.house(400, 1.15, 1); g.cust(170, { wave: wave, t: t }); g.spouse(300, { bob: jump });
        var kk = ease(clamp(t, 0.3, 0.55)); if (kk > 0) { c.save(); c.translate(520, 330); c.scale(kk, kk); g.circ(0, 0, 26, C.gold); g.circ(0, 0, 11, '#FFF3D6'); g.rr(20, -6, 70, 12, 4, C.gold); g.rr(70, 6, 10, 16, 2, C.gold); c.restore(); }
      }
      else { family(g, d, { grow: 1, cx: 200, custO: { wave: wave, t: t }, kidO: { bob: jump } }); g.heart(360, 380, 2 * ease(clamp(t, 0.3, 0.5)), C.rose); }
      var e = ease(clamp(t, 0.25, 0.55));
      if (e > 0) { c.save(); c.globalAlpha = e; c.translate(360, 220); c.scale(lerp(0.6, 1, e), lerp(0.6, 1, e)); g.circ(0, 0, 100, '#fff'); g.goalIcon(d.goal, 0, 6, 0.95); c.restore(); }
    },
    // 6. Quotation + advisor
    function (g, t, d, S) {
      var c = g.c, gr = c.createLinearGradient(0, 0, 0, 860); gr.addColorStop(0, '#23306B'); gr.addColorStop(1, '#3B4C9E'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      for (var k = 0; k < 26; k++) g.circ((k * 173) % W, (k * 91) % 700, 2 + (k % 3), 'rgba(255,255,255,' + (0.3 + 0.3 * Math.sin(t * 6 + k)) + ')');
      var e = ease(clamp(t, 0.05, 0.35));
      c.textAlign = 'center';
      if (d.quote) {
        var q = d.quote, boxW = 470, boxH = 560, sc = Math.min(boxW / q.width, boxH / q.height), qw = q.width * sc, qh = q.height * sc;
        var qy = lerp(170, 120, e);
        c.globalAlpha = e; c.fillStyle = '#fff'; g.font(700, 28, 'd'); c.fillText(S.quote, 360, qy - 16);
        g.rr(360 - qw / 2 - 12, qy, qw + 24, qh + 24, 16, '#fff'); c.drawImage(q, 360 - qw / 2, qy + 12, qw, qh);
        var by = qy + qh + 54;
        if (d.adv || d.phone) { g.rr(110, by, 500, 100, 20, '#fff'); c.fillStyle = C.deep; g.font(800, 36, 'd'); c.fillText(d.adv || S.advisor, 360, by + 46); c.fillStyle = C.leaf; g.font(700, 30, 'd'); c.fillText(d.phone, 360, by + 84); }
        c.globalAlpha = 1;
      } else {
        g.rr(90, lerp(240, 200, e), 540, 400, 30, '#fff');
        g.coin(360, lerp(310, 270, e), 40);
        c.fillStyle = C.muted; g.font(600, 28, 'b'); c.fillText(S.advisor, 360, lerp(390, 350, e) + 20);
        c.fillStyle = C.deep; g.font(800, 52, 'd'); c.fillText(d.adv || 'AptiWise', 360, lerp(460, 420, e) + 20);
        c.fillStyle = C.leaf; g.font(700, 40, 'd'); c.fillText(d.phone || '', 360, lerp(520, 480, e) + 20);
        if (d.plan) { c.fillStyle = C.muted; g.font(600, 26, 'b'); c.fillText(d.plan, 360, lerp(580, 540, e) + 20); }
      }
    }
  ];

  function caption(g, i, t, cap, lang) {
    var c = g.c, k = ease(clamp(t, 0, 0.18)), ta = lang === 'ta';
    g.rr(32, 880, 656, 370, 32, '#FFFFFF'); g.rr(32, 880, 656, 10, 0, C.gold);
    c.fillStyle = C.muted; g.font(600, 22, 'b'); c.textAlign = 'left'; c.fillText((i + 1) + ' / ' + N, 64, 930);
    c.globalAlpha = k; c.fillStyle = C.deep; g.font(800, ta ? 40 : 48, 'd');
    var lh = ta ? 54 : 56, n = g.wrap(cap[0], 64, lerp(1010, 990, k), 592, lh);
    c.globalAlpha = ease(clamp(t, 0.12, 0.3)); c.fillStyle = C.text; g.font(500, ta ? 26 : 30, 'b');
    g.wrap(cap[1], 64, 990 + n * lh + 18, 592, ta ? 38 : 42);
    c.globalAlpha = 1;
  }

  global.PolicyStory = PolicyStory;
})(window);
