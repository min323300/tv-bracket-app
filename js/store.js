/* 데이터 저장소: 브라우저(localStorage)에 저장, 구글 시트와 동기화 */
const STORE_KEY = 'tvb.data.v1';
const STATUSES = ['상담중', '견적발송', '예약완료', '시공완료', '취소'];
const EXPENSE_CATS = ['광고비', '출장경비', '자재비', '기타'];

/* 예전 기본 업체명이 남아 있으면 실제 업체명으로 바꿈 (사용자 확정: 비에스컴퍼니TV설치) */
function fixCompanyName(d) {
  if (d.settings?.company?.name === '우리동네 TV설치') {
    d.settings.company.name = '비에스컴퍼니TV설치';
    d.meta.settingsAt = new Date().toISOString();
    d.meta.dirty = true;
  }
}

function defaultSettings() {
  return {
    company: { name: '비에스컴퍼니TV설치', phone: '010-0000-0000', address: '', bizNo: '', logo: '' },
    sizes: [
      { id: 's43', label: '43인치 이하', price: 39000 },
      { id: 's55', label: '44~55인치', price: 49000 },
      { id: 's65', label: '56~65인치', price: 59000 },
      { id: 's75', label: '66~75인치', price: 79000 },
      { id: 's85', label: '76~85인치', price: 99000 },
      { id: 's86', label: '86인치 이상', price: null }
    ],
    walls: [
      { id: 'concrete', name: '콘크리트', price: 0 },
      { id: 'partition', name: '가벽', price: 20000 },
      { id: 'gypsum', name: '석고보드', price: 20000 }
    ],
    noDrillPrice: 200000, // 무타공 설치비 시작 가격 (기본 설치비 대신 적용)
    extras: [
      { id: 'cable', name: '전선 정리', price: 10000 },
      { id: 'settop', name: '셋톱박스 숨김 설치', price: 10000 },
      { id: 'router', name: '공유기 숨김 설치', price: 10000 }
    ],
    curtainPrice: 20000, // 커튼·블라인드: TV 설치와 함께할 때 창문 1개당, TV 없이 갈 때 추가 창문 1개당
    hangPrice: 20000, // 기타 벽걸이(선반·거울·액자 등) 1개당
    curtainVisitPrice: 50000, // TV 없이 커튼·기타 벽걸이만 방문할 때 기본 금액 (1개 포함, 한 번만)
    vatMode: 'none', // none: 부가세 없음 / included: 금액에 포함 / add: 10% 별도 추가
    validDays: 14,
    footerNote: '· 본 견적은 발행일로부터 14일간 유효합니다.\n· 현장 벽체 상태에 따라 보강 공사가 필요한 경우 별도 견적이 적용될 수 있습니다.\n· 설치 후 1년간 브라켓 처짐·이탈 무상 A/S',
    defaultConditions: '',
    // 당근 빠른 답장 문구 (설정에서 수정)
    qrPriceNote: '출장비 포함 가격이에요.',
    qrClosing: '편하신 날짜·시간 알려주시면 바로 예약 도와드릴게요 😊',
    qrDetailNote: '※ 출장비 포함 · 벽 상태에 따라 보강이 필요하면 미리 안내드려요.',
    workers: ['본인'], // 시공자 (직원·하청 업체 추가)
    sources: ['당근', '네이버', '이삿짐센터', '유통업체', '지인 소개', '기타'], // 고객 유입 경로
    partners: [], // 소개업체(제휴): { id, name, code, fee, phone, source, memo }
    refFee: 10000, // 새 소개업체의 기본 소개비 (시공 완료 1건당)
    alarm: { orangeHours: 3, redMinutes: 60, on: true },
    sheet: { url: '', token: '', auto: true }
  };
}

function emptyData() {
  return { settings: defaultSettings(), quotes: [], ledger: [], expenses: [], meta: { seq: {}, lastSync: null, dirty: false } };
}

