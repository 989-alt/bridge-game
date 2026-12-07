// T13-first-dt0: 첫 프레임 dt=0 에서 망토(Cloth)·옷자락(Garment)이 NaN 이 되지 않는다.
// cloth.js·garment.js 가 bare 'three' 를 부르므로, 시험 안에서만 vendor 의 three 로 연결한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const threeUrl = pathToFileURL(path.join(root, 'vendor/three/build/three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(
  `export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(threeUrl)}, shortCircuit: true } : n(s, c); }`));
const THREE = await import(threeUrl);
const src = process.env.T13_SRC_DIR ?? path.join(root, 'src/render');   // 고치기 전 코드로 시험해 볼 때만 바꾼다
const { Cloth } = await import(pathToFileURL(path.join(src, 'cloth.js')).href);
const { Garment } = await import(pathToFileURL(path.join(src, 'garment.js')).href);

const finite = a => Array.from(a).every(Number.isFinite);
const same = (a, b) => a.length === b.length && Array.from(a).every((v, i) => Object.is(v, b[i]));
const WIND = { x: 2, y: 1 };

function rig() {                                                   // 뼈 하나짜리 틀
  const bone = new THREE.Bone(); bone.name = 'root'; bone.updateMatrixWorld(true);
  return { bone, skeleton: new THREE.Skeleton([bone]) };
}
function makeCloth() {
  const { bone, skeleton } = rig();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const skinned = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); skinned.add(bone); skinned.bind(skeleton); skinned.updateMatrixWorld(true);
  const w = [1, 1, 1, 1, 1, 1];
  const data = {                                                   // 2x3 격자(블렌더 좌표: z 가 위)
    n: 6, pos: [0, 0, 1, 1, 0, 1, 0, 0, 0.5, 1, 0, 0.5, 0, 0, 0, 1, 0, 0], uv: [0, 0, 1, 0, 0, 0.5, 1, 0.5, 0, 1, 1, 1],
    bones: { root: w }, pin: [1, 1, 0, 0, 0, 0],
    edges: [[0, 1], [2, 3], [4, 5], [0, 2], [2, 4], [1, 3], [3, 5]], quads: [[0, 1, 3, 2], [2, 3, 5, 4]], tris: [],
  };
  return new Cloth(data, skinned, null, [['root', 'root', 0.05]]);
}
function makeGarment() {
  const { bone, skeleton } = rig();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 1, 0, 1, 0, 0, 0.5, 1, 0, 0.5, 0, 0, 0, 1, 0, 0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]), 3));
  g.setAttribute('_loose', new THREE.BufferAttribute(new Float32Array([0, 0, 0.5, 0.5, 1, 1]), 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(6 * 4), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4));
  g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]);
  const skinned = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); skinned.add(bone); skinned.bind(skeleton); skinned.updateMatrixWorld(true);
  const gm = new Garment(skinned); assert.ok(gm.ok); return gm;
}
const snap = o => ({ x: Float32Array.from(o.x), p: Float32Array.from(o.p) });

for (const [name, make, extra] of [['Cloth', makeCloth, o => o.geo.attributes.position.array], ['Garment', makeGarment, o => o.off.array]]) {
  test(`${name} 첫 프레임 dt=0 은 NaN·Infinity 없이 돌아간다`, () => {
    const o = make(); o.step(0, WIND, 0);
    assert.ok(finite(o.x) && finite(o.p) && finite(extra(o)));
    o.step(1 / 60, WIND, 1 / 60);
    assert.ok(finite(o.x) && finite(o.p) && finite(extra(o)), '다음 스텝(dt=1/60)도 유한수');
  });
  test(`${name} 첫 step dt=0 뒤 x·p 는 초기 자세 tg 와 요소별로 정확히 같다`, () => {
    const o = make(); o.step(0, WIND, 0);
    assert.ok(same(o.x, o.tg) && same(o.p, o.tg));
    for (const dt of [0, NaN, -1, Infinity]) {
      const b = snap(o); o.step(dt, WIND, 0.1);
      assert.ok(same(o.x, b.x) && same(o.p, b.p), `dt=${dt} 뒤 x·p 가 앞 값과 같다`);
    }
  });
  test(`${name} 한 번 돈 뒤 dt=0 은 위치를 바꾸지 않는다`, () => {
    const o = make(); for (let i = 0; i < 5; i++) o.step(1 / 60, WIND, i / 60);
    const b = snap(o); o.step(0, WIND, 0.1);
    assert.ok(same(o.x, b.x) && same(o.p, b.p));
  });
  for (const [label, dt] of [['NaN', NaN], ['음수', -1 / 60], ['Infinity', Infinity], ['undefined', undefined]]) {
    test(`${name} dt=${label} (${label}) 는 위치를 바꾸지 않고 NaN 이 없다`, () => {
      const o = make(); for (let i = 0; i < 5; i++) o.step(1 / 60, WIND, i / 60);
      const b = snap(o); o.step(dt, WIND, 0.1);
      assert.ok(finite(o.x) && finite(o.p) && finite(extra(o)));
      assert.ok(same(o.x, b.x) && same(o.p, b.p));
      o.step(1 / 60, WIND, 0.2); assert.ok(finite(o.x));
    });
  }
  test(`${name} 보통 dt(1/60)는 위치가 움직인다(막힘 없음)`, () => {
    const o = make(); o.step(1 / 60, { x: 6, y: 3 }, 0); const b = snap(o); for (let i = 1; i < 30; i++) o.step(1 / 60, { x: 6, y: 3 }, i / 60);
    assert.ok(!same(o.x, b.x));
  });
}
