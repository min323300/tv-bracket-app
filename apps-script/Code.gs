/**
 * TV 브라켓 견적 앱 ↔ 구글 시트 연결 스크립트
 *
 * 사용법 (자세한 내용은 README.md 참고)
 * 1) 구글 시트를 새로 만들고 [확장 프로그램] → [Apps Script] 를 엽니다.
 * 2) 이 파일 내용을 전부 붙여넣고 저장합니다.
 * 3) 아래 SECRET_TOKEN 을 나만 아는 긴 문자열로 바꿉니다. (앱 설정의 "비밀 키"와 같아야 함)
 * 4) [배포] → [새 배포] → 유형: 웹 앱, 실행 계정: 나, 액세스 권한: 모든 사용자 → 배포
 * 5) 나온 웹 앱 URL 을 앱 [설정] → [구글 시트 연결] 에 붙여넣습니다.
 *
 * ※ 이 파일은 GitHub 저장소에도 들어 있지만, 실제 비밀 키는 구글 쪽에만 입력하세요.
 */
const SECRET_TOKEN = '여기에-나만-아는-비밀키-입력';

const SHEETS = {
  quotes: {
    name: '견적',
    head: ['견적번호', '작성일', '상태', '고객명', '연락처', '주소', 'TV크기', '모델명', '벽체', '공법', '방문일', '방문시간', '시공완료일', '총액', '특이사항', '소개업체', '소개비', '소개비정산', '수정시각'],
    row: q => q.deleted ? ['', '', '삭제됨', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', q.updatedAt] : [
      q.no, q.date, q.status, (q.customer || {}).name, (q.customer || {}).phone ? "'" + q.customer.phone : '', (q.customer || {}).address,
      (q.calc || {}).sizeLabel, q.tvModel, (q.calc || {}).wallName, q.method === 'nodrill' ? '무타공' : '타공',
      q.visitDate, q.visitTime, q.doneDate || '', q.total, q.conditions,
      q.partnerId ? q.partnerName || '' : (q.refCode ? '코드 ' + q.refCode : ''),
      q.partnerId ? Number(q.refFee) || 0 : '',
      q.partnerId ? (q.status !== '시공완료' ? '시공 전' : q.refPaid ? '정산완료 ' + (q.refPaidDate || '') : '미정산') : '',
      q.updatedAt]
  },
  ledger: {
    name: '브라켓매입판매',
    head: ['날짜', '구분', '신품/중고', '품목', '거래처', '수량', '단가', '금액', '메모', '수정시각'],
    row: x => x.deleted ? ['', '삭제됨', '', '', '', '', '', '', '', x.updatedAt] : [
      x.date, x.kind === 'buy' ? '매입' : '판매', x.grade === 'new' ? '신품' : '중고', x.item, x.party, x.qty, x.unit,
      (Number(x.qty) || 0) * (Number(x.unit) || 0), x.memo, x.updatedAt]
  },
  expenses: {
    name: '경비',
    head: ['날짜', '분류', '금액', '내용', '수정시각'],
    row: x => x.deleted ? ['', '삭제됨', '', '', x.updatedAt] : [x.date, x.category, x.amount, x.memo, x.updatedAt]
  }
};
const META_SHEET = '_앱설정';
const INQUIRY_SHEET = '문의접수'; // 문의 페이지(소개업체 링크 포함)로 들어온 문의 – inquiry-telegram.gs 가 기록
const CHUNK = 40000; // 셀 하나에 5만 자까지만 들어가므로 나눠서 저장

function doGet() {
  return json({ ok: true, msg: 'TV 브라켓 앱 연결용 스크립트입니다.' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    if (!SECRET_TOKEN || req.token !== SECRET_TOKEN) return json({ ok: false, error: '비밀 키가 맞지 않습니다' });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (req.action === 'ping') return json({ ok: true, name: ss.getName() });
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (req.action === 'pull') return json({ ok: true, data: pull(ss) });
      if (req.action === 'push') { push(ss, req.data || {}); return json({ ok: true }); }
    } finally { lock.releaseLock(); }
    return json({ ok: false, error: '알 수 없는 요청' });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheetOf(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

/* 각 시트: 사람이 보는 열 + 마지막 열에 원본 데이터(JSON) */
function push(ss, data) {
  Object.keys(SHEETS).forEach(kind => {
    const def = SHEETS[kind];
    const list = (data[kind] || []).slice().sort((a, b) => (a.deleted ? 1 : 0) - (b.deleted ? 1 : 0) || String(a.date || '').localeCompare(String(b.date || '')));
    const sh = sheetOf(ss, def.name);
    sh.clearContents();
    const rows = [def.head.concat(['_data'])].concat(list.map(r => def.row(r).map(v => v == null ? '' : v).concat([JSON.stringify(r)])));
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground('#fff4ec');
    sh.hideColumns(rows[0].length);
  });
  const meta = JSON.stringify({ settings: data.settings || null, settingsAt: data.settingsAt || '', seq: data.seq || {} });
  const ms = sheetOf(ss, META_SHEET);
  ms.clearContents();
  const parts = [];
  for (let i = 0; i < meta.length; i += CHUNK) parts.push([meta.slice(i, i + CHUNK)]);
  ms.getRange(1, 1, parts.length, 1).setValues(parts);
  ms.hideSheet();
}

function pull(ss) {
  const out = {};
  Object.keys(SHEETS).forEach(kind => {
    const sh = ss.getSheetByName(SHEETS[kind].name);
    out[kind] = [];
    if (!sh || sh.getLastRow() < 2) return;
    const col = SHEETS[kind].head.length + 1;
    sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues().forEach(r => {
      if (!r[0]) return;
      try { out[kind].push(JSON.parse(r[0])); } catch (e) { /* 손상된 행 건너뜀 */ }
    });
  });
  out.inquiries = readInquiries(ss);
  const ms = ss.getSheetByName(META_SHEET);
  if (ms && ms.getLastRow() > 0) {
    try {
      const meta = JSON.parse(ms.getRange(1, 1, ms.getLastRow(), 1).getValues().map(r => r[0]).join(''));
      out.settings = meta.settings; out.settingsAt = meta.settingsAt; out.seq = meta.seq;
    } catch (e) { /* 무시 */ }
  }
  return out;
}

/* 문의접수 시트의 최근 60일 문의 → 앱이 고객 목록으로 가져감 (한 번 가져간 문의는 앱이 기억) */
function readInquiries(ss) {
  const sh = ss.getSheetByName(INQUIRY_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const head = vals.shift().map(String);
  const col = name => head.indexOf(name);
  const keys = { id: '문의ID', at: '접수시각', ref: '소개코드', refName: '소개업체(고객 입력)', name: '이름', phone: '연락처', address: '주소',
    model: '모델명', size: 'TV크기', bracket: '브라켓', wall: '벽', date: '희망날짜', time: '희망시간', memo: '요청사항', photos: '사진' };
  const since = Date.now() - 60 * 86400000;
  return vals.slice(-300).map(r => {
    const o = {};
    Object.keys(keys).forEach(k => { const i = col(keys[k]); o[k] = i < 0 ? '' : r[i]; });
    o.at = o.at instanceof Date ? o.at.toISOString() : String(o.at || '');
    o.phone = String(o.phone || '').replace(/^'/, '');
    return o;
  }).filter(o => o.id && (!o.at || new Date(o.at).getTime() >= since || isNaN(new Date(o.at).getTime())));
}
