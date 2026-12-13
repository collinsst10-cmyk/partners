// 검색엔진용 차량 정보: 제목·설명·대표 주소(canonical)와 구조화 데이터(schema.org Car). 확인된 값만 넣는다
import { firebaseConfig } from '../config.js';
import { fullName } from './model.js';

const meta = (sel, make) => document.head.querySelector(sel) || document.head.appendChild(make());
const num = n => Math.round(n).toLocaleString('ko-KR');
export function carSeo(v, id, brand = 'PARTNERS') {
  if (!v || !id) return;
  const url = `${location.origin}${location.pathname}?id=${id}`, name = fullName(v);
  const desc = [v.year && `${v.year}년식`, v.km >= 0 && `${num(v.km)}km`, v.price > 0 && `${num(v.price)}만원`, v.ev?.soh != null && `배터리 SOH ${v.ev.soh}%`, v.ev?.range > 0 && `완충 ${num(v.ev.range)}km`, v.condition?.accident?.v === 'none' && '무사고']
    .filter(Boolean).join(' · ');
  meta('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' })).content = `${name} ${desc}. ${brand} 테슬라 중고차.`.slice(0, 160);
  meta('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })).href = url;
  const img = v.cover?.mid && firebaseConfig.storageBucket ? `https://firebasestorage.googleapis.com/v0/b/${firebaseConfig.storageBucket}/o/${encodeURIComponent(`vehicles/${id}/${v.cover.mid}_m.jpg`)}?alt=media` : undefined;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Car', name, url, brand: { '@type': 'Brand', name: 'Tesla' }, model: v.model, ...(img ? { image: img } : {}),
    ...(v.year ? { vehicleModelDate: String(v.year) } : {}), ...(v.km >= 0 ? { mileageFromOdometer: { '@type': 'QuantitativeValue', value: v.km, unitCode: 'KMT' } } : {}),
    fuelType: 'Electric', itemCondition: 'https://schema.org/UsedCondition', description: desc,
    ...(v.price > 0 ? { offers: { '@type': 'Offer', price: v.price * 10000, priceCurrency: 'KRW', url,
      availability: v.status === 'sold' ? 'https://schema.org/SoldOut' : v.status === 'contract' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
      seller: { '@type': 'AutoDealer', name: brand } } } : {}),
  };
  meta('script[data-ld="car"]', () => { const s = document.createElement('script'); s.type = 'application/ld+json'; s.dataset.ld = 'car'; return s; }).textContent = JSON.stringify(ld).replace(/</g, '\\u003c');
}
