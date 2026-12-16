// 업데이트 사항(v3.96) 순수 함수: CHANGELOG.md 글 → 버전 목록. 브라우저·Node 모두에서 쓴다(tests/updates.test.mjs)
const HEAD = /^##\s+v(\d+(?:\.\d+)*)\s*·\s*(\d{4}-\d{2}-\d{2})\s*(.*)$/;

// 버전 비교: 3.70.3 < 3.71 < 3.100
export const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
// 화면용 글: 굵게·코드 표시를 걷어 내고, 파일 이름·코드 조각(경로·확장자·영문 식별자)은 뺀다
export const plain = s => s.replace(/\*\*(.+?)\*\*/g, '$1')
  .replace(/`([^`]*)`/g, (m, c) => (/[/\\]|\.(js|cjs|mjs|css|html|json|py|md|webp)\b|^[a-z]+[A-Z_.]|[=(){}]/.test(c) ? '\u0000' : c))
  .replace(/\([^()]*\u0000[^()]*\)/g, '').replace(/\u0000/g, '')
  .replace(/^[\s:,·+]+/, '').replace(/\s+([,.)])/g, '$1').replace(/\s{2,}/g, ' ').trim();

// CHANGELOG 글 → [{ v, d, t, easy:[], more:[] }] 새 버전부터. 같은 번호가 두 번 있으면 둘 다 남기고 key로 구분
export function parse(md) {
  const out = []; let cur = null;
  for (const line of md.split(/\r?\n/)) {
    const h = line.match(HEAD);
    if (h) { cur = { v: h[1], d: h[2], t: plain(h[3]).replace(/^[·\-\s]+/, ''), easy: [], more: [] }; out.push(cur); continue; }
    if (/^#{1,2}\s/.test(line)) { cur = null; continue; }
    if (!cur) continue;
    if (/^>\s?/.test(line)) { const s = plain(line.replace(/^>\s?/, '')); if (s) cur.easy.push(s); }
    else if (/^\s*-\s+/.test(line)) { const s = plain(line.replace(/^\s*-\s+/, '')); if (s) cur.more.push(s); }
  }
  const seen = {};
  return out.sort((a, b) => cmp(b.v, a.v) || (b.d > a.d ? 1 : -1)).map(e => ({ ...e, key: (seen[e.v] = (seen[e.v] || 0) + 1) > 1 ? `${e.v}-${seen[e.v]}` : e.v }));
}

