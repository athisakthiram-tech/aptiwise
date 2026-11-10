/* oxlint-disable typescript/no-floating-promises */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// The fixer is a plain browser script (public/story) that sets globalThis.AptiMp4.
const sandbox: { AptiMp4?: { fixMp4: (b: Uint8Array) => Uint8Array | null } } = {};
runInNewContext(readFileSync(new URL('../public/story/assets/js/mp4-fix.js', import.meta.url), 'utf8'), sandbox);
const { fixMp4 } = sandbox.AptiMp4!;

type Box = { type: string; start: number; size: number };
function boxes(b: Uint8Array, start = 0, end = b.length): Box[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: Box[] = [];
  for (let o = start; o < end; ) {
    const size = v.getUint32(o);
    out.push({ type: String.fromCharCode(...b.subarray(o + 4, o + 8)), start: o, size });
    o += size;
  }
  return out;
}
function child(b: Uint8Array, parent: Box, type: string) {
  return boxes(b, parent.start + 8, parent.start + parent.size).find((x) => x.type === type);
}
const u32 = (b: Uint8Array, o: number) => new DataView(b.buffer, b.byteOffset).getUint32(o);

// A 4-second fragmented MP4 (H.264 + AAC), made the way phones record the story: many moof pieces.
const input = new Uint8Array(readFileSync(new URL('./fixtures/fragmented.mp4', import.meta.url)));

function trunSamples(b: Uint8Array) {
  let n = 0;
  for (const m of boxes(b).filter((x) => x.type === 'moof'))
    for (const traf of boxes(b, m.start + 8, m.start + m.size).filter((x) => x.type === 'traf'))
      for (const trun of boxes(b, traf.start + 8, traf.start + traf.size).filter((x) => x.type === 'trun'))
        n += u32(b, trun.start + 12);
  return n;
}

test('rewrites a fragmented recording as one normal MP4 with moov first', () => {
  assert.ok(boxes(input).filter((x) => x.type === 'moof').length > 1);
  const out = fixMp4(input);
  assert.ok(out);
  assert.deepEqual(boxes(out).map((x) => x.type), ['ftyp', 'moov', 'mdat']);
});

test('gives the video its real length and keeps every sample', () => {
  const out = fixMp4(input)!;
  const moov = boxes(out).find((x) => x.type === 'moov')!;
  const mvhd = child(out, moov, 'mvhd')!;
  const scale = u32(out, mvhd.start + 20), duration = u32(out, mvhd.start + 24);
  assert.ok(Math.abs(duration / scale - 4) < 0.3, `duration ${duration / scale}s`);

  let samples = 0;
  for (const trak of boxes(out, moov.start + 8, moov.start + moov.size).filter((x) => x.type === 'trak')) {
    const stbl = child(out, child(out, child(out, trak, 'mdia')!, 'minf')!, 'stbl')!;
    samples += u32(out, child(out, stbl, 'stsz')!.start + 16);
  }
  assert.equal(samples, trunSamples(input));
});

test('leaves files that are not fragmented alone', () => {
  const out = fixMp4(input)!;
  assert.equal(fixMp4(out), null);
});
