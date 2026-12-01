// 사이트 정보: 실제 정보로 바꿔주세요
const SITE = {
  phone: '준비 중',
  hours: '준비 중',
  address: '준비 중',
};

// 예시 매물입니다.
// price: 만원, soh: 배터리 잔존 용량(%), photo: 'images/파일명.jpg'을 넣으면 일러스트 대신 실제 사진이 나옵니다.
const CARS = [
  { id: 1, model: 'Model 3', trim: 'Long Range AWD', year: 2024, month: 5, km: 18400, price: 4390, soh: 97, hw: 'HW4', option: '', color: 'silver', colorName: '퀵실버', photo: '', added: '2026-11-28' },
  { id: 2, model: 'Model Y', trim: 'Long Range AWD', year: 2023, month: 3, km: 41200, price: 4680, soh: 94, hw: 'HW3', option: 'EAP', color: 'white', colorName: '펄 화이트', photo: '', added: '2026-11-27' },
  { id: 3, model: 'Model S', trim: 'Plaid', year: 2023, month: 8, km: 27900, price: 8950, soh: 95, hw: 'HW4', option: 'FSD', color: 'red', colorName: '울트라 레드', photo: '', added: '2026-11-30' },
  { id: 4, model: 'Model X', trim: 'AWD', year: 2023, month: 11, km: 33600, price: 9480, soh: 94, hw: 'HW4', option: '', color: 'black', colorName: '솔리드 블랙', photo: '', added: '2026-11-25' },
  { id: 5, model: 'Model 3', trim: 'Standard Range Plus', year: 2021, month: 6, km: 72300, price: 2690, soh: 89, hw: 'HW3', option: '', color: 'white', colorName: '펄 화이트', photo: '', added: '2026-11-22' },
  { id: 6, model: 'Model Y', trim: 'RWD', year: 2024, month: 1, km: 22800, price: 3890, soh: 96, hw: 'HW3', option: '', color: 'blue', colorName: '딥 블루', photo: '', added: '2026-11-29' },
  { id: 7, model: 'Model 3', trim: 'Performance', year: 2022, month: 9, km: 48700, price: 3980, soh: 92, hw: 'HW3', option: 'EAP', color: 'red', colorName: '레드 멀티코트', photo: '', added: '2026-11-20' },
  { id: 8, model: 'Model Y', trim: 'Performance', year: 2022, month: 4, km: 58100, price: 4250, soh: 91, hw: 'HW3', option: 'FSD', color: 'black', colorName: '솔리드 블랙', photo: '', added: '2026-11-18' },
  { id: 9, model: 'Model S', trim: 'Long Range', year: 2021, month: 12, km: 64500, price: 6390, soh: 91, hw: 'HW3', option: '', color: 'silver', colorName: '미드나이트 실버', photo: '', added: '2026-11-16' },
];
