/* 빠른 예약 등록: 전화·문자로 받은 예약을 견적 없이 바로 달력에 넣기
   - 달력에서 날짜를 누르면 열림
   - 문자 내용을 붙여넣으면 날짜·시간·주소·연락처·TV 인치를 자동으로 채움 */

/* "14:00" + "15:00" → "14:00~15:00" */
function visitLabel(q) {
  if (!q.visitTime) return '';
  return q.visitTime + (q.visitTimeEnd ? '~' + q.visitTimeEnd : '');
}

/* 인치 → 설정의 TV 크기 구간 ("43인치 이하", "44~55인치", "86인치 이상" 등 라벨의 숫자로 판단) */
function sizeIdForInch(inch, sizes = Store.settings.sizes) {
  let over = null;
  for (const z of sizes) {
    const ns = (z.label.match(/\d+/g) || []).map(Number);
    if (!ns.length) continue;
    if (z.label.includes('이상')) { if (inch >= ns[0]) over = z.id; continue; }
    if (inch <= ns[ns.length - 1] && (ns.length < 2 || inch >= ns[0] || z === sizes[0])) return z.id;
  }
  if (over) return over;
  for (const z of sizes) {
    const ns = (z.label.match(/\d+/g) || []).map(Number);
    if (ns.length && inch <= ns[ns.length - 1]) return z.id;
  }
  return '';
}

