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
const INBOX_SHEET = '앱으로가져오기'; // 여기에 적은 줄은 앱을 열 때 앱 안으로 들어감 (매출·경비·매입·판매)
const INBOX_HEAD = ['종류', '날짜', '금액', '내용', '분류', '신품/중고', '수량', '고객·거래처', '연락처', '주소', '메모', '처리', 'ID'];
const INBOX_KINDS = ['매출', '경비', '매입', '판매'];
const CHUNK = 40000; // 셀 하나에 5만 자까지만 들어가므로 나눠서 저장

/* GET: 소개업체 실적 확인 페이지(partner/?k=업체키)가 읽어 가는 업체별 실적. 업체마다 추측할 수 없는 키로만 열림 */
function doGet(e) {
  const k = String((e && e.parameter && e.parameter.k) || '').replace(/[^A-Za-z0-9]/g, '');
  if (!k) return json({ ok: true, msg: 'TV 브라켓 앱 연결용 스크립트입니다.' });
  try {
    // 앱이 동기화할 때 미리 만들어 둔 결과를 먼저 사용 (시트를 읽지 않아 빠름)
    const saved = k.length >= 12 ? PropertiesService.getScriptProperties().getProperty('pr_' + k) : null;
    if (saved) return ContentService.createTextOutput(saved).setMimeType(ContentService.MimeType.JSON);
    return json(partnerReport(SpreadsheetApp.getActiveSpreadsheet(), k));
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function readMeta(ss) {
  const ms = ss.getSheetByName(META_SHEET);
  if (!ms || ms.getLastRow() < 1) return {};
  try { return JSON.parse(ms.getRange(1, 1, ms.getLastRow(), 1).getValues().map(r => r[0]).join('')); } catch (e) { return {}; }
}

/* 업체에게 보여 줄 내용만 골라서 보냄: 고객 연락처·주소는 빼고 이름은 성만 */
function partnerReport(ss, key) {
  if (key.length < 12) return { ok: false, error: 'not_found' };
  const meta = readMeta(ss), settings = meta.settings || {};
  const p = (settings.partners || []).filter(x => x.viewKey === key)[0];
  if (!p) return { ok: false, error: 'not_found' };
  const sh = ss.getSheetByName(SHEETS.quotes.name);
  const all = [];
  if (sh && sh.getLastRow() > 1) {
    const col = SHEETS.quotes.head.length + 1;
    sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues().forEach(r => {
      if (!r[0]) return;
      try { all.push(JSON.parse(r[0])); } catch (e) { /* 건너뜀 */ }
    });
  }
  return buildReport(settings, p, all, meta.pushedAt || '');
}

/* 앱이 동기화(push)할 때 업체별 실적을 미리 만들어 저장 → 업체 페이지가 빨리 열림 */
function savePartnerReports(data, pushedAt) {
  const settings = data.settings || {};
  const props = PropertiesService.getScriptProperties();
  const keep = {};
  (settings.partners || []).forEach(p => {
    if (!p.viewKey || p.viewKey.length < 12) return;
    const txt = JSON.stringify(buildReport(settings, p, data.quotes || [], pushedAt));
    if (txt.length < 8500) keep['pr_' + p.viewKey] = txt; // 저장 칸 한도(9KB)를 넘으면 시트에서 직접 읽음
  });
  Object.keys(props.getProperties()).forEach(k => { if (k.indexOf('pr_') === 0 && !keep[k]) props.deleteProperty(k); });
  if (Object.keys(keep).length) props.setProperties(keep);
}

function buildReport(settings, p, allQuotes, updatedAt) {
  const qs = allQuotes.filter(q => q && !q.deleted && q.partnerId === p.id);
  const mask = n => {
    n = String(n || '').trim();
    if (!/^[가-힣]/.test(n)) return '고객';
    return n.charAt(0) + (n.length === 2 ? '*' : '**');
  };
  const items = qs.map(q => {
    const done = q.status === '시공완료';
    return {
      date: done ? (q.doneDate || q.visitDate || q.date || '') : (q.visitDate || q.date || ''),
      name: mask((q.customer || {}).name),
      size: (q.calc || {}).sizeLabel && q.calc.sizeLabel !== '크기 미정' ? q.calc.sizeLabel : '',
      status: q.status === '취소' ? '취소' : done ? '시공완료' : (q.visitDate ? '예약' : '접수'),
      fee: done ? Number(q.refFee) || 0 : 0,
      paid: done && !!q.refPaid, paidDate: done && q.refPaid ? (q.refPaidDate || '') : ''
    };
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const done = items.filter(x => x.status === '시공완료');
  const co = settings.company || {};
  return {
    ok: true, v: 2,
    company: { name: co.name || '', phone: co.phone || '', address: co.address || '', bizNo: co.bizNo || '' },
    partner: { name: p.name, code: p.code, fee: Number(p.fee) || 0, bank: p.bank || '', account: p.account || '', holder: p.holder || '' },
    summary: {
      count: items.filter(x => x.status !== '취소').length, done: done.length,
      fee: done.reduce((a, x) => a + x.fee, 0),
      paid: done.filter(x => x.paid).reduce((a, x) => a + x.fee, 0),
      unpaid: done.filter(x => !x.paid).reduce((a, x) => a + x.fee, 0)
    },
    items: items,
    updatedAt: updatedAt
  };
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
      if (req.action === 'push') { push(ss, req.data || {}); markInbox(ss, (req.data || {}).inboxDone); return json({ ok: true }); }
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
  const pushedAt = new Date().toISOString();
  const meta = JSON.stringify({ settings: data.settings || null, settingsAt: data.settingsAt || '', seq: data.seq || {}, pushedAt: pushedAt });
  const ms = sheetOf(ss, META_SHEET);
  ms.clearContents();
  const parts = [];
  for (let i = 0; i < meta.length; i += CHUNK) parts.push([meta.slice(i, i + CHUNK)]);
  ms.getRange(1, 1, parts.length, 1).setValues(parts);
  ms.hideSheet();
  try { savePartnerReports(data, pushedAt); } catch (e) { /* 실패해도 동기화는 계속 */ }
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
  out.inbox = readInbox(ss);
  const meta = readMeta(ss);
  if (meta.settings) { out.settings = meta.settings; out.settingsAt = meta.settingsAt; out.seq = meta.seq; }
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

/* ----- 앱으로가져오기 탭 -----
   시트(또는 Claude)가 이 탭에 한 줄을 적어 두면, 앱이 동기화할 때 그 줄을 매출·경비·브라켓 매입/판매로 가져갑니다.
   가져간 줄은 '처리' 칸에 ✓ 표시가 붙고 다시 가져가지 않습니다. */
function inboxSheet(ss) {
  let sh = ss.getSheetByName(INBOX_SHEET);
  if (sh) return sh;
  sh = ss.insertSheet(INBOX_SHEET);
  sh.getRange(1, 1, 1, INBOX_HEAD.length).setValues([INBOX_HEAD]).setFontWeight('bold').setBackground('#fff4ec');
  sh.setFrozenRows(1);
  sh.getRange('A2:A1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(INBOX_KINDS, true).build());
  sh.getRange('F2:F1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['신품', '중고'], true).setAllowInvalid(true).build());
  sh.getRange('B2:B1000').setNumberFormat('yyyy-mm-dd');
  sh.getRange('I2:I1000').setNumberFormat('@'); // 전화번호 앞자리 0 유지
  sh.getRange('N1').setValue('← 종류·날짜·금액만 적어도 됩니다. 처리·ID 칸은 비워 두세요(자동).').setFontColor('#999999');
  return sh;
}

function readInbox(ss) {
  const sh = inboxSheet(ss);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const tz = ss.getSpreadsheetTimeZone();
  const n = INBOX_HEAD.length;
  const vals = sh.getRange(2, 1, last - 1, n).getValues();
  const iDone = INBOX_HEAD.indexOf('처리'), iId = INBOX_HEAD.indexOf('ID');
  const out = [];
  vals.forEach((r, k) => {
    const kind = String(r[0] || '').trim();
    if (!kind && !r[1] && !r[2] && !r[3]) return; // 빈 줄
    if (String(r[iDone] || '').indexOf('✓') === 0) return; // 이미 가져감
    const rowNo = k + 2;
    let err = '';
    if (INBOX_KINDS.indexOf(kind) < 0) err = '⚠ 종류는 매출·경비·매입·판매 중 하나';
    else if (!(Number(String(r[2]).replace(/[^\d.-]/g, '')) > 0)) err = '⚠ 금액을 숫자로 적어 주세요';
    if (err) { sh.getRange(rowNo, iDone + 1).setValue(err); return; }
    let id = String(r[iId] || '').trim();
    // ID는 글자로 시작해야 시트가 숫자로 바꾸지 않음 (앞자리 0이 사라져 중복되는 문제 방지)
    if (!id) { id = 'r' + Utilities.getUuid().replace(/-/g, '').slice(0, 10); sh.getRange(rowNo, iId + 1).setValue(id); }
    if (String(r[iDone] || '').indexOf('⚠') === 0) sh.getRange(rowNo, iDone + 1).setValue('');
    const d = r[1] instanceof Date ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd') : String(r[1] || '').trim();
    out.push({ id: id, kind: kind, date: d, amount: r[2], text: String(r[3] || ''), cat: String(r[4] || ''), grade: String(r[5] || ''),
      qty: r[6], party: String(r[7] || ''), phone: String(r[8] || '').replace(/^'/, ''), address: String(r[9] || ''), memo: String(r[10] || '') });
  });
  return out;
}

function markInbox(ss, ids) {
  if (!ids || !ids.length) return;
  const sh = ss.getSheetByName(INBOX_SHEET);
  if (!sh || sh.getLastRow() < 2) return;
  const iDone = INBOX_HEAD.indexOf('처리'), iId = INBOX_HEAD.indexOf('ID');
  const got = sh.getRange(2, iId + 1, sh.getLastRow() - 1, 1).getValues();
  const stamp = '✓ 앱에 들어감 ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'MM-dd HH:mm');
  got.forEach((r, k) => { if (ids.indexOf(String(r[0])) >= 0) sh.getRange(k + 2, iDone + 1).setValue(stamp); });
}
