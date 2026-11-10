/* AptiWise: turn a browser-recorded "fragmented" MP4 into a normal MP4.
   Phones record the story as many ~3 second pieces with a 0-second length in the header.
   Many galleries and WhatsApp trust that header and play only the first piece (3-4 seconds).
   fixMp4 rewrites the file with one complete index (moov first, then all media), so the full
   video plays everywhere. Returns a Uint8Array, or null if the file is not a fragmented MP4. */
(function (root) {
  'use strict';

  function u32(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
  function u64(b, o) { return u32(b, o) * 4294967296 + u32(b, o + 4); }
  function type(b, o) { return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); }

  // List the child boxes between start and end: [{type, start, size, header}]
  function children(b, start, end) {
    var out = [], o = start;
    while (o + 8 <= end) {
      var size = u32(b, o), t = type(b, o + 4), h = 8;
      if (size === 1) { size = u64(b, o + 8); h = 16; }
      else if (size === 0) size = end - o;
      if (size < h || o + size > end) throw new Error('bad box ' + t);
      out.push({ type: t, start: o, size: size, header: h });
      o += size;
    }
    return out;
  }
  function find(list, t) { for (var i = 0; i < list.length; i++) if (list[i].type === t) return list[i]; return null; }
  function kids(b, box) { return children(b, box.start + box.header, box.start + box.size); }

  /* ---------- writing ---------- */
  function Writer() { this.parts = []; this.length = 0; }
  Writer.prototype.bytes = function (arr) { this.parts.push(arr); this.length += arr.length; };
  Writer.prototype.u32 = function (v) { this.bytes(new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255])); };
  function concat(parts) {
    var n = 0, i; for (i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n), o = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], o); o += parts[i].length; }
    return out;
  }
  function box(t, payloadParts) {
    var body = concat(payloadParts), out = new Uint8Array(8 + body.length);
    var n = out.length;
    out[0] = (n >>> 24) & 255; out[1] = (n >>> 16) & 255; out[2] = (n >>> 8) & 255; out[3] = n & 255;
    for (var i = 0; i < 4; i++) out[4 + i] = t.charCodeAt(i);
    out.set(body, 8);
    return out;
  }
  function be32(v) { return new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]); }
  function fullBox(t, version, flags, payloadParts) {
    return box(t, [new Uint8Array([version, (flags >>> 16) & 255, (flags >>> 8) & 255, flags & 255])].concat(payloadParts));
  }
  function raw(b, bx) { return b.subarray(bx.start, bx.start + bx.size); }
  function setU32(arr, o, v) { arr[o] = (v >>> 24) & 255; arr[o + 1] = (v >>> 16) & 255; arr[o + 2] = (v >>> 8) & 255; arr[o + 3] = v & 255; }
  function setU64(arr, o, v) { setU32(arr, o, Math.floor(v / 4294967296)); setU32(arr, o + 4, v % 4294967296); }

  // Copy an mvhd/tkhd/mdhd box with a new duration (and, for mvhd, a new next-track-id left as is).
  function withDuration(b, bx, duration) {
    var copy = new Uint8Array(raw(b, bx)), h = bx.header, v = copy[h];
    var t = bx.type;
    var off;
    if (t === 'tkhd') off = v === 1 ? h + 4 + 8 + 8 + 4 + 4 : h + 4 + 4 + 4 + 4 + 4;
    else off = v === 1 ? h + 4 + 8 + 8 + 4 : h + 4 + 4 + 4 + 4; // mvhd, mdhd
    if (v === 1) setU64(copy, off, duration); else setU32(copy, off, Math.min(duration, 4294967295));
    return copy;
  }
  function timescaleOf(b, bx) { // mvhd or mdhd
    var h = bx.header, v = b[bx.start + h];
    return u32(b, bx.start + h + 4 + (v === 1 ? 16 : 8));
  }

  function fixMp4(input) {
    var b = input instanceof Uint8Array ? input : new Uint8Array(input);
    var top = children(b, 0, b.length);
    var ftyp = find(top, 'ftyp'), moov = find(top, 'moov');
    if (!moov || !find(top, 'moof')) return null; // not fragmented: nothing to fix
    var moovKids = kids(b, moov), mvhd = find(moovKids, 'mvhd');
    if (!mvhd) return null;
    var movieScale = timescaleOf(b, mvhd);

    // Track setup from moov (+ trex defaults from mvex)
    var tracks = {}, order = [];
    moovKids.forEach(function (k) {
      if (k.type !== 'trak') return;
      var tk = kids(b, k), tkhd = find(tk, 'tkhd'), mdia = find(tk, 'mdia');
      var v = b[tkhd.start + tkhd.header];
      var id = u32(b, tkhd.start + tkhd.header + 4 + (v === 1 ? 16 : 8));
      var mk = kids(b, mdia), mdhd = find(mk, 'mdhd'), hdlr = find(mk, 'hdlr'), minf = find(mk, 'minf');
      var nk = kids(b, minf), stbl = find(nk, 'stbl'), stsd = find(kids(b, stbl), 'stsd');
      tracks[id] = {
        id: id, trak: k, tkhd: tkhd, mdhd: mdhd, hdlr: hdlr, minf: minf, minfKids: nk, stsd: stsd,
        handler: type(b, hdlr.start + hdlr.header + 8), scale: timescaleOf(b, mdhd),
        def: { dur: 0, size: 0, flags: 0 }, samples: [], chunks: [], time: 0, startTime: 0
      };
      order.push(id);
    });
    var mvex = find(moovKids, 'mvex');
    if (mvex) kids(b, mvex).forEach(function (k) {
      if (k.type !== 'trex') return;
      var o = k.start + k.header + 4, t = tracks[u32(b, o)];
      if (t) t.def = { dur: u32(b, o + 8), size: u32(b, o + 12), flags: u32(b, o + 16) };
    });

    // Walk every fragment and collect sample positions, sizes, durations, flags, composition offsets
    top.forEach(function (m) {
      if (m.type !== 'moof') return;
      var prevEnd = m.start; // base for a traf without an explicit base (non default-base-is-moof)
      kids(b, m).forEach(function (traf) {
        if (traf.type !== 'traf') return;
        var tk = kids(b, traf), tfhd = find(tk, 'tfhd');
        var fo = tfhd.start + tfhd.header, flags = u32(b, fo) & 0xffffff, o = fo + 8;
        var t = tracks[u32(b, fo + 4)];
        if (!t) return;
        var base = m.start, dDur = t.def.dur, dSize = t.def.size, dFlags = t.def.flags;
        if (flags & 0x1) { base = u64(b, o); o += 8; }
        else if (!(flags & 0x20000)) base = prevEnd;
        if (flags & 0x2) o += 4;
        if (flags & 0x8) { dDur = u32(b, o); o += 4; }
        if (flags & 0x10) { dSize = u32(b, o); o += 4; }
        if (flags & 0x20) { dFlags = u32(b, o); o += 4; }
        // Follow the fragment's real start time (tfdt), so small gaps between pieces keep sound and picture in sync
        var tfdt = find(tk, 'tfdt');
        if (tfdt) {
          var to = tfdt.start + tfdt.header, start = b[to] === 1 ? u64(b, to + 4) : u32(b, to + 4);
          if (!t.samples.length) t.startTime = start;
          else {
            var last = t.samples[t.samples.length - 1], gap = start - t.time;
            if (last.dur + gap > 0) { last.dur += gap; t.time = start; }
          }
        }
        var dataPos = base;
        tk.forEach(function (trun) {
          if (trun.type !== 'trun') return;
          var ro = trun.start + trun.header, version = b[ro], rf = u32(b, ro) & 0xffffff;
          var count = u32(b, ro + 4), p = ro + 8, first = null;
          if (rf & 0x1) { dataPos = base + (u32(b, p) | 0); p += 4; }
          if (rf & 0x4) { first = u32(b, p); p += 4; }
          var chunk = { offset: dataPos, count: count, start: t.samples.length };
          for (var i = 0; i < count; i++) {
            var dur = dDur, size = dSize, sf = dFlags, cto = 0;
            if (rf & 0x100) { dur = u32(b, p); p += 4; }
            if (rf & 0x200) { size = u32(b, p); p += 4; }
            if (rf & 0x400) { sf = u32(b, p); p += 4; } else if (i === 0 && first !== null) sf = first;
            if (rf & 0x800) { cto = version === 0 ? u32(b, p) : (u32(b, p) | 0); p += 4; }
            t.samples.push({ dur: dur, size: size, sync: !(sf & 0x10000), cto: cto });
            t.time += dur;
            dataPos += size;
          }
          if (count) t.chunks.push(chunk);
        });
        prevEnd = dataPos;
      });
    });
    order = order.filter(function (id) { return tracks[id].samples.length; });
    if (!order.length) return null;

    // Last sample with a 0 duration (common at the end of a recording): give it the previous one's
    order.forEach(function (id) {
      var s = tracks[id].samples, last = s[s.length - 1];
      if (!last.dur && s.length > 1) last.dur = s[s.length - 2].dur;
    });

    // New layout: ftyp, moov, mdat (each original chunk copied in file order)
    var allChunks = [];
    order.forEach(function (id) { tracks[id].chunks.forEach(function (c) { allChunks.push({ t: tracks[id], c: c }); }); });
    allChunks.sort(function (a, z) { return a.c.offset - z.c.offset; });
    allChunks.forEach(function (x) {
      var n = 0; for (var i = 0; i < x.c.count; i++) n += x.t.samples[x.c.start + i].size;
      x.bytes = n;
    });

    var newFtyp = box('ftyp', [new Uint8Array([105, 115, 111, 109]), be32(512), new Uint8Array([105, 115, 111, 109, 105, 115, 111, 50, 97, 118, 99, 49, 109, 112, 52, 49])]);
    void ftyp;

    function buildMoov(chunkOffsets) {
      var movieDur = 0, traks = [];
      order.forEach(function (id) {
        var t = tracks[id], s = t.samples, i, total = 0;
        for (i = 0; i < s.length; i++) total += s[i].dur;
        var inMovie = Math.round(total * movieScale / t.scale);
        if (inMovie > movieDur) movieDur = inMovie;

        // stts: runs of equal durations
        var stts = [], runs = 0;
        for (i = 0; i < s.length; i++) {
          if (stts.length && stts[stts.length - 1][1] === s[i].dur) stts[stts.length - 1][0]++;
          else { stts.push([1, s[i].dur]); runs++; }
        }
        var sttsParts = [be32(runs)]; stts.forEach(function (r) { sttsParts.push(be32(r[0]), be32(r[1])); });

        var stszParts = [be32(0), be32(s.length)]; for (i = 0; i < s.length; i++) stszParts.push(be32(s[i].size));

        var stscRows = [];
        t.chunks.forEach(function (c, ci) {
          if (!stscRows.length || stscRows[stscRows.length - 1][1] !== c.count) stscRows.push([ci + 1, c.count]);
        });
        var stscParts = [be32(stscRows.length)]; stscRows.forEach(function (r) { stscParts.push(be32(r[0]), be32(r[1]), be32(1)); });

        var stcoParts = [be32(t.chunks.length)];
        t.chunks.forEach(function (c) { stcoParts.push(be32(chunkOffsets ? chunkOffsets.get(c) : 0)); });

        var stblParts = [raw(b, t.stsd), fullBox('stts', 0, 0, sttsParts)];
        var hasCto = s.some(function (x) { return x.cto !== 0; });
        if (hasCto) {
          var ctts = [], neg = s.some(function (x) { return x.cto < 0; });
          for (i = 0; i < s.length; i++) {
            if (ctts.length && ctts[ctts.length - 1][1] === s[i].cto) ctts[ctts.length - 1][0]++;
            else ctts.push([1, s[i].cto]);
          }
          var cttsParts = [be32(ctts.length)]; ctts.forEach(function (r) { cttsParts.push(be32(r[0]), be32(r[1] >>> 0)); });
          stblParts.push(fullBox('ctts', neg ? 1 : 0, 0, cttsParts));
        }
        var syncs = []; for (i = 0; i < s.length; i++) if (s[i].sync) syncs.push(i + 1);
        if (t.handler === 'vide' && syncs.length < s.length) {
          var stssParts = [be32(syncs.length)]; syncs.forEach(function (n) { stssParts.push(be32(n)); });
          stblParts.push(fullBox('stss', 0, 0, stssParts));
        }
        stblParts.push(fullBox('stsc', 0, 0, stscParts), fullBox('stsz', 0, 0, stszParts), fullBox('stco', 0, 0, stcoParts));

        var minfParts = [];
        t.minfKids.forEach(function (k) { if (k.type !== 'stbl') minfParts.push(raw(b, k)); });
        minfParts.push(box('stbl', stblParts));
        var mdia = box('mdia', [withDuration(b, t.mdhd, total), raw(b, t.hdlr), box('minf', minfParts)]);
        var edts = null;
        if (t.startTime > 0) { // the track starts late: an empty edit, then the media
          var delay = Math.round(t.startTime * movieScale / t.scale);
          edts = box('edts', [fullBox('elst', 0, 0, [be32(2), be32(delay), be32(0xffffffff), be32(0x10000), be32(inMovie), be32(0), be32(0x10000)])]);
          inMovie += delay;
          if (inMovie > movieDur) movieDur = inMovie;
        }
        traks.push({ tkhd: t.tkhd, inMovie: inMovie, mdia: mdia, edts: edts });
      });
      var parts = [withDuration(b, mvhd, movieDur)];
      traks.forEach(function (x) { parts.push(box('trak', [withDuration(b, x.tkhd, x.inMovie)].concat(x.edts ? [x.edts] : [], [x.mdia]))); });
      return box('moov', parts);
    }

    // First pass to learn the moov size, then fill in the real chunk offsets
    var moovSize = buildMoov(null).length;
    var offsets = new Map(), pos = newFtyp.length + moovSize + 8, mdatSize = 8;
    allChunks.forEach(function (x) { offsets.set(x.c, pos); pos += x.bytes; mdatSize += x.bytes; });
    if (mdatSize > 4294967295) return null;
    var newMoov = buildMoov(offsets);
    if (newMoov.length !== moovSize) return null;

    var w = new Writer();
    w.bytes(newFtyp); w.bytes(newMoov); w.u32(mdatSize); w.bytes(new Uint8Array([109, 100, 97, 116]));
    allChunks.forEach(function (x) { w.bytes(b.subarray(x.c.offset, x.c.offset + x.bytes)); });
    return concat(w.parts);
  }

  root.AptiMp4 = { fixMp4: fixMp4 };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.AptiMp4;
})(globalThis);
