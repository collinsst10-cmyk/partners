// 주요 옵션 목록: 이름 정리, 노출 우선순위, 공통 실사 이미지 연결
// 공통 이미지는 같은 모델·같은 세대에만 붙인다(homepageSettings/optionArt.items['Model 3|1|fsd'] = { path, credit })
// tier: 1 고가 소프트웨어 2 차별화 사양 3 프리미엄 기능 4 주요 편의 5 일반
export const OPT_CATALOG = [
  ['fsd', 'FSD', 1, /FSD|완전 ?자율/i],
  ['eap', '향상된 오토파일럿', 1, /EAP|향상된 ?오토/i],
  ['fusc', '무료 슈퍼차저(양도 가능)', 1, /무료 ?슈퍼차저|FUSC/i],
  ['boost', '가속 부스트', 1, /가속 ?부스트|acceleration ?boost/i],
  ['ryzen', 'AMD 라이젠', 2, /ryzen|라이젠|AMD/i],
  ['hw4', 'HW4', 2, /HW ?4/i],
  ['hw3', 'HW3', 2, /HW ?3/i],
  ['heatpump', '히트펌프', 2, /히트 ?펌프|heat ?pump/i],
  ['mcu2', 'MCU 업그레이드', 2, /MCU/i],
  ['vent', '통풍 시트', 2, /통풍/],
  ['falcon', '팔콘윙 도어', 2, /팔콘/],
  ['tow', '견인 고리', 2, /견인|토우|tow/i],
  ['audio', '프리미엄 오디오', 3, /오디오|사운드|스피커/],
  ['air', '에어 서스펜션', 3, /에어 ?서스/],
  ['adapt', '어댑티브 서스펜션', 3, /어댑티브/],
  ['yoke', '요크 스티어링', 3, /요크|yoke/i],
  ['rearscreen', '2열 디스플레이', 3, /(2열|뒷좌석|후석) ?(디스플레이|스크린)/],
  ['white', '화이트 인테리어', 3, /화이트 ?(인테리어|시트|내장)/],
  ['cream', '크림 인테리어', 3, /크림/],
  ['sunroof', '개폐형 선루프', 3, /개폐/],
  ['autodoor', '자동 전면 도어', 3, /자동 ?(전면 ?)?도어/],
  ['seat6', '6인승', 3, /6인승/],
  ['pc', '프리미엄 커넥티비티', 3, /프리미엄 ?커넥|premium ?connect/i],
  ['hepa', 'HEPA 필터', 4, /HEPA|헤파|생화학/i],
  ['glass2', '이중접합 유리', 4, /이중 ?접합/],
  ['recline', '2열 전동 리클라이닝', 4, /리클라이닝/],
  ['ccs', 'CCS1 충전 호환', 4, /CCS/i],
  ['roof', '글라스 루프', 4, /글라스|글래스|파노라마|선루프/],
  ['heatwheel', '열선 스티어링', 4, /열선 ?(핸들|스티어링)/],
  ['heatrear', '2열 열선 시트', 4, /(2열|뒷좌석) ?열선/],
  ['heat', '열선 시트', 4, /열선/],
  ['ptg', '전동 트렁크', 4, /(전동|파워) ?(트렁크|리프트|테일)/],
  ['ambient', '앰비언트 라이트', 4, /앰비언트/],
  ['seat7', '7인승', 4, /7인승/],
  ['atom', '인텔 아톰', 5, /atom|아톰/i],
  ['tegra', '엔비디아 테그라', 5, /tegra|테그라/i],
  ['hw25', 'HW2.5', 5, /HW ?2\.5/i],
  ['basic', '기본 오토파일럿', 5, /기본 ?오토/],
  ['wheel', '휠', 5, /인치|휠/],
];
export const OPT_MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'];
// 세대 구분. 다른 세대의 사진은 붙이지 않는다
export const GENS = { 'Model 3': [['1', '2019~2023'], ['2', '2024~ (하이랜드)']], 'Model Y': [['1', '2020~2024'], ['2', '2025~ (주니퍼)']], 'Model S': [['1', '~2020'], ['2', '2021~ (리프레시)']], 'Model X': [['1', '~2020'], ['2', '2021~ (리프레시)']] };
export const genOf = v => {
  const y = +v.year || 0; if (!GENS[v.model] || !y) return '';
  return y >= ({ 'Model 3': 2024, 'Model Y': 2025, 'Model S': 2021, 'Model X': 2021 })[v.model] ? '2' : '1';
};
export const optKey = text => OPT_CATALOG.find(o => o[3].test(text)) || null;
// 확인된 옵션 문자열 → [{ key, name, tier, text }] 우선순위 순(같은 등급은 입력 순서)
export function rankOptions(list) {
  const seen = new Set(), out = [];
  list.forEach((text, i) => { const c = optKey(text), k = c ? c[0] : 'x' + i; if (seen.has(k)) return; seen.add(k); out.push({ key: c?.[0] || '', name: c && c[0] !== 'wheel' ? c[1] : text, tier: c ? c[2] : 5, text, i, desc: (c && OPT_DESC[c[0]]) || '' }); });
  return out.sort((a, b) => a.tier - b.tier || a.i - b.i);
}