const Store = {
  data: null,

  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { d = null; }
    this.data = this.normalize(d || emptyData());
    return this.data;
  },

  normalize(d) {
    const base = emptyData();
    d.settings = Object.assign(base.settings, d.settings || {});
    d.settings.company = Object.assign(defaultSettings().company, d.settings.company || {});
    d.settings.sheet = Object.assign(defaultSettings().sheet, d.settings.sheet || {});
    d.quotes = Array.isArray(d.quotes) ? d.quotes : [];
    d.ledger = Array.isArray(d.ledger) ? d.ledger : [];
    d.expenses = Array.isArray(d.expenses) ? d.expenses : [];
    d.meta = Object.assign(base.meta, d.meta || {});
    fixCompanyName(d);
    if (d.settings.noDrillPrice === 30000) d.settings.noDrillPrice = 200000; // 예전 임시값 교체
    if (!Array.isArray(d.settings.workers)) d.settings.workers = defaultSettings().workers;
    if (!Array.isArray(d.settings.sources)) d.settings.sources = defaultSettings().sources;
    if (!Array.isArray(d.settings.partners)) d.settings.partners = [];
    if (d.settings.refFee == null) d.settings.refFee = 10000;
    d.settings.alarm = Object.assign(defaultSettings().alarm, d.settings.alarm || {});
    if (!d.meta.wallPrice2) { // 가벽·석고보드 10,000 → 20,000 (사용자 요청, 1회만)
      d.settings.walls.forEach(w => { if ((w.id === 'partition' || w.id === 'gypsum') && w.price === 10000) w.price = 20000; });
      d.meta.wallPrice2 = true;
    }
    return d;
  },

  save(markDirty = true) {
    if (markDirty) this.data.meta.dirty = true;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
    } catch (e) {
      toast('저장 공간이 부족합니다. 로고 크기를 줄이거나 백업 후 정리해 주세요.');
      throw e;
    }
    if (markDirty && typeof Sync !== 'undefined') Sync.schedule();
  },

  get settings() { return this.data.settings; },

  /* ----- 공통 레코드 처리 (삭제는 표시만 해서 다른 기기와 동기화) ----- */
  list(kind) { return this.data[kind].filter(r => !r.deleted); },
  get(kind, id) { return this.data[kind].find(r => r.id === id && !r.deleted); },
  upsert(kind, rec) {
    rec.updatedAt = new Date().toISOString();
    if (!rec.id) { rec.id = uid(); rec.createdAt = rec.updatedAt; }
    const i = this.data[kind].findIndex(r => r.id === rec.id);
    if (i >= 0) this.data[kind][i] = rec; else this.data[kind].push(rec);
    this.save();
    return rec;
  },
  remove(kind, id) {
    const r = this.data[kind].find(x => x.id === id);
    if (!r) return;
    Object.keys(r).forEach(k => { if (!['id', 'createdAt'].includes(k)) delete r[k]; });
    r.deleted = true;
    r.updatedAt = new Date().toISOString();
    this.save();
  },

  /* 견적서 번호: YYMMDD-001 (날짜별 순번) */
  nextQuoteNo(dateStr) {
    const key = dateStr.replace(/-/g, '').slice(2);
    const used = this.data.quotes.filter(q => q.no && q.no.startsWith(key + '-')).map(q => Number(q.no.split('-')[1]) || 0);
    const n = Math.max(this.data.meta.seq[key] || 0, ...used, 0) + 1;
    this.data.meta.seq[key] = n;
    return `${key}-${String(n).padStart(3, '0')}`;
  },

  /* 브라켓 재고 = 매입 - 판매 - 시공완료 건에서 사용 */
  stock() {
    const s = { new: 0, used: 0 };
    this.list('ledger').forEach(r => {
      const q = num(r.qty);
      if (r.kind === 'buy') s[r.grade] += q;
      else if (r.kind === 'sell') s[r.grade] -= q;
    });
    this.list('quotes').forEach(q => {
      if (q.status === '시공완료' && (q.bracketSource === 'new' || q.bracketSource === 'used')) s[q.bracketSource] -= 1;
    });
    return s;
  },

  /* 매입 단가 평균 (원가 계산용) */
  avgCost(grade) {
    const buys = this.list('ledger').filter(r => r.kind === 'buy' && r.grade === grade);
    const qty = buys.reduce((a, r) => a + num(r.qty), 0);
    const amt = buys.reduce((a, r) => a + num(r.qty) * num(r.unit), 0);
    return qty ? Math.round(amt / qty) : 0;
  }
};

/* ----- 견적 금액 계산 ----- */
function newQuote() {
  const s = Store.settings;
  return {
    id: '', no: '', date: ymd(), status: '상담중',
    customer: { name: '', phone: '', address: '' },
    sizeId: 's55', customBase: 0, tvModel: '',
    wallId: 'concrete', method: 'drill', noDrillAmount: 0,
    reinforce: false, reinforceAmount: 0,
    qty: {},
    job: 'tv', // 'curtain': TV 없이 커튼·기타 벽걸이만 방문
    windows: 0, hangs: 0, // TV 없이 갈 때 창문 수, 기타 벽걸이 수
    curtainAdd: 0, hangAdd: 0, // TV 설치와 함께할 때 창문 수, 기타 벽걸이 수
    bracket: 0, bracketSource: '', removal: 0, travel: 0,
    custom: [], discount: 0, source: '',
    visitDate: '', visitTime: '',
    conditions: s.defaultConditions || '', memo: ''
  };
}

