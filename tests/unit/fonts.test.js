// 글꼴 덮개 검사: 줄인 woff2 세 벌이 게임에 나오는 모든 글자(ui_text·dialogue 의 글 + 영숫자·문장부호)를 담는가.
// woff2 는 brotli 로 묶인 표 묶음이다. 표 목록을 읽고 풀어서 cmap 만 찾아 읽는다(글꼴 파일은 CFF 라 glyf 변환이 없다).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

const root = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, root), 'utf8'));
const cfg = read('data/config.json');

const TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

// woff2 → { 표 이름: Buffer }
export function woff2Tables(buf) {
  assert.equal(buf.toString('latin1', 0, 4), 'wOF2', 'woff2 서명');
  const num = buf.readUInt16BE(12), packed = buf.readUInt32BE(20);
  let p = 48;
  const b128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const x = buf[p++]; v = v * 128 + (x & 0x7f); if (!(x & 0x80)) return v; } throw new Error('UIntBase128'); };
  const dir = [];
  for (let i = 0; i < num; i++) {
    const flags = buf[p++], idx = flags & 0x3f, ver = flags >> 6;
    const tag = idx === 63 ? buf.toString('latin1', p, (p += 4)) : TAGS[idx];
    const orig = b128();
    const transformed = tag === 'glyf' || tag === 'loca' ? ver === 0 : ver !== 0;
    dir.push({ tag, len: transformed ? b128() : orig });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(p, p + packed));
  const out = {};
  let o = 0;
  for (const t of dir) { out[t.tag] = data.subarray(o, o + t.len); o += t.len; }
  return out;
}

// cmap → 글꼴이 그릴 수 있는 코드포인트 집합(형식 4 와 12)
export function cmapCodes(cmap) {
  const codes = new Set(), n = cmap.readUInt16BE(2);
  for (let i = 0; i < n; i++) {
    const off = cmap.readUInt32BE(4 + i * 8 + 4), fmt = cmap.readUInt16BE(off);
    if (fmt === 4) {
      const segX2 = cmap.readUInt16BE(off + 6), ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = cmap.readUInt16BE(ends + s * 2), start = cmap.readUInt16BE(starts + s * 2), delta = cmap.readInt16BE(deltas + s * 2), ro = cmap.readUInt16BE(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          const g = ro === 0 ? (c + delta) & 0xffff : (() => { const gi = cmap.readUInt16BE(ranges + s * 2 + ro + (c - start) * 2); return gi ? (gi + delta) & 0xffff : 0; })();
          if (g) codes.add(c);
        }
      }
    } else if (fmt === 12) {
      const groups = cmap.readUInt32BE(off + 12);
      for (let gI = 0; gI < groups; gI++) {
        const q = off + 16 + gI * 12, a = cmap.readUInt32BE(q), b = cmap.readUInt32BE(q + 4);
        for (let c = a; c <= b; c++) codes.add(c);
      }
    }
  }
  return codes;
}

// 게임에 나오는 글자: ui_text·dialogue 의 모든 글(대괄호는 키 그림 표시라 화면에 찍히지 않지만 같이 센다) + 출력 가능한 ASCII
function gameChars() {
  const set = new Set();
  const walk = (v) => { if (typeof v === 'string') for (const c of v) set.add(c); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(read('data/ui_text.json')); walk(read('data/dialogue.json'));
  for (let c = 0x20; c < 0x7f; c++) set.add(String.fromCharCode(c));
  set.delete('\n');
  return [...set];
}

const files = Object.values(cfg.fonts).flat().map((f) => f.url);

test('글꼴: config.fonts 의 woff2 세 벌이 assets/fonts 에 있고 OFL 원문이 같이 있다', () => {
  assert.equal(files.length, 3);
  for (const f of files) assert.ok(fs.existsSync(new URL(f, root)), f);
  const names = fs.readdirSync(new URL('assets/fonts/', root));
  for (const n of ['OFL-MaruBuri.txt', 'OFL-Pretendard.txt']) {
    assert.ok(names.includes(n), n);
    assert.match(fs.readFileSync(new URL(`assets/fonts/${n}`, root), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
  }
});

test('글꼴: 게임 글자 중 글꼴에 없는 글자는 0개다(세 벌 모두)', () => {
  const chars = gameChars();
  assert.ok(chars.length > 200, '글자 모음이 비정상적으로 작다');
  for (const f of files) {
    const codes = cmapCodes(woff2Tables(fs.readFileSync(new URL(f, root))).cmap);
    const missing = chars.filter((c) => !codes.has(c.codePointAt(0)));
    assert.deepEqual(missing, [], `${f} 에 없는 글자`);
  }
});

test('글꼴: 검사기가 빠진 글자를 실제로 찾아낸다(게임에 없는 글자는 줄인 글꼴에 없다)', () => {
  const codes = cmapCodes(woff2Tables(fs.readFileSync(new URL(files[0], root))).cmap);
  for (const c of ['뷁', '똠', '햏']) assert.equal(codes.has(c.codePointAt(0)), false, c);
  assert.equal(codes.has('다'.codePointAt(0)), true);
});
