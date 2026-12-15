import { $, $$, html, set, uid, toast } from '../../js/core/util.js';
import { SDK, getApp, fs, cached, clearCache, demo, emulator, demoStore } from '../../js/core/firebase.js';
import { getDealer, dealerWithUrl } from '../../admin/js/api.js';
import { decode, draw, toBlob } from '../../admin/js/image.js';
import { bar, ic, ask } from './ui.js';

const ROOT = '#/ops/profile', COLLECTION = 'representativeProfiles', MEDIA = 'representativeProfile';
const MASCOT = new URL('../../assets/brand/partners-mascot.webp', import.meta.url).href;
const GROUPS = [
  ['basic', '기본 정보', [['name', '이름', 80], ['title', '직함', 80], ['phone', '상담 전화번호', 80, 'tel']]],
  ['images', '프로필 이미지', [['photoPath', '실제 프로필 사진', 0, 'image'], ['mascotPath', '대표 캐릭터', 0, 'image']]],
  ['expertise', '전문성', [['usedCarYears', '중고차 판매 경력(년)', 100, 'number'], ['teslaYears', '테슬라 전문 판매 경력(년)', 100, 'number'], ['specialty', '전문 분야', 240]]],
  ['results', '판매 실적', [['totalSales', '누적 판매 대수', 1000000, 'number'], ['teslaSales', '테슬라 판매 대수', 1000000, 'number']]],
  ['intro', '대표 소개', [['intro', '자기소개', 1600, 'long'], ['greeting', '고객에게 전하는 인사말', 1200, 'long']]],
  ['principles', '판매 철학', [['acquisition', '차량 매입 기준', 1000, 'long'], ['recommendation', '차량 추천 기준', 1000, 'long'], ['sales', '판매 원칙', 1000, 'long']]],
  ['promise', '고객과의 약속', [['consultation', '상담 원칙', 1000, 'long'], ['aftercare', '사후관리 원칙', 1000, 'long']]],
  ['persona', 'AI 페르소나', [['tone', '말투', 500, 'long'], ['values', '가치관', 500, 'long'], ['prefer', '강조할 표현', 500, 'long'], ['avoid', '지양할 표현', 500, 'long']]],
  ['social', '외부 채널', [['youtube', '유튜브', 300, 'url'], ['instagram', '인스타그램', 300, 'url'], ['otherSns', '기타 SNS', 300, 'url']]],
];
const drafts = new Map();
const IMAGE_KEYS = ['photoPath', 'mascotPath'];
const has = value => value != null && value !== '';
const https = value => /^https:\/\/[^\s]+$/.test(value);
const model = snapshot => snapshot.exists() ? snapshot.data() : null;
const legacyKeys = new Set(['name', 'title', 'phone', 'specialty', 'intro', 'youtube', 'instagram', 'otherSns']);

addEventListener('beforeunload', event => {
  if (drafts.size) { event.preventDefault(); event.returnValue = ''; }
});

// 고객 화면의 전화·문자 버튼은 모두 dealerProfiles/main.phone을 쓴다. 대표 프로필의 연락처는 그 값을 보여 주고, 저장하면 함께 바꾼다(번호는 한 곳).
const withPhone = (data, dealer) => {
  const phone = String(dealer?.phone || '').trim();
  return phone ? { ...data, fields: { ...data.fields, phone } } : data;
};
const read = () => cached(COLLECTION + '/private', async () => {
  const f = await fs();
  const [registered, legacy] = await Promise.all([f.getDoc(f.doc(f.db, COLLECTION, 'private')).then(model), getDealer().catch(() => null)]);
  if (registered) return withPhone(registered, legacy);
  const fields = {};
  for (const [key, , max, type] of GROUPS.flatMap(group => group[2])) {
    if (!legacyKeys.has(key) || typeof legacy?.[key] !== 'string') continue;
    const value = legacy[key].trim().slice(0, max);
    if (value && (type !== 'url' || https(value))) fields[key] = value;
  }
  return { fields, visible: [], seeded: true };
});