/* TV 없이 커튼·블라인드나 기타 벽걸이(선반·거울 등)만 하는 견적인지 */
function isNoTv(q) { return q.job === 'curtain'; }
/* 그런 견적의 작업 이름과 개수: "커튼·기타 벽걸이", "창문 2개 · 벽걸이 1개" */
function noTvName(q) {
  if (num(q.windows)) return num(q.hangs) ? '커튼·기타 벽걸이' : '커튼·블라인드';
  return '기타 벽걸이';
}
function noTvCount(q) {
  return [num(q.windows) && `창문 ${num(q.windows)}개`, num(q.hangs) && `벽걸이 ${num(q.hangs)}개`].filter(Boolean).join(' · ') || '별도 견적';
}

function calcQuote(q, s = Store.settings) {
  const lines = [];
  const noTv = isNoTv(q);
  const addLine = (name, qty, unit) => { if (qty > 0) lines.push({ name, qty, unit: num(unit), amount: qty * num(unit) }); };
  const size = s.sizes.find(x => x.id === q.sizeId) || s.sizes[0];
  const wall = s.walls.find(w => w.id === q.wallId);
  if (noTv) {
    // TV 없이 방문: TV 설치비·벽체·브라켓 없이 기본 금액(1개 포함)은 한 번만, 나머지는 개당 금액
    const w = num(q.windows), h = num(q.hangs);
    if (w) {
      addLine('커튼·블라인드 설치 (창문 1개 포함)', 1, s.curtainVisitPrice);
      addLine('창문 추가', w - 1, s.curtainPrice);
      addLine('기타 벽걸이 설치 (선반·거울·액자 등)', h, s.hangPrice);
    } else if (h) {
      addLine('기타 벽걸이 설치 (1개 포함)', 1, s.curtainVisitPrice);
      addLine('벽걸이 추가', h - 1, s.hangPrice);
    }
  } else if (q.method === 'nodrill') {
    // 무타공: 기본 설치비 대신 무타공 설치비(시작 가격부터, 견적마다 조정 가능). 타공비 없음.
    const nd = num(q.noDrillAmount) || num(s.noDrillPrice);
    lines.push({ name: `무타공 설치비 (${size.label})`, qty: 1, unit: nd, amount: nd });
  } else {
    const base = size.price == null ? num(q.customBase) : num(size.price);
    lines.push({ name: `기본 설치비 (${size.label}${size.price == null ? ', 별도견적' : ''})`, qty: 1, unit: base, amount: base });
    // 벽체 추가비는 한 가지만 선택되므로 가벽·석고보드 중복 부과가 생기지 않습니다.
    if (wall) {
      lines.push({ name: `${wall.name} 타공${num(wall.price) ? '' : ' (기본 포함)'}`, qty: 1, unit: num(wall.price), amount: num(wall.price), hideZero: true });
    }
  }
  if (!noTv && q.reinforce && num(q.reinforceAmount)) lines.push({ name: '벽체 보강 (별도견적)', qty: 1, unit: num(q.reinforceAmount), amount: num(q.reinforceAmount) });

  if (!noTv) s.extras.forEach(x => {
    const n = num(q.qty?.[x.id]);
    if (n > 0) lines.push({ name: x.name, qty: n, unit: num(x.price), amount: n * num(x.price) });
  });
  if (!noTv) {
    addLine('커튼·블라인드 설치 (창문)', num(q.curtainAdd), s.curtainPrice);
    addLine('기타 벽걸이 설치 (선반·거울·액자 등)', num(q.hangAdd), s.hangPrice);
  }
  if (!noTv && num(q.bracket)) lines.push({ name: '브라켓', qty: 1, unit: num(q.bracket), amount: num(q.bracket) });
  if (!noTv && num(q.removal)) lines.push({ name: '기존 TV 철거', qty: 1, unit: num(q.removal), amount: num(q.removal) });
  if (num(q.travel)) lines.push({ name: '출장비', qty: 1, unit: num(q.travel), amount: num(q.travel) });
  (q.custom || []).forEach(c => {
    if (c.name || num(c.amount)) lines.push({ name: c.name || '기타', qty: 1, unit: num(c.amount), amount: num(c.amount) });
  });

  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const discount = Math.min(num(q.discount), subtotal);
  const net = subtotal - discount;
  let supply = net, vat = 0, total = net;
  if (s.vatMode === 'included') { supply = Math.round(net / 1.1); vat = net - supply; }
  else if (s.vatMode === 'add') { vat = Math.round(net * 0.1); total = net + vat; }
  return { lines, subtotal, discount, net, supply, vat, total, sizeLabel: noTv ? noTvName(q) : size.label, wallName: noTv ? '' : wall?.name || '' };
}