// 옵션 공통 설명(마스터). 매물마다 AI로 다시 만들지 않는다
export const OPT_DESC = {
  fusc: '다음 소유자에게도 이어지는 평생 무료 슈퍼차징', boost: '0→100km/h 가속을 줄여 주는 유료 업그레이드', ryzen: '빠른 화면 반응의 인포테인먼트 프로세서',
  heatpump: '겨울철 전비를 지켜 주는 난방 방식', mcu2: '구형 화면·컴퓨터를 신형으로 교체', vent: '여름에 시원한 통풍 기능 시트', falcon: '위로 열리는 2열 도어',
  audio: '서브우퍼를 포함한 상위 오디오', air: '차고 조절과 부드러운 승차감', adapt: '노면에 맞춰 감쇠력을 조절', yoke: '요크 형태 스티어링',
  rearscreen: '뒷좌석 전용 터치스크린', white: '화이트 시트와 실내', cream: '크림 색상 시트와 실내', sunroof: '열고 닫을 수 있는 선루프', autodoor: '다가가면 열리는 앞문',
  seat6: '2열 독립 시트 6인승 구성', seat7: '3열까지 7인승 구성', pc: '실시간 교통·스트리밍 데이터 연결', hepa: '미세먼지를 걸러 주는 대형 공조 필터',
  glass2: '바깥 소음을 줄이는 이중접합 유리', recline: '뒷좌석 등받이 전동 조절', ccs: 'CCS1 급속충전기 사용 가능', roof: '개방감 있는 유리 지붕',
  heatwheel: '겨울에 따뜻한 스티어링 휠', heatrear: '뒷좌석 열선', heat: '앞좌석 열선', ptg: '버튼으로 여닫는 트렁크', ambient: '실내 무드 조명', tow: '견인 장치 장착',
};
// 등록 화면에서 대표가 직접 확인하는 옵션(주행보조·컴퓨터·휠은 다른 칸에서 다룬다)
const UNMANAGED = new Set(['fsd', 'eap', 'basic', 'hw3', 'hw4', 'hw25', 'wheel']);
export const OPT_MANAGED = OPT_CATALOG.filter(o => !UNMANAGED.has(o[0])).map(o => o[0]);
// 모든 모델 공용 참고 사진(assets/opt/키.webp). 같은 모델·세대 사진이 없을 때만 쓰고 고객 화면엔 '참고 사진'으로 표시
export const OPT_ART = new Set(['fusc','boost','ryzen','heatpump','mcu2','falcon','autodoor','seat6','seat7','yoke','rearscreen','ambient','white','cream','roof','sunroof','air','audio','heat','vent','heatwheel','ptg','hepa','glass2','ccs']);
export const optArt = k => OPT_ART.has(k) ? new URL(`../../assets/opt/${k}.webp`, import.meta.url).href : '';
export const optName = k => OPT_CATALOG.find(o => o[0] === k)?.[1] || k;
// 기본 사양 추천(후보). 모델·세대·연식·등급으로 고른다. 실제 탑재 확정이 아니라 대표가 확인하기 전까지는 미확인이다
// std = 그 세대에 기본으로 들어가는 편인 사양(한 번에 확인), ask = 차마다 다른 사양(있음/없음 질문)
// 주의: 공식 매뉴얼로 전수 대조하지 않은 초안이다. 틀린 항목은 이 표만 고치면 된다
export function suggestOptions(v) {
  const g = genOf(v), y = +v.year || 0, hi = /long|롱|LR|perf|퍼포|plaid|플래드/i.test(v.trim || ''), lr = /long|롱|LR/i.test(v.trim || '');
  const T = {
    'Model 3|1': { std: ['roof', 'heat', ...(y >= 2021 ? ['ptg', 'heatwheel', 'heatpump'] : []), ...(hi ? ['audio', 'heatrear'] : []), ...(y >= 2023 ? ['ryzen'] : [])], ask: [...(lr ? ['boost'] : []), ...(y >= 2021 && y < 2023 ? ['ryzen'] : []), ...(hi ? [] : ['audio', 'heatrear']), 'white', ...(y >= 2021 ? ['glass2'] : [])] },
    'Model 3|2': { std: ['roof', 'heat', 'heatrear', 'heatwheel', 'ptg', 'heatpump', 'vent', 'rearscreen', 'ambient', 'glass2', 'ryzen', ...(hi ? ['audio'] : [])], ask: [...(lr ? ['boost'] : []), ...(hi ? [] : ['audio']), 'white'] },
    'Model Y|1': { std: ['roof', 'heat', 'heatrear', 'ptg', 'heatpump', ...(y >= 2021 ? ['heatwheel', 'hepa'] : []), ...(hi ? ['audio'] : []), ...(y >= 2023 ? ['ryzen'] : [])], ask: [...(lr ? ['boost'] : []), ...(y >= 2021 && y < 2023 ? ['ryzen'] : []), ...(hi ? [] : ['audio']), 'white', 'glass2', 'tow'] },
    'Model Y|2': { std: ['roof', 'heat', 'heatrear', 'heatwheel', 'ptg', 'heatpump', 'hepa', 'vent', 'rearscreen', 'ambient', 'recline', 'glass2', 'ryzen', ...(hi ? ['audio'] : [])], ask: [...(lr ? ['boost'] : []), ...(hi ? [] : ['audio']), 'white', 'tow'] },
    'Model S|1': { std: ['heat', 'ptg'], ask: ['air', 'mcu2', 'fusc', 'audio', 'sunroof', 'roof', 'vent', 'hepa', 'heatrear', 'heatwheel', 'pc'] },
    'Model S|2': { std: ['air', 'roof', 'heat', 'heatrear', 'heatwheel', 'ptg', 'vent', 'rearscreen', 'audio', 'hepa', 'heatpump', 'ambient', ...(y >= 2022 ? ['ryzen'] : [])], ask: ['yoke', 'white', 'cream', ...(y < 2022 ? ['ryzen'] : [])] },
    'Model X|1': { std: ['falcon', 'heat', 'ptg'], ask: ['air', 'seat6', 'seat7', 'autodoor', 'mcu2', 'fusc', 'hepa', 'audio', 'vent', 'heatrear', 'heatwheel', 'pc'] },
    'Model X|2': { std: ['falcon', 'autodoor', 'air', 'heat', 'heatrear', 'heatwheel', 'ptg', 'vent', 'rearscreen', 'audio', 'hepa', 'heatpump', 'ambient', ...(y >= 2022 ? ['ryzen'] : [])], ask: ['seat6', 'seat7', 'yoke', 'white', 'cream', ...(y < 2022 ? ['ryzen'] : [])] },
  };
  return T[`${v.model}|${g}`] || { std: [], ask: [] };
}
// 확인 상태(비공개) → 고객에게 보이는 옵션 줄. 손으로 적은 줄(관리 대상이 아닌 것)은 그대로 두고, 관리 대상은 '있음'만 넣는다
export function mergeOptionLines(text, check) {
  const keep = String(text || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean).filter(t => { const c = optKey(t); return !c || !OPT_MANAGED.includes(c[0]); });
  const yes = OPT_MANAGED.filter(k => check?.[k]?.s === 'yes').map(optName);
  return [...keep, ...yes].join('\n');
}
// 이미 적혀 있는 옵션 줄 → 확인 상태 초깃값(있음)
export function checkFromLines(text) {
  const o = {}; for (const t of String(text || '').split(/[\n,]+/)) { const c = optKey(t.trim()); if (c && OPT_MANAGED.includes(c[0])) o[c[0]] = { s: 'yes', src: 'own' }; }
  return o;
}