let storageTask;
function storage() {
  return storageTask ??= (async () => {
    if (demo) return (await demoStore()).storage;
    const [app, sdk] = await Promise.all([getApp(), import(SDK + 'firebase-storage.js')]);
    const st = sdk.getStorage(app, 'gs://' + app.options.storageBucket);
    if (emulator) sdk.connectStorageEmulator(st, '127.0.0.1', 9199);
    return { ...sdk, st };
  })().catch(error => { storageTask = null; throw error; });
}

async function optimize(file, mascot) {
  if (!file?.size || file.size > 12 * 1024 * 1024) throw new Error('12MB 이하의 이미지를 선택해 주세요.');
  const image = await decode(file);
  try {
    const canvas = draw(image, mascot ? 900 : 1080, mascot ? '' : '#fff');
    if (mascot) {
      const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let alpha = false;
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { alpha = true; break; }
      if (!alpha) throw new Error('캐릭터는 투명 배경 PNG 또는 WebP를 선택해 주세요.');
    }
    let blob = await toBlob(canvas, 'image/webp', .86);
    if (blob.type !== 'image/webp') blob = await toBlob(canvas, mascot ? 'image/png' : 'image/jpeg', .85);
    if (blob.size >= 2 * 1024 * 1024) throw new Error('변환한 이미지가 2MB를 넘습니다. 더 작은 이미지를 선택해 주세요.');
    return blob;
  } finally { image.close?.(); }
}

async function upload(key, blob) {
  const s = await storage(), ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[blob.type];
  const path = MEDIA + '/' + (key === 'photoPath' ? 'photo' : 'mascot') + '_' + uid(20) + '.' + ext;
  await s.uploadBytes(s.ref(s.st, path), blob, { contentType: blob.type, cacheControl: 'private,no-store' });
  return path;
}

async function removeImages(paths) {
  if (!paths.length) return;
  const s = await storage();
  await Promise.allSettled(paths.map(path => s.deleteObject(s.ref(s.st, path))));
}

async function storedImage(path) {
  const s = await storage(), ref = s.ref(s.st, path);
  return demo ? (await fetch(await s.getDownloadURL(ref))).blob() : s.getBlob(ref, 2 * 1024 * 1024);
}

async function publicImage(path, blob) {
  const image = await decode(blob || await storedImage(path));
  try {
    let preview = await toBlob(draw(image, 480), 'image/webp', .82);
    if (preview.size > 260000) preview = await toBlob(draw(image, 240), 'image/png');
    if (preview.size > 260000) throw new Error('공개 미리보기의 용량이 너무 큽니다.');
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('공개 미리보기를 만들지 못했습니다.'));
      reader.readAsDataURL(preview);
    });
    return { path, contentType: preview.type, data };
  } finally { image.close?.(); }
}