/* 문자 내용 → 예약 정보. 인식하지 못한 항목은 비워 둠 */
function parseBookingText(text, base = new Date()) {
  const out = { date: '', time: '', timeEnd: '', phone: '', inch: 0, sizeId: '', address: '', memo: '', name: '', refCode: '', refName: '' };
  let t = String(text || '').replace(/\r/g, '');
  if (!t.trim()) return out;
  const cut = (m) => { t = t.replace(m, ' '); };
  const today = new Date(base.getFullYear(), base.getMonth(), base.getDate());

  // 소개업체 (문의 알림의 "🤝 소개: OO (코드 ABC12)" 줄) → 메모·주소로 들어가지 않게 먼저 뺌
  const rc = t.match(/(?:소개\s*)?코드\s*[:：]?\s*([A-Za-z0-9_-]{2,20})/);
  if (rc) out.refCode = rc[1].toUpperCase();
  const rn = t.match(/^.*소개(?:\s*업체)?(?:\s*\(고객 입력\))?\s*[:：]\s*([^\n(]*).*$/m);
  if (rn) { out.refName = rn[1].trim(); cut(rn[0]); } else if (rc) cut(rc[0]);
  // 문의 알림 형식: 제목 줄은 버리고, "📍 주소: …"는 항목 이름을 떼고, 희망 시간대는 메모로
  t = t.replace(/^.*새 설치 문의.*$/m, ' ').replace(/^\s*사진 \d+장 첨부\s*$/m, ' ').replace(/^[^\n가-힣A-Za-z0-9]*주소\s*[:：]\s*/m, '');
  let hope = '';
  const ht = t.match(/^.*희망 시간\s*[:：]\s*(.*)$/m);
  if (ht) { hope = ht[1].trim() === '-' ? '' : ht[1].trim(); cut(ht[0]); }

  // 연락처
  const pm = t.match(/(?<!\d)(01[016789])[-.\s]?(\d{3,4})[-.\s]?(\d{4})(?!\d)/);
  if (pm) { out.phone = fmtPhone(pm[1] + pm[2] + pm[3]); cut(pm[0]); }

  // 이름 (성함: 홍길동)
  const nm = t.match(/(?:성함|이름|고객명|예약자)\s*[:：은는]?\s*([가-힣A-Za-z]{2,10})/);
  if (nm) { out.name = nm[1]; cut(nm[0]); }

  // 날짜
  const setDate = (mo, d, y) => {
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    let dt = new Date(y || today.getFullYear(), mo - 1, d);
    if (!y && (today - dt) / 86400000 > 60) dt = new Date(today.getFullYear() + 1, mo - 1, d); // 지난 날짜면 내년
    out.date = ymd(dt);
    return true;
  };
  let dm = t.match(/(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (dm && setDate(+dm[2], +dm[3], dm[1] ? +dm[1] : 0)) cut(dm[0]);
  if (!out.date) {
    dm = t.match(/(?<![\d-])(?:(\d{4})[\/.-])?(\d{1,2})\s*[\/.]\s*(\d{1,2})(?![\d-])/);
    if (dm && setDate(+dm[2], +dm[3], dm[1] ? +dm[1] : 0)) cut(dm[0]);
  }
  if (!out.date) {
    const rel = t.match(/오늘|내일|모레|글피/);
    if (rel) {
      const add = { 오늘: 0, 내일: 1, 모레: 2, 글피: 3 }[rel[0]];
      const dt = new Date(today); dt.setDate(dt.getDate() + add);
      out.date = ymd(dt); cut(rel[0]);
    }
  }
  if (!out.date) {
    const wm = t.match(/(다음\s*주|담주|이번\s*주)?\s*([월화수목금토일])요일/);
    if (wm) {
      const target = '일월화수목금토'.indexOf(wm[2]);
      const dt = new Date(today);
      if (wm[1] && !wm[1].startsWith('이번')) {
        dt.setDate(dt.getDate() + 7 - ((dt.getDay() + 6) % 7)); // 다음 주 월요일
        dt.setDate(dt.getDate() + ((target + 6) % 7));
      } else {
        let diff = (target - dt.getDay() + 7) % 7;
        if (wm[1] && diff === 0) diff = 0; else if (!wm[1] && diff === 0) diff = 7;
        dt.setDate(dt.getDate() + diff);
      }
      out.date = ymd(dt); cut(wm[0]);
    }
  }

  // 시간 (오후 4시, 2시~3시, 14:30, 10시 반)
  const hourOf = (ap, h) => {
    h = +h;
    if (/오후|저녁|밤/.test(ap || '') && h < 12) return h + 12;
    if (/낮|점심/.test(ap || '') && h < 6) return h + 12;
    if (/오전|아침|새벽/.test(ap || '')) return h === 12 ? 0 : h;
    return h >= 1 && h <= 7 ? h + 12 : h; // 오전/오후가 없으면 1~7시는 오후로 봄
  };
  const T = '(오전|오후|아침|점심|낮|저녁|밤|새벽)?\\s*(\\d{1,2})\\s*(?:시\\s*(?:(반)|(\\d{1,2})\\s*분)?|:(\\d{2}))';
  const tm = t.match(new RegExp(T + '(?:\\s*(?:~|-|부터|에서)\\s*' + T + '(?:\\s*(?:까지|사이))?)?'));
  if (tm && +tm[2] <= 24) {
    const min = (half, m1, m2) => half ? 30 : +(m1 || m2 || 0);
    let h1 = hourOf(tm[1], tm[2]);
    out.time = `${pad2(h1 % 24)}:${pad2(min(tm[3], tm[4], tm[5]))}`;
    if (tm[7]) {
      let h2 = tm[6] ? hourOf(tm[6], tm[7]) : +tm[7];
      if (!tm[6]) { if (h1 >= 12 && h2 < 12) h2 += 12; else if (!tm[1]) h2 = hourOf('', tm[7]); }
      if (h2 <= h1 && h2 + 12 < 24) h2 += 12;
      out.timeEnd = `${pad2(h2 % 24)}:${pad2(min(tm[8], tm[9], tm[10]))}`;
    }
    cut(tm[0]);
  }

  // 남은 줄: TV·시공 내용은 메모, 주소처럼 보이는 줄은 주소
  const TV = /(\d{2,3})\s*(?:인치|형|"|inch)/i;
  const WORK = /인치|티비|TV|벽걸이|설치|브라켓|철거|셋톱|전선|공유기|무타공|석고|가벽|콘크리트|스탠드/i;
  const ADDR = /(?:특별시|광역시|[가-힣](?:도|시|군|구|읍|면|동|리|로|길))(?=[\s\d,(]|$)|아파트|빌라|오피스텔|맨션|타운|\d+\s*동\s*\d+\s*호|\d+\s*호|\d+-\d+/;
  const addr = [], memo = [];
  t.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach(l => {
    const im = l.match(TV);
    if (im && !out.inch) out.inch = +im[1];
    let a = l, w = '';
    const wi = l.search(WORK);
    if (wi >= 0) {
      // 줄 앞쪽이 주소이고 뒤에 TV 내용이 붙은 경우 나눔
      const start = im && im.index < wi ? im.index : wi;
      a = l.slice(0, start).trim(); w = l.slice(start).trim();
    }
    if (a && ADDR.test(a)) addr.push(a.replace(/^[,\s]+|[,\s]+$/g, ''));
    else if (a && !w && addr.length && /^[\d(가-힣]/.test(a) && !/부탁|드립니다|드려요|감사|안녕|예약|가능|문의|요$|다$/.test(a)) addr.push(a); // 주소가 다음 줄로 이어짐
    if (w) memo.push(w);
  });
  out.address = addr.join(' ').replace(/\s+([,)])/g, '$1').replace(/\(\s+/g, '(').trim();
  out.memo = [...memo, hope && `희망 ${hope}`].filter(Boolean).join(' / ');
  if (out.inch) out.sizeId = sizeIdForInch(out.inch);
  return out;
}

const Booking = {
  /* date: 'YYYY-MM-DD', id: 수정할 예약, after: 저장·삭제 후 호출 */
  open(date, id, after) {
    const s = Store.settings;
    const old = id ? Store.get('quotes', id) : null;
    const st = old ? {
      date: old.visitDate || date || ymd(), time: old.visitTime || '', timeEnd: old.visitTimeEnd || '',
      name: old.customer.name || '', phone: old.customer.phone || '', address: old.customer.address || '',
      sizeId: old.calc?.sizeLabel && s.sizes.some(z => z.id === old.sizeId) ? old.sizeId : '',
      amount: old.bookingAmount ?? (old.booking ? 0 : old.total), memo: old.memo || '', source: old.source || '', partnerId: old.partnerId || ''
    } : { date: date || ymd(), time: '', timeEnd: '', name: '', phone: '', address: '', sizeId: '', amount: 0, memo: '', source: '', partnerId: '' };
    const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    const hl = h => h < 12 ? `오전 ${h}` : h === 12 ? '낮 12' : `오후 ${h - 12}`;

    openModal(`
      <h2>${old ? '✏️ 예약 수정' : '📅 예약 등록'} <small class="muted" id="bkDay"></small></h2>
      ${old ? '' : `<details class="bk-paste" open>
        <summary>💬 문자 내용 붙여넣기 → 자동 입력</summary>
        <textarea class="input" id="bkText" rows="3" placeholder="예) 12/28 2시~3시&#10;경기도 의정부시 송양로 76 우미린아파트 2001-2803&#10;75인치 티비 벽걸이설치"></textarea>
        <div class="row mt"><button type="button" class="btn sm" id="bkPasteBtn">📋 복사한 문자 붙여넣기</button><span class="small muted" id="bkParsed" style="flex:1"></span></div>
      </details>`}
      <div class="grid2">
        <label class="field"><span>방문 날짜</span><input class="input" type="date" id="bkDate" value="${esc(st.date)}"></label>
        <label class="field"><span>문의 경로</span><select class="input" id="bkSource"><option value="">선택 안 함</option>${s.sources.map(x => `<option ${st.source === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      </div>
      ${Partners.list().length || st.partnerId ? `<label class="field"><span>🤝 소개업체</span>${Partners.selectHtml('bkPartner', st.partnerId)}</label>` : ''}
      <div class="field"><span class="lbl">방문 시간</span>
        <div class="bk-hours" id="bkHours">${hours.map(h => `<button type="button" class="chip sm" data-h="${h}">${hl(h)}시</button>`).join('')}</div>
        <div class="row mt"><input class="input" type="time" id="bkTime" value="${esc(st.time)}" aria-label="시작 시간"><span>~</span><input class="input" type="time" id="bkTimeEnd" value="${esc(st.timeEnd)}" aria-label="끝 시간 (선택)"></div>
      </div>
      <label class="field"><span>고객명</span><input class="input" id="bkName" value="${esc(st.name)}" placeholder="이름 (모르면 비워도 됨)"></label>
      <label class="field"><span>연락처</span><input class="input" type="tel" id="bkPhone" value="${esc(fmtPhone(st.phone))}" placeholder="010-0000-0000"></label>
      <label class="field"><span>설치 주소</span><textarea class="input" id="bkAddr" rows="2" style="min-height:0" placeholder="주소">${esc(st.address)}</textarea></label>
      <div class="field"><span class="lbl">TV 크기</span>
        <div class="chips" id="bkSizes">${s.sizes.map(z => `<button type="button" class="chip sm ${st.sizeId === z.id ? 'on' : ''}" data-size="${z.id}">${esc(z.label)}</button>`).join('')}</div>
      </div>
      <label class="field"><span>금액 (선택 · 전화로 안내한 금액)</span><input class="input money" id="bkAmount" value="${moneyVal(st.amount)}" placeholder="비워 두면 '금액 미정'"></label>
      <label class="field"><span>메모 (시공 내용·특이사항)</span><textarea class="input" id="bkMemo" rows="2" style="min-height:0" placeholder="예) 75인치 벽걸이, 셋톱박스 숨김">${esc(st.memo)}</textarea></label>
      <div class="grid2 mt">
        <button type="button" class="btn" data-a="close">닫기</button>
        <button type="button" class="btn primary" data-a="save">✓ ${old ? '수정 저장' : '예약 저장'}</button>
        ${old ? `<a class="btn" href="#doc/${old.id}">📄 견적서 보기</a><button type="button" class="btn danger" data-a="del">🗑️ 예약 삭제</button>` : ''}
      </div>`, sheet => {
      const showDay = () => { $('#bkDay', sheet).textContent = $('#bkDate', sheet).value ? fmtDate($('#bkDate', sheet).value) : ''; };
      const markHour = () => {
        const h = parseInt($('#bkTime', sheet).value, 10);
        $$('[data-h]', sheet).forEach(b => b.classList.toggle('on', +b.dataset.h === h && $('#bkTime', sheet).value.endsWith(':00')));
      };
      showDay(); markHour();
      bindMoneyInputs(sheet);
      $('#bkDate', sheet).oninput = showDay;
      $('#bkTime', sheet).oninput = markHour;

      // 연락처로 기존 고객 찾아 이름·주소 채우기
      $('#bkPhone', sheet).onchange = e => {
        const k = phoneKey(e.target.value);
        if (k.length < 10) return;
        e.target.value = fmtPhone(k);
        const prev = Store.list('quotes').filter(q => phoneKey(q.customer.phone) === k && q.id !== id)
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
        if (!prev) return;
        if (!$('#bkName', sheet).value && prev.customer.name) $('#bkName', sheet).value = prev.customer.name;
        if (!$('#bkAddr', sheet).value && prev.customer.address) $('#bkAddr', sheet).value = prev.customer.address;
        toast('기존 고객 정보를 불러왔습니다');
      };

      const applyText = () => {
        const p = parseBookingText($('#bkText', sheet).value);
        const got = [];
        if (p.date) { $('#bkDate', sheet).value = p.date; showDay(); got.push('날짜'); }
        if (p.time) { $('#bkTime', sheet).value = p.time; $('#bkTimeEnd', sheet).value = p.timeEnd; markHour(); got.push('시간'); }
        if (p.name) { $('#bkName', sheet).value = p.name; got.push('이름'); }
        if (p.phone) { $('#bkPhone', sheet).value = p.phone; $('#bkPhone', sheet).dispatchEvent(new Event('change')); got.push('연락처'); }
        if (p.address) { $('#bkAddr', sheet).value = p.address; got.push('주소'); }
        if (p.sizeId) { st.sizeId = p.sizeId; $$('[data-size]', sheet).forEach(b => b.classList.toggle('on', b.dataset.size === p.sizeId)); got.push(p.inch + '인치'); }
        if (p.memo) { $('#bkMemo', sheet).value = p.memo; }
        const pt = Partners.byCode(p.refCode) || Partners.byName(p.refName);
        if (pt && $('#bkPartner', sheet)) {
          $('#bkPartner', sheet).value = pt.id; got.push('소개: ' + pt.name);
          if (!$('#bkSource', sheet).value && pt.source) $('#bkSource', sheet).value = pt.source;
        }
        st.refCode = p.refCode;
        $('#bkParsed', sheet).textContent = got.length ? '✓ ' + got.join('·') + ' 입력됨' : '';
      };
      const txt = $('#bkText', sheet);
      if (txt) {
        let tmr;
        txt.oninput = () => { clearTimeout(tmr); tmr = setTimeout(applyText, 250); };
        $('#bkPasteBtn', sheet).onclick = async () => {
          try {
            const v = await navigator.clipboard.readText();
            if (!v) throw new Error();
            txt.value = v; applyText();
          } catch { txt.focus(); toast('입력칸을 길게 눌러 붙여넣기 하세요'); }
        };
      }

      sheet.onclick = async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.h) {
          $('#bkTime', sheet).value = `${pad2(b.dataset.h)}:00`;
          if ($('#bkTimeEnd', sheet).value && $('#bkTimeEnd', sheet).value <= $('#bkTime', sheet).value) $('#bkTimeEnd', sheet).value = '';
          markHour();
        } else if (b.dataset.size) {
          st.sizeId = st.sizeId === b.dataset.size ? '' : b.dataset.size;
          $$('[data-size]', sheet).forEach(x => x.classList.toggle('on', x.dataset.size === st.sizeId));
        } else if (b.dataset.a === 'close') closeModal();
        else if (b.dataset.a === 'save') this.save(sheet, st, old, after);
        else if (b.dataset.a === 'del') {
          if (!(await confirmBox(`${old.customer.name || '고객'} 님 ${fmtDate(old.visitDate)} ${visitLabel(old)} 예약을 삭제할까요?\n(취소 기록을 남기려면 '예약 취소'를 쓰세요)`))) return;
          Store.remove('quotes', old.id);
          if (typeof Photos !== 'undefined') Photos.removeAll(old.id).catch(() => {});
          toast('예약을 삭제했습니다');
          after && after();
        }
      };
      if (!old) setTimeout(() => (txt || $('#bkName', sheet)).focus({ preventScroll: true }), 50);
    });
  },

  save(sheet, st, old, after) {
    const v = id => $(id, sheet).value.trim();
    const date = v('#bkDate');
    if (!date) { toast('방문 날짜를 선택해 주세요'); return; }
    const name = v('#bkName'), phone = v('#bkPhone'), address = v('#bkAddr');
    if (!name && !phone && !address) { toast('이름·연락처·주소 중 하나는 입력해 주세요'); $('#bkName', sheet).focus(); return; }
    let time = v('#bkTime'), timeEnd = v('#bkTimeEnd');
    if (!time) timeEnd = '';
    if (timeEnd && timeEnd <= time) timeEnd = '';
    const s = Store.settings;
    const q = old ? JSON.parse(JSON.stringify(old)) : Object.assign(newQuote(), { status: '예약완료', conditions: '' });
    const fullQuote = old && !old.booking; // 견적서로 만든 건은 금액·항목을 건드리지 않음
    q.booking = old ? !!old.booking : true;
    q.visitDate = date; q.visitTime = time; q.visitTimeEnd = timeEnd;
    q.customer = { ...(q.customer || {}), name, phone: fmtPhone(phone), address };
    q.memo = v('#bkMemo');
    q.source = v('#bkSource');
    if ($('#bkPartner', sheet)) Partners.assign(q, $('#bkPartner', sheet).value);
    if (!q.partnerId && st.refCode) q.refCode = st.refCode;
    if (!q.no) q.no = Store.nextQuoteNo(q.date || ymd());
    if (!fullQuote) {
      const size = s.sizes.find(z => z.id === st.sizeId);
      const amt = num(v('#bkAmount'));
      q.sizeId = size ? size.id : '';
      if (size) q.job = 'tv'; // TV 크기를 고르면 TV 설치 예약
      q.bookingAmount = amt;
      q.total = amt;
      q.lines = amt ? [{ name: `설치 비용${size ? ` (${size.label})` : ''}`, qty: 1, unit: amt, amount: amt }] : [];
      q.calc = { subtotal: amt, discount: 0, net: amt, supply: amt, vat: 0, total: amt, vatMode: 'none', sizeLabel: size ? size.label : isNoTv(q) ? noTvName(q) : '크기 미정', wallName: '' };
    }
    if (q.status === '시공완료' && !q.doneDate) q.doneDate = date;
    Store.upsert('quotes', q);
    closeModal();
    toast(`${fmtDate(date)} ${visitLabel(q)} 예약을 ${old ? '수정' : '등록'}했습니다`);
    after && after(q);
  }
};