// 차량 상세 주요 옵션 화면(v3.82): HIGHLIGHTS(핵심 최대 2) + EQUIPMENT(일반 최대 6) + 전체 옵션 시트
// 핵심 후보 점수(고객 체감 가치)와 고객이 느끼는 장점 한 줄. 표에 없는 옵션(기본 오토파일럿·구형 컴퓨터·휠·직접 적은 줄)은 핵심 후보가 아니다
export const OPT_HL = {
  fsd: [100, '가장 앞선 주행 보조 패키지'], eap: [92, '더 편리한 주행 보조'], fusc: [88, '평생 무료 슈퍼차징'], boost: [80, '한층 빨라진 가속'],
  hw4: [72, '최신 주행 보조 컴퓨터'], ryzen: [70, '쾌적한 디지털 경험'], vent: [66, '여름에도 쾌적한 시트'], air: [62, '부드러운 승차감'],
  falcon: [60, '위로 열리는 2열 도어'], seat6: [58, '여유로운 2열 독립 시트'], white: [56, '밝고 고급스러운 실내'], heatpump: [55, '겨울에도 지키는 전비'],
  mcu2: [54, '빨라진 화면 반응'], rearscreen: [52, '뒷좌석도 즐거운 이동'], audio: [50, '몰입감 있는 사운드'], autodoor: [50, '다가가면 열리는 앞문'],
  yoke: [48, '특별한 조향 감각'], cream: [48, '따뜻한 크림 톤 실내'], seat7: [46, '온 가족이 타는 7인승'], pc: [44, '실시간 교통·스트리밍'],
  adapt: [44, '노면에 맞춘 승차감'], sunroof: [42, '열고 닫는 선루프'], recline: [40, '편안한 뒷좌석'], hepa: [38, '깨끗한 실내 공기'],
  glass2: [36, '한결 조용한 실내'], tow: [36, '캠핑·트레일러 견인'], hw3: [34, '주행 보조 컴퓨터'], heatwheel: [30, '겨울 아침 따뜻한 핸들'],
  heatrear: [28, '뒷좌석까지 따뜻하게'], roof: [26, '탁 트인 개방감'], ambient: [24, '은은한 실내 무드'], ptg: [22, '버튼으로 여닫는 트렁크'],
  heat: [20, '겨울에 따뜻한 시트'], ccs: [18, '더 많은 급속충전기'],
};
// 점수: 기본 점수에서, 그 모델·세대에 기본으로 들어가는 사양이면 희소성이 낮아 감점(신형 세대의 HW4도 기본)
export function optScore(v, key, std = suggestOptions(v).std) {
  const h = OPT_HL[key]; if (!h) return -1;
  return h[0] - (std.includes(key) || (key === 'hw4' && genOf(v) === '2') ? 30 : 0);
}
// 확인된 옵션(rankOptions 결과) → { top: 핵심(최대 2), rest: 나머지(점수 순) }
// 대표가 고른 것(condition.optTop, 옵션 키 배열) 중 실제 확인된 옵션만 먼저, 빈 자리는 점수 순 자동
// 자동은 점수가 비슷하면 이미지가 있는 옵션을 앞에 둔다(핵심은 큰 사진으로 보이므로)
export function splitHighlights(v, list) {
  const std = suggestOptions(v).std, sc = o => o.key ? optScore(v, o.key, std) : -999, au = o => sc(o) + (o.img ? 8 : 0);
  const pick = Array.isArray(v.condition?.optTop) ? v.condition.optTop : [];
  const top = pick.map(k => list.find(o => o.key === k && OPT_HL[k])).filter(Boolean).slice(0, 2);
  top.push(...list.filter(o => OPT_HL[o.key] && !top.includes(o)).sort((a, b) => au(b) - au(a)).slice(0, 2 - top.length));
  const rest = list.filter(o => !top.includes(o)).sort((a, b) => sc(b) - sc(a));
  return { top, rest, perk: o => OPT_HL[o.key]?.[1] || '' };
}
// 공용 이미지가 아직 없는 옵션(보완 대상). 다른 옵션·모델 사진으로 대신하지 않는다
export const OPT_ART_MISSING = OPT_CATALOG.map(o => o[0]).filter(k => !OPT_ART.has(k));