async function save(group, draft) {
  const f = await fs(), source = f.doc(f.db, COLLECTION, 'private'), publication = f.doc(f.db, COLLECTION, 'public');
  const created = [], edited = { ...draft.fields }, replacementPreviews = {};
  try {
    for (const [key, file] of Object.entries(draft.files)) {
      edited[key] = file ? await upload(key, file) : '';
      if (file) created.push(edited[key]);
    }
    if (group[0] === 'images') {
      for (const key of IMAGE_KEYS) {
        if (edited[key] && draft.visible.has(key) && (draft.files[key] || !draft.initial.visible.includes(key))) {
          replacementPreviews[key] = await publicImage(edited[key], draft.files[key]);
        }
      }
    }
    const obsolete = await f.runTransaction(f.db, async tx => {
      const current = withPhone(model(await tx.get(source)) || draft.initial, model(await tx.get(f.doc(f.db, 'dealerProfiles', 'main')))), keys = group[2].map(field => field[0]);
      if (keys.some(key => current.fields[key] !== draft.initial.fields[key] ||
          current.visible.includes(key) !== draft.initial.visible.includes(key))) {
        throw new Error('다른 화면에서 이 분류를 저장했습니다. 변경 취소 후 최신 내용을 확인해 주세요.');
      }
      const images = IMAGE_KEYS.some(key => current.visible.includes(key)) ? model(await tx.get(publication))?.images || {} : {};
      const fields = { ...current.fields }, visible = new Set(current.visible), removed = [];
      for (const key of keys) {
        if (Object.hasOwn(draft.files, key) && fields[key] && fields[key] !== edited[key]) removed.push(fields[key]);
        if (has(edited[key])) fields[key] = edited[key]; else delete fields[key];
        if (has(edited[key]) && draft.visible.has(key)) visible.add(key); else visible.delete(key);
      }
      const updatedAt = f.serverTimestamp(), published = [...visible];
      const publicPreviews = Object.fromEntries(IMAGE_KEYS.filter(key => visible.has(key))
        .map(key => [key, replacementPreviews[key] || images[key]]));
      tx.set(source, { fields, visible: published, updatedAt });
      if (keys.includes('phone') && fields.phone) tx.set(f.doc(f.db, 'dealerProfiles', 'main'), { phone: fields.phone, updatedAt }, { merge: true });
      tx.set(publication, { fields: Object.fromEntries(published.map(key => [key, fields[key]])), images: publicPreviews, updatedAt });
      return removed;
    });
    clearCache();
    void removeImages(obsolete).catch(() => {});
  } catch (error) {
    // 커밋 응답이 유실된 경우에도 현재 참조된 이미지는 지우지 않는다.
    if (created.length) await f.getDoc(source).then(snap => {
      const current = Object.values(model(snap)?.fields || {});
      return removeImages(created.filter(path => !current.includes(path)));
    }).catch(() => {});
    throw error;
  }
}

const picture = (url, label) => url ? html`<img src="${url}" alt="${label}">` : html`<span>${label}</span>`;
const tile = (url, label, mascot = false) => html`<div class="rp__image${mascot ? ' rp__image--mascot' : ''}">${picture(url, label)}</div>`;

async function previews(fields, urls, alive) {
  const entries = await Promise.all(IMAGE_KEYS.map(async key => {
    if (!fields[key]) return [key, ''];
    try {
      const url = URL.createObjectURL(await storedImage(fields[key]));
      if (!alive()) { URL.revokeObjectURL(url); return [key, '']; }
      urls.add(url);
      return [key, url];
    } catch { return [key, '']; }
  }));
  return Object.fromEntries(entries);
}

function overview(box, data, images = {}, legacyPhoto = '') {
  const count = group => group[2].filter(([key]) => has(data.fields[key])).length;
  const total = GROUPS.reduce((n, group) => n + group[2].length, 0), done = GROUPS.reduce((n, group) => n + count(group), 0);
  set(box, html`${bar('대표 프로필', { back: '#/ops' })}<section class="pad rp">
    <div class="rp__hero">
      <div class="rp__images">${tile(images.photoPath || legacyPhoto, '대표 사진')}${tile(images.mascotPath || (data.seeded ? MASCOT : ''), '대표 캐릭터', true)}</div>
      <div><p class="rp__only">TESLA ONLY</p><h2>${data.fields.name || '대표 프로필'}</h2>
        ${data.fields.title ? html`<p class="muted">${data.fields.title}</p>` : ''}
        <p class="rp__progress">${done} / ${total}개 입력${data.seeded ? ' · 기존 정보 포함' : ''}</p></div>
    </div>
    <ul class="rp__groups">${GROUPS.map(group => {
      const [key, label, fields] = group, n = count(group);
      return html`<li><a href="${ROOT}/${key}"><b>${label}</b><span>${n === fields.length ? '입력 완료' : `${n} / ${fields.length}`}</span>${ic('chev')}</a></li>`;
    })}</ul>
  </section>`);
}

