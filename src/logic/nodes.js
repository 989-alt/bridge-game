// 시스템들이 낸 관찰 노드를 목록 순서대로 깊게 합친다(순수). TDD 2.3절 5번.
// 뒤 시스템의 키가 덧붙고, 같은 키는 뒤 값이 이긴다. 배열과 null 은 합치지 않고 통째로 바꾼다. 넘겨받은 객체는 고치지 않는다.

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function mergeInto(out, src) {
  for (const [k, v] of Object.entries(src)) out[k] = isPlain(v) && isPlain(out[k]) ? mergeInto({ ...out[k] }, v) : v;
  return out;
}

export const mergeNodes = (list) => list.reduce((out, nodes) => (isPlain(nodes) ? mergeInto(out, nodes) : out), {});
