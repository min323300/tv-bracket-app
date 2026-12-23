/* 고객 관리 · 일정(달력) */
function custKey(q) { return phoneKey(q.customer?.phone) || 'n:' + (q.customer?.name || ''); }

/* 문의 페이지(업체 링크 포함)로 새로 들어온 문의: 확인 전까지 🆕 표시 + 하단 메뉴 숫자 */
const NewInq = {
  list() { return Store.list('quotes').filter(q => q.unread).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')); },
  seen(id) { const q = Store.get('quotes', id); if (q && q.unread) { delete q.unread; Store.upsert('quotes', q); } },
  seenAll() { this.list().forEach(q => { delete q.unread; Store.upsert('quotes', q); }); },
  section() {
    const qs = this.list();
    if (!qs.length) return '';
    return `<section class="card new-inq">
      <div class="row"><h2 style="flex:1;margin:0">🆕 새 문의 ${qs.length}건</h2><button type="button" class="btn sm" data-seenall>모두 확인</button></div>
      <p class="small muted">문의 페이지·업체 링크로 들어온 문의입니다. 확인하면 표시가 사라져요.</p>
      <div class="list">${qs.map(q => `<div class="item-wrap">${quoteItem(q, { showAddr: true })}
        <div class="item-actions one"><button type="button" class="btn sm" data-seen="${q.id}">✓ 확인</button></div></div>`).join('')}</div>
    </section>`;
  },
  badge() {
    const n = this.list().length, a = $('.tabbar a[data-tab="customers"]');
    if (!a) return;
    let b = a.querySelector('.tab-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('i'); b.className = 'tab-badge'; a.appendChild(b); }
    b.textContent = n > 99 ? '99+' : n;
  }
};

function quoteItem(q, opts = {}) {
  const lv = q.visitDate ? Alarm.level(q) : '';
  const lb = lv ? Alarm.label(q) : '';
  const tel = phoneKey(q.customer.phone);
  const a = `<a class="item ${lv ? 'u-' + lv : ''}" href="#doc/${q.id}">
    <div class="top">${q.unread ? '<span class="badge ub-red">🆕 새 문의</span>' : ''}<span class="badge s-${q.status}">${q.status}</span>
      ${lb ? `<span class="badge ub-${lv}">${lb}</span>` : ''}
      ${q.source ? `<span class="badge src">${esc(q.source)}</span>` : ''}
      ${Partners.tag(q)}
      ${q.workStart && !q.workEnd ? '<span class="badge ub-red">시공 중</span>' : ''}
      <b>${esc(q.customer.name || '이름 없음')}</b>
      <span class="amt">${q.booking && !num(q.total) ? '<span class="muted small">금액 미정</span>' : won(q.total)}</span></div>
    <div class="meta">${q.fromSheet ? '📋 시트 기록' : q.inquiry ? '🌐 문의 페이지' : q.booking ? '📞 전화 예약' : esc(q.no)} · ${esc(q.calc?.sizeLabel || '')}${q.method === 'nodrill' ? ' · 무타공' : ''}
      ${q.visitDate ? ` · 📅 ${fmtDate(q.visitDate)} ${esc(visitLabel(q))}` : ''}
      ${q.worker || WorkLog.minutes(q) != null ? `<br>👷 ${esc(q.worker || '시공자 미입력')}${WorkLog.minutes(q) != null ? ' · ⏱ ' + WorkLog.fmt(WorkLog.minutes(q)) : ''}` : ''}
      ${opts.showAddr && q.customer.address ? `<br>📍 ${esc(q.customer.address)}` : ''}
      ${opts.showAddr && q.booking && q.memo ? `<br>📝 ${esc(q.memo)}` : ''}</div>
  </a>`;
  if (!opts.actions) return a;
  const call = tel ? `<a class="btn sm call" href="tel:${tel}">📞 ${esc(fmtPhone(tel))}</a>` : '';
  if (q.status === '취소' || q.status === '시공완료') return call ? `<div class="item-wrap">${a}<div class="item-actions one">${call}</div></div>` : a;
  const edit = q.booking
    ? `<button type="button" class="btn sm" data-bedit="${q.id}">✏️ 수정</button>`
    : `<a class="btn sm" href="#quote/${q.id}">✏️ 수정</a>`;
  return `<div class="item-wrap">${a}
    <div class="item-actions three">
      ${call ? call.replace('btn sm call', 'btn sm call wide') : ''}
      <button type="button" class="btn sm done wide" data-done="${q.id}">✓ 시공 완료</button>
      <a class="btn sm" href="#doc/${q.id}">📄 견적서</a>
      ${edit}
      <button type="button" class="btn sm danger" data-cancel="${q.id}">✕ 예약 취소</button>
    </div></div>`;
}

/* 시공 완료: 확인 후 상태를 '시공완료'로 → 매출에 반영 (매출 날짜는 방문 날짜) */
async function completeBooking(id, after) {
  const q = Store.get('quotes', id);
  if (!q) return;
  const amt = num(q.total) ? `금액 ${won(q.total)}이 매출로 잡힙니다.` : '⚠ 금액이 아직 0원입니다. 금액은 ✏️ 수정에서 먼저 넣어 주세요.';
  if (!(await confirmBox(`${q.customer.name || '고객'} 님 시공을 완료할까요?\n${amt}`))) return;
  setStatus(q, '시공완료');
  toast(`시공 완료 · ${won(q.total)}`);
  after && after();
  Photos.count(q.id).then(c => { if (c < PHOTO_MIN) toast(`시공 완료했습니다. 견적서 화면에서 시공 사진을 ${PHOTO_MIN}장 이상 찍어 주세요 (현재 ${c}장)`); }).catch(() => {});
}

/* 상태 변경 + 시공완료일 정리 */
function setStatus(q, status) {
  q.status = status;
  if (status === '시공완료') q.doneDate = q.doneDate || q.visitDate || ymd();
  else delete q.doneDate;
  Store.upsert('quotes', q);
}

/* 예약 취소: 확인 후 상태를 '취소'로 → 달력·알람에서 빠짐 */
async function cancelBooking(id, after) {
  const q = Store.get('quotes', id);
  if (!q) return;
  if (!(await confirmBox(`${q.customer.name || '고객'} 님 ${q.visitDate ? fmtDate(q.visitDate) + ' ' + (q.visitTime || '') : ''} 예약을 취소할까요?\n(견적은 '취소' 상태로 남고, 필요하면 견적서 화면에서 상태를 다시 바꿀 수 있습니다)`))) return;
  setStatus(q, '취소');
  toast('예약을 취소했습니다');
  after && after();
}
function bindCancel(root, after) {
  root.addEventListener('click', e => {
    const id = e.target.closest('[data-cancel]')?.dataset.cancel;
    if (id) { e.preventDefault(); cancelBooking(id, after); return; }
    const did = e.target.closest('[data-done]')?.dataset.done;
    if (did) { e.preventDefault(); completeBooking(did, after); return; }
    const bid = e.target.closest('[data-bedit]')?.dataset.bedit;
    if (bid) { e.preventDefault(); Booking.open('', bid, after); }
  });
}

const CustomersView = {
  filter: 'all',
  term: '',
  src: '',

  render(el) {
    el.innerHTML = `
      <div class="search">
        <div class="row">
          <input class="input" id="custSearch" type="search" placeholder="이름 · 전화 · 주소 · 소개업체 검색" value="${esc(this.term)}" style="flex:1.6">
          <select class="input" id="custSrc" style="flex:1">
            <option value="">경로 전체</option>
            ${Store.settings.sources.map(x => `<option ${this.src === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}
            <option value="__none" ${this.src === '__none' ? 'selected' : ''}>경로 미입력</option>
          </select>
        </div>
        <div class="seg mt" id="custSeg">
          <button data-f="all" class="${this.filter === 'all' ? 'on' : ''}">고객별</button>
          ${STATUSES.map(s => `<button data-f="${s}" class="${this.filter === s ? 'on' : ''}">${s}</button>`).join('')}
        </div>
      </div>
      ${NewInq.section()}
      <div class="list" id="custList"></div>`;
    $('#custSearch').oninput = e => { this.term = e.target.value; this.renderList(); };
    $('#custSrc').onchange = e => { this.src = e.target.value; this.renderList(); };
    $('#custSeg').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      this.filter = b.dataset.f;
      $$('#custSeg button').forEach(x => x.classList.toggle('on', x === b));
      this.renderList();
    };
    this.renderList();
  },

  match(q) {
    if (this.src === '__none' && q.source) return false;
    if (this.src && this.src !== '__none' && q.source !== this.src) return false;
    const t = this.term.trim().toLowerCase();
    if (!t) return true;
    const digits = t.replace(/\D/g, '');
    return (q.customer.name || '').toLowerCase().includes(t)
      || (q.customer.address || '').toLowerCase().includes(t)
      || (q.no || '').includes(t)
      || Partners.refLabel(q).toLowerCase().includes(t)
      || (digits.length >= 2 && phoneKey(q.customer.phone).includes(digits));
  },

  renderList() {
    const box = $('#custList');
    const qs = Store.list('quotes').filter(q => this.match(q)).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    if (this.filter !== 'all') {
      const list = qs.filter(q => q.status === this.filter);
      box.innerHTML = list.length ? list.map(q => quoteItem(q, { showAddr: true })).join('') : '<div class="empty">해당하는 견적이 없습니다.</div>';
      return;
    }
    const groups = new Map();
    qs.forEach(q => {
      const k = custKey(q);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(q);
    });
    if (!groups.size) {
      box.innerHTML = `<div class="empty">${this.term ? '검색 결과가 없습니다.' : '아직 저장된 고객이 없습니다.<br>견적을 저장하면 고객이 자동으로 등록됩니다.'}</div>`;
      return;
    }
    box.innerHTML = [...groups.entries()].map(([k, list]) => {
      const latest = list[0];
      const done = list.filter(q => q.status === '시공완료');
      return `<a class="item" href="#customer/${encodeURIComponent(k)}">
        <div class="top"><b>${esc(latest.customer.name || '이름 없음')}</b>
          <span class="badge s-${latest.status}">${latest.status}</span>
          ${Partners.tag(list.find(q => Partners.refLabel(q)) || latest)}
          <span class="amt small muted">견적 ${list.length}건</span></div>
        <div class="meta">📞 ${esc(fmtPhone(latest.customer.phone) || '-')}${latest.customer.address ? `<br>📍 ${esc(latest.customer.address)}` : ''}
          ${done.length ? `<br>시공완료 ${done.length}건 · ${won(done.reduce((a, q) => a + num(q.total), 0))}` : ''}</div>
      </a>`;
    }).join('');
  },

  renderDetail(el, key) {
    const list = Store.list('quotes').filter(q => custKey(q) === key)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.no || '').localeCompare(a.no || ''));
    if (!list.length) { el.innerHTML = '<div class="empty">고객 정보가 없습니다.<br><a href="#customers">고객 목록으로</a></div>'; return; }
    const c = list[0].customer;
    const done = list.filter(q => q.status === '시공완료');
    const tel = phoneKey(c.phone);
    el.innerHTML = `
      <section class="card">
        <h2>${esc(c.name || '이름 없음')} 님</h2>
        <div class="meta">📞 ${esc(fmtPhone(c.phone) || '-')}</div>
        ${c.address ? `<div class="meta">📍 ${esc(c.address)}</div>` : ''}
        <div class="stats mt">
          <div class="stat"><small>시공 완료</small><b>${done.length}건</b></div>
          <div class="stat"><small>누적 매출</small><b>${won(done.reduce((a, q) => a + num(q.total), 0))}</b></div>
        </div>
        <div class="grid2 mt">
          ${tel ? `<a class="btn" href="tel:${tel}">📞 전화</a><a class="btn" href="sms:${tel}">✉️ 문자</a>` : ''}
          <button class="btn primary" id="newForCust" style="grid-column:1/-1">+ 이 고객 새 견적</button>
        </div>
      </section>
      <section class="card">
        <h2>견적 · 시공 이력 (${list.length}건)</h2>
        <div class="list">${list.map(q => quoteItem(q)).join('')}</div>
      </section>`;
    $('#newForCust').onclick = () => QuoteView.newFor(c);
  }
};

const ScheduleView = {
  month: null, // Date (1일)
  selected: null,

  render(el) {
    const today = new Date();
    if (!this.month) this.month = new Date(today.getFullYear(), today.getMonth(), 1);
    if (!this.selected) this.selected = ymd(today);
    el.innerHTML = `
      <section class="card">
        <div class="row">
          <button class="btn sm" id="calPrev" aria-label="이전 달">◀</button>
          <h2 style="flex:1;text-align:center;margin:0" id="calTitle"></h2>
          <button class="btn sm" id="calNext" aria-label="다음 달">▶</button>
        </div>
        <button class="btn sm ghost" id="calToday" style="margin:6px auto 0;display:flex">오늘</button>
        <div class="cal" id="cal"></div>
      </section>
      <div class="legend">
        <span><i class="u-blue"></i>예정</span><span><i class="u-orange"></i>${Alarm.cfg().orangeHours}시간 이내</span>
        <span><i class="u-red"></i>${Alarm.cfg().redMinutes}분 이내</span><span><i class="u-done"></i>시공완료</span>
      </div>
      <section class="card">
        <div class="row"><h2 id="dayTitle" style="flex:1;margin:0"></h2></div>
        <button class="btn primary block mt" id="addBooking">＋ 이 날 예약 등록</button>
        <div class="list mt" id="dayList"></div>
      </section>
      <section class="card">
        <h2>다가오는 일정</h2>
        <div class="list" id="upcoming"></div>
      </section>`;
    $('#calPrev').onclick = () => { this.month.setMonth(this.month.getMonth() - 1); this.draw(); };
    $('#calNext').onclick = () => { this.month.setMonth(this.month.getMonth() + 1); this.draw(); };
    $('#calToday').onclick = () => { this.month = new Date(today.getFullYear(), today.getMonth(), 1); this.selected = ymd(today); this.draw(); };
    bindCancel(el, () => this.draw());
    // 날짜를 누르면 선택 → 예약이 없는 날이거나 이미 선택된 날을 한 번 더 누르면 바로 예약 등록
    $('#cal').onclick = e => {
      const d = e.target.closest('[data-d]')?.dataset.d; if (!d) return;
      const again = d === this.selected;
      this.selected = d; this.draw();
      if (again || !this.events().some(q => q.visitDate === d)) this.add();
    };
    $('#addBooking').onclick = () => this.add();
    this.draw();
  },

  add() {
    Booking.open(this.selected, '', q => {
      if (q?.visitDate) { this.selected = q.visitDate; const d = parseYmd(q.visitDate); this.month = new Date(d.getFullYear(), d.getMonth(), 1); }
      this.draw();
    });
  },

  events() {
    return Store.list('quotes').filter(q => q.visitDate && q.status !== '취소')
      .sort((a, b) => (a.visitDate + (a.visitTime || '')).localeCompare(b.visitDate + (b.visitTime || '')));
  },

  draw() {
    const m = this.month, evs = this.events();
    const byDay = {};
    evs.forEach(q => { (byDay[q.visitDate] = byDay[q.visitDate] || []).push(q); });
    $('#calTitle').textContent = `${m.getFullYear()}년 ${m.getMonth() + 1}월`;
    const start = new Date(m); start.setDate(1 - m.getDay());
    const todayStr = ymd();
    let html = '일월화수목금토'.split('').map((w, i) => `<div class="cal-h ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('');
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      if (i >= 35 && d.getMonth() !== m.getMonth()) break;
      const ds = ymd(d), pri = { red: 0, orange: 1, blue: 2, past: 3, done: 4 };
      const list = (byDay[ds] || []).slice().sort((x, y) => (pri[Alarm.level(x)] ?? 5) - (pri[Alarm.level(y)] ?? 5));
      html += `<button class="cal-d ${d.getMonth() !== m.getMonth() ? 'other' : ''} ${ds === todayStr ? 'today' : ''} ${ds === this.selected ? 'sel' : ''} ${d.getDay() === 0 ? 'sun' : d.getDay() === 6 ? 'sat' : ''}" data-d="${ds}">
        <span class="n">${d.getDate()}</span>
        ${list.slice(0, 2).map(q => `<span class="ev u-${Alarm.level(q) || 'blue'}" title="${esc([visitLabel(q), Partners.refLabel(q) && '소개: ' + Partners.refLabel(q)].filter(Boolean).join(' '))}">${Partners.refLabel(q) ? '🤝' : ''}${esc(q.customer.name || q.visitTime || (q.customer.address || '').split(' ').slice(-2).join(' ') || '방문')}</span>`).join('')}
        ${list.length > 2 ? `<span class="more">+${list.length - 2}</span>` : ''}
      </button>`;
    }
    $('#cal').innerHTML = html;
    const sel = byDay[this.selected] || [];
    $('#dayTitle').textContent = `${fmtDate(this.selected)} 일정 ${sel.length}건`;
    $('#addBooking').textContent = `＋ ${parseYmd(this.selected).getMonth() + 1}/${parseYmd(this.selected).getDate()} 예약 등록`;
    $('#dayList').innerHTML = sel.length ? sel.map(q => quoteItem(q, { showAddr: true, actions: true })).join('') : '<div class="empty">일정이 없습니다.<br><span class="small">위 버튼이나 날짜를 눌러 예약을 바로 등록하세요.</span></div>';
    const up = evs.filter(q => q.visitDate >= todayStr && q.visitDate !== this.selected && q.status !== '시공완료').slice(0, 10); // 선택한 날짜 예약은 위 목록에만
    $('#upcoming').innerHTML = up.length ? up.map(q => quoteItem(q, { showAddr: true, actions: true })).join('') : `<div class="empty">${sel.length ? '선택한 날짜 외에 ' : ''}예정된 방문이 없습니다.</div>`;
  }
};