function fieldHtml([key, label, max, type], draft, images) {
  const value = draft.fields[key] ?? '', mascot = key === 'mascotPath';
  const hasImage = Object.hasOwn(draft.files, key) ? Boolean(draft.files[key]) : Boolean(value);
  return html`<fieldset class="rp__field" data-field="${key}"><legend>${label}</legend>
    ${type === 'image' ? html`<div class="rp__file">${tile(images[key], '미리보기', mascot)}
      <div><label class="f"><span>이미지 선택</span><input type="file" name="${key}" accept="${mascot ? 'image/png,image/webp' : 'image/*'}"></label>
        ${mascot ? html`<button class="btn btn--text" type="button" data-mascot>기존 캐릭터 사용</button>` : ''}
        <button class="btn btn--text" type="button" data-remove="${key}" ${hasImage ? '' : 'hidden'}>이미지 삭제</button></div></div>
      <p class="muted small">${mascot ? '투명 배경 PNG 또는 WebP' : 'JPG, PNG 또는 WebP'} · 최대 12MB</p>`
      : type === 'long' ? html`<textarea name="${key}" aria-label="${label}" maxlength="${max}" rows="3">${value}</textarea>`
        : type === 'number' ? html`<input type="number" name="${key}" aria-label="${label}" min="0" max="${max}" step="1" inputmode="numeric" value="${value}">`
          : html`<input type="${type || 'text'}" name="${key}" aria-label="${label}" maxlength="${max}" value="${value}">`}
    ${draft.aiOnly ? html`<p class="muted small">AI 전용</p>` : html`<label class="rp__visibility"><input type="checkbox" data-visible="${key}" ${draft.visible.has(key) ? 'checked' : ''}>고객 공개</label>`}
  </fieldset>`;
}