// 이미지가 없을 때: 깨진 이미지·글자 상자 대신 종류별 미니멀 아이콘 하나
export const OI = {
  chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v3M14 3v3M10 18v3M14 18v3M3 10h3M3 14h3M18 10h3M18 14h3"/>',
  seat: '<path d="M8 3.5h5l-1 9H7.5z"/><path d="M7.5 12.5h8.5l1 4H7"/><path d="M9 16.5l-1 4M15.5 16.5l1 4"/>',
  wheel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M3.8 10.5h6.4M13.8 10.5h6.4M12 14v6.5"/>',
  sky: '<path d="M4 9.5l8-5 8 5v9H4z"/><path d="M8 13.5h8"/>', sound: '<path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  bolt: '<path d="M13 3L5.5 13.5H11L10 21l7.5-10.5H12z"/>', air: '<path d="M3 8.5h11a2.5 2.5 0 1 0-2.5-2.5M3 12.5h15a2.5 2.5 0 1 1-2.5 2.5M3 16.5h7"/>',
  door: '<path d="M6 21V5.5L14 3v18M14 5h4v16M11 12.5v1"/>', dot: '<circle cx="12" cy="12" r="7.5"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>',
};
export const OI_OF = { fsd: 'chip', eap: 'chip', basic: 'chip', hw3: 'chip', hw4: 'chip', hw25: 'chip', ryzen: 'chip', atom: 'chip', tegra: 'chip', mcu2: 'chip', pc: 'chip', rearscreen: 'chip',
  vent: 'seat', heat: 'seat', heatrear: 'seat', recline: 'seat', seat6: 'seat', seat7: 'seat', white: 'seat', cream: 'seat', wheel: 'wheel', heatwheel: 'wheel', yoke: 'wheel', adapt: 'wheel', air: 'wheel', tow: 'wheel',
  roof: 'sky', sunroof: 'sky', glass2: 'sky', ambient: 'sky', audio: 'sound', fusc: 'bolt', ccs: 'bolt', boost: 'bolt', heatpump: 'air', hepa: 'air', falcon: 'door', autodoor: 'door', ptg: 'door' };
// 이미지가 없는 소프트웨어·하드웨어 옵션은 빈 아이콘 대신 약자를 크게(EAP·FSD·HW4 등)
export const OPT_CODE = { fsd: 'FSD', eap: 'EAP', basic: 'AP', hw3: 'HW3', hw4: 'HW4', hw25: 'HW2.5', mcu2: 'MCU2', atom: 'ATOM', tegra: 'TEGRA' };
