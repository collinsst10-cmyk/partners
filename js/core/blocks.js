// 콘텐츠 조각: 유튜브, 후기, 글
import { html } from './util.js';
import { ytId } from './public-api.js';
export const paras = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<p>${s}</p>`);
// 영상은 눌렀을 때 유튜브로 이동한다. 재생기를 미리 불러오지 않아 빠르다
export const video = c => { const id = ytId(c.url); return id ? html`<a class="vid" href="https://www.youtube.com/watch?v=${id}" data-video="${id}" target="_blank" rel="noopener"><span class="vid__img"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360"><i aria-hidden="true"></i></span><b>${c.title}</b>${c.body ? html`<small>${c.body}</small>` : ''}</a>` : ''; };
export const review = c => html`<article class="rev">${c.photoUrl ? html`<img src="${c.photoUrl}" alt="" loading="lazy">` : ''}<div><h3>${c.title}</h3><p class="rev__m">${[c.vehicleName, c.author, c.date].filter(Boolean).join(', ')}</p><div class="rev__b">${paras(c.body)}</div></div></article>`;
export const article = c => html`<details class="art" id="c-${c.id}"><summary>${c.title}</summary><div class="art__b">${c.photoUrl ? html`<img src="${c.photoUrl}" alt="" loading="lazy">` : ''}${paras(c.body)}${ytId(c.url) ? video({ ...c, title: '영상으로 보기', body: '' }) : ''}${c.basis ? html`<p class="fine">${c.basis}</p>` : ''}</div></details>`;