function editor(box, group, draft, id, images, alive, urls) {
  set(box, html`${bar(group[1], { back: ROOT })}<section class="pad rp"><form class="rp__form">
    ${draft.aiOnly ? html`<p class="muted small">관리자용 AI 문구 초안에 말투와 표현을 반영합니다.</p>` : ''}
    ${group[0] === 'basic' ? html`<p class="muted small">상담 전화번호는 고객 화면의 전화·문자 상담 버튼에 바로 쓰입니다. 바꾸면 모든 버튼이 함께 바뀝니다.</p>` : ''}
    ${group[2].map(field => fieldHtml(field, draft, images))}
    <p class="rp__status" role="status">${drafts.has(id) ? '저장 전 변경이 있습니다.' : ''}</p>
    <div class="rp__actions"><button class="btn" type="button" data-discard>변경 취소</button><button class="btn btn--main" type="submit">저장</button></div>
  </form></section>`);
  const form = $('form', box), status = $('.rp__status', form), submit = $('[type=submit]', form);
  const dirty = () => { drafts.set(id, draft); status.textContent = '저장 전 변경이 있습니다.'; };
  let preparing = false;
  function paint(field, blob) {
    const item = form.querySelector(`[data-field="${field}"]`), old = images[field];
    if (urls.delete(old)) URL.revokeObjectURL(old);
    const url = blob ? URL.createObjectURL(blob) : '';
    if (url) urls.add(url);
    images[field] = url;
    set($('.rp__image', item), picture(url, '미리보기'));
    $('[data-remove]', item).hidden = !blob;
  }
  async function prepare(field, load) {
    if (preparing || draft.pending) return;
    preparing = true; submit.disabled = true;
    try {
      const blob = await optimize(await load(), field === 'mascotPath');
      draft.files[field] = blob; drafts.set(id, draft);
      if (alive()) { paint(field, blob); dirty(); }
    } catch (error) { if (alive()) status.textContent = error.message || '이미지를 처리하지 못했습니다.'; }
    finally { preparing = false; submit.disabled = false; }
  }
  form.oninput = event => {
    const input = event.target;
    if (input.dataset.visible) {
      if (input.checked) draft.visible.add(input.dataset.visible); else draft.visible.delete(input.dataset.visible);
      dirty();
    } else if (input.name && input.type !== 'file') {
      draft.fields[input.name] = input.type === 'number' && input.value !== '' ? input.valueAsNumber : input.value;
      dirty();
    }
  };
  form.onchange = event => {
    const { target } = event;
    if (target.type !== 'file' || !target.files?.[0]) return;
    const file = target.files[0]; target.value = '';
    void prepare(target.name, () => file);
  };
  $('[data-mascot]', form)?.addEventListener('click', () => prepare('mascotPath', async () => {
    const response = await fetch(MASCOT);
    if (!response.ok) throw new Error('기존 캐릭터를 가져오지 못했습니다.');
    return response.blob();
  }));
  $$('[data-remove]', form).forEach(button => button.onclick = () => {
    if (preparing || draft.pending) return;
    const key = button.dataset.remove;
    draft.files[key] = null; draft.visible.delete(key);
    form.querySelector(`[data-visible="${key}"]`).checked = false;
    paint(key, null); dirty();
  });
  $('[data-discard]', form).onclick = async () => {
    if (preparing || draft.pending || (drafts.has(id) &&
        !await ask('저장 전 변경을 취소할까요?', '마지막으로 저장한 내용이 표시됩니다.', '변경 취소'))) return;
    drafts.delete(id); clearCache(); if (alive()) location.hash = ROOT;
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (preparing || draft.pending) return;
    for (const [key, , , type] of group[2]) {
      if (typeof draft.fields[key] === 'string') draft.fields[key] = draft.fields[key].trim();
      if (key === 'phone' && !/^0\d{8,11}$/.test(String(draft.fields.phone || '').replace(/\D/g, ''))) {
        status.textContent = '상담 전화번호를 확인해 주세요. 고객 전화·문자 버튼에 쓰는 번호입니다.'; return;
      }
      if (type === 'url' && draft.fields[key] && !https(draft.fields[key])) {
        status.textContent = 'SNS 주소는 https://로 시작하는 링크로 입력해 주세요.'; return;
      }
    }
    const controls = $$('input,textarea,button', form);
    controls.forEach(control => { control.disabled = true; });
    status.textContent = '저장 중…';
    draft.pending = save(group, draft).then(() => drafts.delete(id));
    drafts.set(id, draft);
    try {
      await draft.pending;
      if (alive()) { toast('대표 프로필을 저장했습니다.'); location.hash = ROOT; }
    } catch (error) {
      if (alive()) status.textContent = error.code ? '저장하지 못했습니다. 권한과 연결 상태를 확인해 주세요.' : error.message;
    } finally { draft.pending = null; controls.forEach(control => { control.disabled = false; }); }
  };
}

export async function profile(box, { parts, me, alive }) {
  const group = GROUPS.find(([key]) => key === parts[2]), id = me.uid + '/' + (group?.[0] || '');
  await drafts.get(id)?.pending?.catch(() => {});
  const data = await read();
  if (!alive()) return;
  const urls = new Set(), dispose = () => { for (const url of urls) URL.revokeObjectURL(url); urls.clear(); };
  if (!group) {
    overview(box, data);
    const [images, legacy] = await Promise.all([previews(data.fields, urls, alive), data.seeded ? dealerWithUrl().catch(() => null) : null]);
    if (alive()) overview(box, data, images, legacy?.photoUrl); else dispose();
    return dispose;
  }
  const draft = drafts.get(id) || { initial: data, fields: { ...data.fields }, visible: new Set(data.visible), files: {}, aiOnly: group[0] === 'persona' };
  const images = group[0] === 'images' ? await previews(data.fields, urls, alive) : {};
  if (!alive()) { dispose(); return; }
  for (const [key, blob] of Object.entries(draft.files)) {
    images[key] = blob ? URL.createObjectURL(blob) : '';
    if (blob) urls.add(images[key]);
  }
  editor(box, group, draft, id, images, alive, urls);
  return dispose;
}
