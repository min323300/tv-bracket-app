/* 소개업체(제휴) 전용 예약 링크 · 소개비 정산
   - 업체마다 고유 코드를 만들고 문의 페이지 링크(ask/?ref=코드)를 전달
   - 그 링크로 들어온 문의는 시트 동기화 때 자동으로 고객 목록에 들어오고 소개업체가 붙음
   - 소개비는 '시공완료'된 건에만 생기며, 정산 완료 여부를 건별로 체크 */
const PARTNER_TYPES = ['이삿짐센터', '통신사', '입주청소업체', '인테리어', '기타']; // 업종
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0·O·1·I 제외

function normName(s) { return String(s || '').replace(/[\s()㈜·.\-_]|주식회사|\(주\)/g, '').toLowerCase(); }

/* 업체에 보내는 고객 이름: 첫 글자(성)만 남기고 가림 (길이와 상관없이 별표 2개). 한글이 아니면 '고객' */
function maskName(n) {
  n = String(n || '').trim();
  if (!/^[가-힣]/.test(n)) return '고객';
  return n.charAt(0) + (n.length === 2 ? '*' : '**');
}

const Partners = {
  list() { return Store.settings.partners || []; },
  get(id) { return id ? this.list().find(p => p.id === id) : null; },
  byCode(code) {
    const c = String(code || '').trim().toUpperCase();
    return c ? this.list().find(p => String(p.code).toUpperCase() === c) : null;
  },
  /* 고객이 직접 적은 업체명으로 찾기 (띄어쓰기·괄호 무시, 한쪽이 다른 쪽을 포함하면 같은 업체) */
  byName(name) {
    const n = normName(name);
    if (n.length < 2) return null;
    return this.list().find(p => { const m = normName(p.name); return m && (m === n || (m.length >= 2 && (n.includes(m) || m.includes(n)))); }) || null;
  },
  newCode() {
    let c;
    do { c = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); }
    while (this.byCode(c));
    return c;
  },
  /* 업체 전화번호로 코드 만들기: BSC + 번호 (010-1234-5678 → BSC12345678, 이미 쓰는 번호면 뒤에 B, C…) */
  codeFromPhone(phone, selfId) {
    const d = String(phone || '').replace(/\D/g, '').replace(/^010/, '').replace(/^0/, '');
    if (d.length < 7) return '';
    const base = 'BSC' + d;
    let c = base, i = 0;
    while (true) { const o = this.byCode(c); if (!o || o.id === selfId) return c; c = base + 'BCDEFGHJK'[i++]; }
  },
  cleanCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20); },
  /* 문의 페이지 주소: 앱 주소 기준 ask/?ref=코드 */
  link(p) {
    const base = location.protocol === 'file:' ? 'https://min323300.github.io/tv-bracket-app/' : location.origin + location.pathname.replace(/[^/]*$/, '');
    return base + 'ask/?ref=' + encodeURIComponent(p.code);
  },

  /* 업체용 실적 확인 링크: 업체마다 추측할 수 없는 키 + 구글 시트 스크립트 배포 ID */
  scriptId() {
    const m = String(Store.settings.sheet?.url || '').match(/\/macros\/s\/([A-Za-z0-9_-]+)\//);
    return m ? m[1] : '';
  },
  ensureViewKey(p) {
    if (p.viewKey) return p.viewKey;
    const a = new Uint8Array(12); crypto.getRandomValues(a);
    p.viewKey = Array.from(a, b => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 56]).join('');
    Store.data.meta.settingsAt = new Date().toISOString(); Store.save();
    return p.viewKey;
  },
  reportLink(p) {
    const sid = this.scriptId();
    if (!sid) return '';
    const base = location.protocol === 'file:' ? 'https://min323300.github.io/tv-bracket-app/' : location.origin + location.pathname.replace(/[^/]*$/, '');
    return `${base}partner/?k=${this.ensureViewKey(p)}&s=${sid}`;
  },

  /* 견적/예약에 소개업체 붙이기 ('' 이면 떼기). 소개비는 붙이는 순간의 업체 소개비로 고정 */
  assign(q, partnerId) {
    const p = this.get(partnerId);
    if (!p) { ['partnerId', 'partnerName', 'refFee', 'refPaid', 'refPaidDate'].forEach(k => delete q[k]); return; }
    if (q.partnerId !== p.id) { q.refFee = num(p.fee); q.refPaid = false; delete q.refPaidDate; }
    q.partnerId = p.id;
    q.partnerName = p.name;
    q.refCode = p.code;
    if (!q.source && p.source) q.source = p.source;
  },
  /* 관리 화면에 붙이는 소개업체 이름표 (고객에게 보내는 견적서에는 쓰지 않음)
     등록 업체 → 이름 / 코드만 있으면 → 미등록 코드 / 고객이 직접 적은 업체명 → (고객 입력) */
  refLabel(q) {
    if (q.partnerId) return q.partnerName || this.get(q.partnerId)?.name || '소개';
    if (q.refCode) return `미등록 코드 ${q.refCode}`;
    const typed = String(q.memo || '').match(/고객이 적은 소개 업체: ([^/]+)/);
    return typed ? `${typed[1].trim()} (고객 입력)` : '';
  },
  tag(q) { const t = this.refLabel(q); return t ? `<span class="badge ref">🤝 소개 · ${esc(t)}</span>` : ''; },
  fee(q) { return q.partnerId ? num(q.refFee) : 0; },
  /* 소개비가 생긴 건 = 소개업체가 있고 시공완료 */
  earned(q) { return !!q.partnerId && q.status === '시공완료'; },
  quotesOf(id) {
    return Store.list('quotes').filter(q => q.partnerId === id)
      .sort((a, b) => (b.visitDate || b.date || '').localeCompare(a.visitDate || a.date || ''));
  },
  stats(id) {
    const qs = this.quotesOf(id);
    const done = qs.filter(q => this.earned(q));
    const unpaid = done.filter(q => !q.refPaid);
    return {
      count: qs.filter(q => q.status !== '취소').length, done: done.length,
      unpaidCount: unpaid.length, unpaid: unpaid.reduce((a, q) => a + this.fee(q), 0),
      paid: done.filter(q => q.refPaid).reduce((a, q) => a + this.fee(q), 0),
      sales: done.reduce((a, q) => a + num(q.total), 0) // 이 업체 소개로 올린 시공 매출
    };
  },
  /* 전체 업체 합계 */
  totals() {
    const t = { done: 0, sales: 0, paid: 0, unpaid: 0, unpaidCount: 0 };
    this.list().forEach(p => { const st = this.stats(p.id); Object.keys(t).forEach(k => t[k] += st[k]); });
    return t;
  },
  /* 미정산 소개비를 한 번에 입금(정산) 완료로 표시 */
  async payAll(p, after) {
    const unpaid = this.quotesOf(p.id).filter(q => this.earned(q) && !q.refPaid);
    if (!unpaid.length) return;
    const sum = unpaid.reduce((a, q) => a + this.fee(q), 0);
    if (!(await confirmBox(`${p.name}에 소개비 ${won(sum)}(${unpaid.length}건)을 입금하셨나요?\n확인을 누르면 오늘 날짜로 입금 완료 처리됩니다.`))) return;
    const today = ymd(), now = new Date().toISOString();
    unpaid.forEach(q => { q.refPaid = true; q.refPaidDate = today; q.updatedAt = now; });
    Store.save(); toast(`${p.name} ${won(sum)} 입금 완료로 처리했습니다`);
    after && after();
  },
  unpaidTotal() {
    const us = Store.list('quotes').filter(q => this.earned(q) && !q.refPaid);
    return { count: us.length, amount: us.reduce((a, q) => a + this.fee(q), 0) };
  },

  /* 업체를 나중에 등록해도, 그 코드로 이미 들어온 문의에 자동으로 연결 */
  relink(p) {
    let n = 0;
    Store.data.quotes.forEach(q => {
      if (q.deleted || q.partnerId || !q.refCode || q.refCode.toUpperCase() !== p.code.toUpperCase()) return;
      this.assign(q, p.id); q.updatedAt = new Date().toISOString(); n++;
    });
    return n;
  },

  selectHtml(id, cur) {
    const ps = this.list();
    const lost = cur && !this.get(cur);
    return `<select class="input" id="${id}"><option value="">소개 없음</option>
      ${ps.map(p => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)} (${esc(p.code)})</option>`).join('')}
      ${lost ? `<option value="${esc(cur)}" selected>(삭제된 업체)</option>` : ''}</select>`;
  },

  /* ----- 문의 페이지로 들어온 문의 → 고객 목록 (시트 동기화 때 호출) ----- */
  importInquiries(list) {
    if (!Array.isArray(list) || !list.length) return 0;
    const d = Store.data, now = new Date().toISOString();
    let n = 0;
    list.forEach(inq => {
      if (!inq || !inq.id) return;
      const id = 'inq_' + String(inq.id).replace(/[^\w-]/g, '');
      if (d.quotes.some(r => r.id === id)) return; // 이미 가져옴(삭제한 것 포함)
      const p = this.byCode(inq.ref) || this.byName(inq.refName);
      let at = inq.at ? new Date(inq.at) : new Date();
      if (isNaN(at)) at = new Date();
      const day = ymd(at);
      const k = phoneKey(inq.phone);
      // 텔레그램 알림을 보고 이미 직접 등록한 고객이면 새로 만들지 않고 소개업체만 붙임
      const dup = k && d.quotes.find(q => !q.deleted && phoneKey(q.customer?.phone) === k && (q.createdAt || '') >= new Date(at.getTime() - 86400000).toISOString());
      if (dup) {
        if (!dup.partnerId && p) { this.assign(dup, p.id); dup.updatedAt = now; }
        if (!dup.refCode && inq.ref) { dup.refCode = this.cleanCode(inq.ref); dup.updatedAt = now; }
        // 다음 동기화 때 다시 보지 않도록 빈 표시만 남김
        d.quotes.push({ id, deleted: true, createdAt: now, updatedAt: now });
        return;
      }
      const inch = num((String(inq.size || '').match(/\d+/g) || []).pop());
      const sizeId = inch ? sizeIdForInch(inch) : '';
      const size = Store.settings.sizes.find(z => z.id === sizeId);
      // 문의 페이지가 요청사항 첫 줄에 적은 "작업: 커튼·블라인드 창문 2개, 기타 벽걸이 1개" (ask/ask.js jobLine)
      const work = (String(inq.memo || '').match(/^(추가 )?작업: .*/) || [''])[0];
      const cnt = re => num((work.match(re) || [])[1]);
      const windows = cnt(/커튼·블라인드 창문 (\d+)개/), hangs = cnt(/기타 벽걸이 (\d+)개/);
      const job = String(inq.size) === 'TV 없음' ? { job: 'curtain', windows, hangs } : { curtainAdd: windows, hangAdd: hangs };
      const memo = [
        (inq.date || inq.time) && `희망: ${[inq.date, inq.time].filter(Boolean).join(' ')}`,
        inq.bracket && `브라켓: ${inq.bracket}`, inq.wall && `벽: ${inq.wall}`,
        inq.memo && `요청: ${inq.memo}`,
        !p && inq.refName && `고객이 적은 소개 업체: ${inq.refName}`,
        num(inq.photos) && `사진 ${num(inq.photos)}장(텔레그램)`
      ].filter(Boolean).join(' / ');
      const q = Object.assign(newQuote(), {
        id, createdAt: now, updatedAt: now, date: day, status: '상담중', booking: true,
        customer: { name: String(inq.name || ''), phone: fmtPhone(inq.phone), address: String(inq.address || '') },
        ...job, tvModel: job.job ? '' : String(inq.model || ''), sizeId: size ? size.id : '', bookingAmount: 0, total: 0, lines: [],
        calc: { subtotal: 0, discount: 0, net: 0, supply: 0, vat: 0, total: 0, vatMode: 'none', sizeLabel: job.job ? noTvName(job) : size ? size.label : '크기 미정', wallName: '' },
        memo, source: '', inquiry: true, unread: true, conditions: ''
      });
      if (inq.ref) q.refCode = this.cleanCode(inq.ref);
      if (p) this.assign(q, p.id);
      if (!q.source) q.source = p ? '' : (Store.settings.sources.includes('네이버') ? '네이버' : '');
      q.no = Store.nextQuoteNo(day);
      d.quotes.push(q);
      n++;
    });
    return n;
  }
};

/* ----- 화면: 소개업체 목록 · 업체별 소개 내역/정산 ----- */
const PartnersView = {
  render(el) {
    const s = Store.settings, ps = Partners.list(), tot = Partners.unpaidTotal(), all = Partners.totals();
    const orphan = Store.list('quotes').filter(q => q.refCode && !q.partnerId);
    el.innerHTML = `
      <section class="card">
        <h2>🤝 소개업체 전용 예약 링크</h2>
        <p class="small muted">업체마다 전용 링크를 만들어 전달하세요. 고객이 그 링크로 문의하면 <b>자동으로 그 업체 소개 고객</b>으로 기록되고, 시공 완료되면 소개비가 쌓입니다. 일반 링크로 온 고객에게는 "어느 업체의 소개로 오셨나요?" 칸이 보입니다.</p>
        <div class="stats mt">
          <div class="stat"><small>등록 업체</small><b>${ps.length}곳</b></div>
          <div class="stat"><small>소개 시공 실적</small><b>${all.done}건</b><small>매출 ${won(all.sales)}</small></div>
          <div class="stat"><small>나갈 소개비 (미정산)</small><b style="color:var(--orange-dark,#ea580c)">${won(tot.amount)}</b><small>${tot.count}건</small></div>
          <div class="stat"><small>지급한 소개비 (입금 완료)</small><b>${won(all.paid)}</b></div>
        </div>
        <div class="money-row mt"><span>새 업체 기본 소개비<br><small class="muted">시공 완료 1건당</small></span><input class="input money" id="refFee" value="${moneyVal(s.refFee)}"></div>
        <button class="btn primary block mt" id="addPartner">＋ 소개업체 추가</button>
      </section>
      ${ps.length ? `<div class="chips" id="ptFilter" style="margin-bottom:10px">
        ${['', ...PARTNER_TYPES].map(t => { const c = t ? ps.filter(p => (p.type || '기타') === t).length : ps.length;
          return t && !c ? '' : `<button type="button" class="chip sm ${this.type === t ? 'on' : ''}" data-ptype="${esc(t)}">${t ? esc(t) : '전체'} ${c}</button>`; }).join('')}
      </div>` : ''}
      <div class="list">
        ${ps.filter(p => !this.type || (p.type || '기타') === this.type).map(p => {
          const st = Partners.stats(p.id);
          const open = this.opened.has(p.id);
          return `<div class="card partner">
            <button type="button" class="p-head" data-ptoggle="${esc(p.id)}" aria-expanded="${open}">
              <span style="flex:1;min-width:0"><b style="font-size:18px">${esc(p.name)}</b> <span class="badge src">${esc(p.type || '기타')}</span>
                <span class="small muted" style="display:block">${NewInq.list().filter(q => q.partnerId === p.id).length ? `<b class="new-dot">🆕 새 문의 ${NewInq.list().filter(q => q.partnerId === p.id).length}</b> · ` : ''}시공 ${st.done}건${st.unpaid ? ` · <b style="color:var(--orange-dark,#ea580c)">미정산 ${won(st.unpaid)}</b>` : ''}</span></span>
              <span class="p-arrow">${open ? '▲' : '▼'}</span></button>
            <div class="p-body" ${open ? '' : 'hidden'}>
            <div class="small muted mt">코드 ${esc(p.code)}${p.phone ? ' · ' + esc(p.phone) : ''}</div>
            <table class="lines mt small">
              <tr><td>실적 (시공 완료)</td><td><b>${st.done}건</b>${st.count > st.done ? ` <small class="muted">/ 진행 중 ${st.count - st.done}건</small>` : ''}</td></tr>
              <tr><td>소개로 올린 매출</td><td>${won(st.sales)}</td></tr>
              <tr><td>소개비 합계 <small class="muted">(${won(p.fee)}/건)</small></td><td>${won(st.paid + st.unpaid)}</td></tr>
              <tr><td>└ 입금 완료</td><td>${won(st.paid)}</td></tr>
              <tr><td>└ 나갈 돈 (미정산)</td><td style="color:var(--orange-dark,#ea580c);font-weight:700">${won(st.unpaid)}${st.unpaidCount ? ` (${st.unpaidCount}건)` : ''}</td></tr>
            </table>
            ${p.account ? `<div class="row small mt" style="background:#f7f7f7;padding:8px 10px;border-radius:10px">
              <span style="flex:1">💳 ${esc([p.bank, p.account].filter(Boolean).join(' '))}${p.holder ? `<br><small class="muted">예금주 ${esc(p.holder)}</small>` : ''}</span>
              <button class="btn sm" data-pacct="${esc(p.id)}">계좌 복사</button></div>` : '<div class="small muted mt">💳 계좌 미등록 · ✏️ 수정에서 은행·계좌·예금주 입력</div>'}
            ${st.unpaid ? `<button class="btn sm primary block mt" data-ppay="${esc(p.id)}">💰 ${won(st.unpaid)} 입금 처리</button>` : ''}
            <button class="btn sm block mt" data-pwork="${esc(p.id)}">＋ 소개 시공 직접 입력 (설치비·소개비)</button>
            <div class="link-group cust mt"><small>🙋 손님용 · 업체가 손님에게 전달</small>
              <div class="grid2"><button class="btn sm" data-copy="${esc(p.id)}">🔗 예약 링크</button>
              <a class="btn sm" href="#partner/${esc(p.id)}">📱 QR·상세</a></div></div>
            <div class="link-group biz mt"><small>📊 업체용 · 업체 사장님만 보는 실적·입금 확인</small>
              <button class="btn sm block" data-plink="${esc(p.id)}">📊 실적 확인 링크 보내기</button></div>
            <div class="grid2 mt">
              <button class="btn sm" data-pedit="${esc(p.id)}">✏️ 수정</button>
              <button class="btn sm danger" data-pdel="${esc(p.id)}">🗑️ 삭제</button>
            </div>
            </div>
          </div>`;
        }).join('') || '<div class="empty">아직 등록한 소개업체가 없습니다.<br>위의 [소개업체 추가]로 이삿짐센터·통신사·입주청소 업체 등을 등록하세요.</div>'}
      </div>
      ${orphan.length ? `<section class="card"><h2>등록 안 된 코드로 들어온 문의</h2>
        <p class="small muted">이 코드로 업체를 추가하면 자동으로 연결됩니다.</p>
        <div class="list">${orphan.map(q => quoteItem(q)).join('')}</div></section>` : ''}`;
    bindMoneyInputs(el);
    $('#refFee', el).oninput = e => { s.refFee = num(e.target.value); this.touch(); };
    $('#addPartner', el).onclick = () => this.edit(null, () => this.render(el));
    el.onclick = e => {
      const tg = e.target.closest('[data-ptoggle]');
      if (tg) {
        const pid = tg.dataset.ptoggle, open = !this.opened.has(pid);
        if (open) this.opened.add(pid); else this.opened.delete(pid);
        tg.setAttribute('aria-expanded', open);
        tg.querySelector('.p-arrow').textContent = open ? '▲' : '▼';
        tg.nextElementSibling.hidden = !open;
        return;
      }
      const id = e.target.closest('[data-copy]')?.dataset.copy;
      if (id) this.share(Partners.get(id));
      const t = e.target.closest('[data-ptype]');
      if (t) { this.type = t.dataset.ptype; this.render(el); }
      const ed = e.target.closest('[data-pedit]')?.dataset.pedit;
      if (ed) this.edit(ed, () => this.render(el));
      const dl = e.target.closest('[data-pdel]')?.dataset.pdel;
      if (dl) this.drop(Partners.get(dl), () => this.render(el));
      const ac = e.target.closest('[data-pacct]')?.dataset.pacct;
      if (ac) this.copyAccount(Partners.get(ac));
      const pl = e.target.closest('[data-plink]')?.dataset.plink;
      if (pl) this.shareReportLink(Partners.get(pl));
      const pp = e.target.closest('[data-ppay]')?.dataset.ppay;
      if (pp) Partners.payAll(Partners.get(pp), () => this.render(el));
      const wk = e.target.closest('[data-pwork]')?.dataset.pwork;
      if (wk) this.addWork(Partners.get(wk), () => this.render(el));
    };
  },
  type: '',
  opened: new Set(), // 펼쳐 둔 업체 (기본은 모두 접힘)

  /* 업체 삭제: 링크는 더 이상 업체로 연결되지 않고, 지난 소개 기록은 업체명 그대로 남음 */
  async drop(p, after) {
    if (!p) return;
    const st = Partners.stats(p.id);
    const msg = [`"${p.name}"을(를) 삭제할까요?`, '이 업체 링크로 들어온 문의는 더 이상 업체로 연결되지 않습니다.',
      st.count && `이미 기록된 소개 ${st.count}건은 고객 목록에 업체명 그대로 남습니다.`,
      st.unpaid && `⚠ 아직 정산 안 한 소개비 ${won(st.unpaid)}(${st.unpaidCount}건)이 있습니다. 삭제하면 업체 화면에서 정산할 수 없으니 먼저 정산하세요.`].filter(Boolean).join('\n');
    if (!(await confirmBox(msg))) return;
    const s = Store.settings;
    s.partners = s.partners.filter(x => x.id !== p.id);
    this.touch(); toast('삭제했습니다');
    if (location.hash.startsWith('#partner/')) location.hash = '#partners';
    else after && after();
  },

  touch() { Store.data.meta.settingsAt = new Date().toISOString(); Store.save(); },

  async share(p) {
    if (!p) return;
    const link = Partners.link(p);
    const text = `[손님용] ${p.name} 고객 전용 TV 설치 예약 링크입니다.\n손님께 이 링크를 보내 주시면 ${p.name} 소개 고객으로 접수됩니다.\n${link}`;
    await copyText(link);
    if (DocView.isMobile() && navigator.share) { try { await navigator.share({ text }); return; } catch { /* 취소 */ } }
    toast('손님용 예약 링크를 복사했습니다. 업체에 카톡·문자로 보내 주세요');
  },

  /* 업체 사장님용 실적 확인 링크: 한 번 보내면 언제든 실적·입금 내역을 볼 수 있음 */
  async shareReportLink(p) {
    if (!p) return;
    const link = Partners.reportLink(p); // 키는 앱에서 바로 만들어짐 → 기다림 없이 창을 띄움
    if (!link) { toast('먼저 설정에서 구글 시트를 연결해 주세요 (실적은 시트에서 읽어 옵니다)'); return; }
    const co = Store.settings.company.name;
    const text = `[${co}] ${p.name} 사장님 전용 소개 실적·소개비 확인 링크입니다.\n소개해 주신 고객의 시공 현황과 입금 내역을 언제든 보실 수 있어요. (다른 분께는 공유하지 마세요)\n${link}`;
    const mobile = DocView.isMobile() && navigator.share;
    openModal(`
      <h2>📊 ${esc(p.name)} 실적 확인 링크</h2>
      <p class="small muted">${esc(p.name)} 사장님께만 보내세요. 한 번 보내면 언제든 실적·입금 내역을 볼 수 있어요.</p>
      <div class="small" style="background:#eef4ff;border-radius:10px;padding:10px;white-space:pre-wrap;word-break:break-all">${esc(text)}</div>
      <p class="small mt" id="rlState" style="color:#888">⏳ 시트에 링크를 등록하는 중… (복사는 지금 해도 됩니다)</p>
      <div class="grid2 mt">
        <button type="button" class="btn ${mobile ? '' : 'primary'}" data-a="copy">📋 복사</button>
        ${mobile ? '<button type="button" class="btn primary" data-a="share">📤 카톡으로 보내기</button>' : '<button type="button" class="btn" data-a="close">닫기</button>'}
      </div>
      ${mobile ? '<button type="button" class="btn block mt" data-a="close">닫기</button>' : '<p class="small muted mt">복사한 뒤 PC 카카오톡 채팅방에 Ctrl+V 하세요.</p>'}`, sheet => {
      sheet.onclick = async e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'close') closeModal();
        if (a === 'copy') { await copyText(text); toast(`${p.name} 실적 확인 링크를 복사했습니다`); }
        if (a === 'share') { try { await navigator.share({ text }); } catch { /* 취소 */ } }
      };
    });
    // 시트 등록·스크립트 버전 확인은 뒤에서
    const ok = await this.checkScript(p);
    const st = $('#rlState');
    if (ok && st) { st.textContent = '✓ 링크 준비 완료'; st.style.color = '#16a34a'; }
  },

  /* 구글 스크립트가 실적 페이지를 지원하는 새 버전인지 확인 (예전 버전이면 업데이트 방법 안내) */
  async checkScript(p) {
    const url = Store.settings.sheet.url;
    try {
      // 새 키를 시트에 먼저 올림. 자동 동기화가 돌고 있으면 끝날 때까지 기다렸다가 한 번 더 올림
      if (typeof Sync !== 'undefined' && Sync.run) {
        for (let i = 0; i < 30 && Sync.busy; i++) await new Promise(r => setTimeout(r, 500));
        await Sync.run(false);
      }
      const d = await (await fetch(`${url}?k=${encodeURIComponent(p.viewKey)}`)).json();
      if (d.ok && d.partner && d.v >= 2) return true;
      if (d.ok && d.partner) { this.scriptGuide(); return false; } // 예전 버전(느림) → 새 버전 안내
      if (d.msg || d.error === undefined) { this.scriptGuide(); return false; }
      return true; // 아직 반영 전이어도 링크는 그대로 쓸 수 있음 (다음 동기화 때 반영)
    } catch { return true; } // 인터넷이 안 되면 링크만 먼저 보냄
  },
  scriptGuide() {
    openModal(`
      <h2>⚙️ 구글 스크립트 업데이트가 필요해요 (처음 한 번)</h2>
      <p class="small">업체 실적 페이지는 구글 시트에서 내용을 읽어 옵니다. 시트에 붙여 둔 스크립트를 새 버전으로 바꿔 주세요.</p>
      <ol class="small" style="padding-left:18px;line-height:1.8">
        <li>구글 시트 "TV설치 관리" → [확장 프로그램] → [Apps Script]</li>
        <li>Code.gs 내용을 전부 지우고, 아래 [새 코드 복사]로 복사한 내용을 붙여넣기</li>
        <li>맨 위 <b>SECRET_TOKEN</b> 을 원래 쓰던 비밀 키로 바꾸고 저장 (💾)</li>
        <li>[배포] → [배포 관리] → ✏️ 연필 → 버전: <b>새 버전</b> → [배포] (주소는 그대로)</li>
        <li>앱으로 돌아와 [실적 확인 링크 보내기]를 다시 누르기</li>
      </ol>
      <button type="button" class="btn primary block" data-a="code">📋 새 코드 복사</button>
      <button type="button" class="btn block mt" data-a="close">닫기</button>`, sheet => {
      sheet.onclick = async e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'close') closeModal();
        if (a === 'code') {
          try {
            const code = await (await fetch('apps-script/Code.gs', { cache: 'no-store' })).text();
            await copyText(code.replace("const SECRET_TOKEN = '여기에-나만-아는-비밀키-입력';", `const SECRET_TOKEN = '${Store.settings.sheet.token.replace(/'/g, "\\'")}';`));
            toast('새 코드를 복사했습니다 (비밀 키도 이미 들어 있어요)');
          } catch { toast('코드를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요'); }
        }
      };
    });
  },

  edit(id, after) {
    const s = Store.settings, old = Partners.get(id);
    const p = old ? { ...old } : { id: '', name: '', code: Partners.newCode(), fee: num(s.refFee), phone: '', type: this.type || '이삿짐센터', memo: '', bank: '', account: '', holder: '' };
    if (!p.type) p.type = PARTNER_TYPES.includes(p.source) ? p.source : '기타';
    openModal(`
      <h2>${old ? '✏️ 소개업체 수정' : '🤝 소개업체 추가'}</h2>
      <div class="field"><span class="lbl">업종</span>
        <div class="chips" id="pType">${PARTNER_TYPES.map(t => `<button type="button" class="chip sm ${p.type === t ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
      <label class="field"><span>업체명</span><input class="input" id="pName" value="${esc(p.name)}" placeholder="예: 의정부 OO이삿짐센터"></label>
      <label class="field"><span>업체 전화번호 (입력하면 링크 코드가 자동으로 만들어져요)</span><input class="input" id="pPhone" type="tel" inputmode="tel" value="${esc(p.phone)}" placeholder="010-0000-0000"></label>
      <div class="grid2">
        <label class="field"><span>링크 코드</span><input class="input" id="pCode" value="${esc(p.code)}" autocapitalize="characters" autocomplete="off"></label>
        <label class="field"><span>소개비 (시공 1건당)</span><input class="input money" id="pFee" value="${moneyVal(p.fee)}"></label>
      </div>
      <div class="grid2">
        
      </div>
      <div class="field"><span class="lbl">소개비 받을 계좌 <small class="muted">(이 기기와 내 구글 시트에만 저장)</small></span>
        <div class="grid2">
          <input class="input" id="pBank" value="${esc(p.bank || '')}" placeholder="은행 (예: 국민)">
          <input class="input" id="pHolder" value="${esc(p.holder || '')}" placeholder="예금주">
        </div>
        <input class="input mt" id="pAccount" inputmode="numeric" value="${esc(p.account || '')}" placeholder="계좌번호">
      </div>
      <label class="field"><span>메모</span><input class="input" id="pMemo" value="${esc(p.memo)}"></label>
      <p class="small muted" id="pLink"></p>
      <div class="grid2 mt">
        <button type="button" class="btn" data-a="close">닫기</button>
        <button type="button" class="btn primary" data-a="save">✓ 저장</button>
        ${old ? '<button type="button" class="btn danger" data-a="del" style="grid-column:1/-1">🗑️ 업체 삭제</button>' : ''}
      </div>`, sheet => {
      bindMoneyInputs(sheet);
      const showLink = () => { $('#pLink', sheet).textContent = '링크: ' + Partners.link({ code: Partners.cleanCode($('#pCode', sheet).value) || 'CODE' }); };
      showLink();
      // 새 업체이거나 코드를 직접 고치지 않았으면 전화번호를 따라 코드가 바뀜 (이미 보낸 링크가 있는 업체는 그대로)
      let auto = !old || !Partners.stats(old.id).count && (old.code === Partners.codeFromPhone(old.phone, old.id) || !old.phone);
      $('#pCode', sheet).oninput = () => { auto = false; showLink(); };
      $('#pPhone', sheet).oninput = e => {
        if (!auto) return;
        const c = Partners.codeFromPhone(e.target.value, p.id);
        if (c) { $('#pCode', sheet).value = c; showLink(); }
      };
      if (!old) setTimeout(() => { if (!sheet.contains(document.activeElement)) $('#pName', sheet).focus(); }, 50);
      sheet.onclick = async e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'close') closeModal();
        const tb = e.target.closest('[data-t]');
        if (tb) { p.type = tb.dataset.t; $$('[data-t]', sheet).forEach(b => b.classList.toggle('on', b === tb)); return; }
        if (a === 'del') { closeModal(); this.drop(old, after); return; }
        if (a !== 'save') return;
        const name = $('#pName', sheet).value.trim();
        const code = Partners.cleanCode($('#pCode', sheet).value);
        if (!name) { toast('업체명을 입력하세요'); $('#pName', sheet).focus(); return; }
        if (code.length < 2) { toast('코드는 영문·숫자 2자 이상으로 입력하세요'); $('#pCode', sheet).focus(); return; }
        const same = Partners.byCode(code);
        if (same && same.id !== p.id) { toast(`"${same.name}"이(가) 이미 쓰는 코드입니다`); return; }
        if (old && old.code !== code && Partners.stats(old.id).count &&
          !(await confirmBox(`코드를 바꾸면 이미 업체에 보낸 예전 링크(${old.code})는 이 업체로 연결되지 않습니다. 바꿀까요?`))) return;
        Object.assign(p, { name, code, fee: num($('#pFee', sheet).value), phone: fmtPhone($('#pPhone', sheet).value.trim()), type: p.type, source: p.type, memo: $('#pMemo', sheet).value.trim(),
          bank: $('#pBank', sheet).value.trim(), holder: $('#pHolder', sheet).value.trim(), account: $('#pAccount', sheet).value.trim() });
        if (p.type !== '기타' && !s.sources.includes(p.type)) s.sources.push(p.type); // 문의 경로 통계에도 업종별로 잡히게
        if (old) Object.assign(old, p);
        else { p.id = 'p' + uid(); p.createdAt = new Date().toISOString(); s.partners.push(p); }
        // 업체명이 바뀌면 기존 기록의 표시 이름도 맞춤
        Store.data.quotes.forEach(q => { if (!q.deleted && q.partnerId === p.id && q.partnerName !== p.name) { q.partnerName = p.name; q.updatedAt = new Date().toISOString(); } });
        const linked = Partners.relink(old || p);
        this.touch();
        closeModal();
        toast(old ? '저장했습니다' : `추가했습니다${linked ? ` · 기존 문의 ${linked}건 연결` : ''}. [링크 복사]로 업체에 보내세요`);
        after && after();
      };
    });
  },

  renderDetail(el, id) {
    const p = Partners.get(id);
    if (!p) { el.innerHTML = '<div class="empty">업체를 찾을 수 없습니다. <a href="#partners">목록으로</a></div>'; return; }
    const qs = Partners.quotesOf(p.id), st = Partners.stats(p.id);
    const unpaid = qs.filter(q => Partners.earned(q) && !q.refPaid);
    $('#pageTitle').textContent = p.name;
    el.innerHTML = `
      <a class="btn sm" href="#partners" style="margin-bottom:10px">◀ 소개업체 목록</a>
      <section class="card">
        <div class="row"><h2 style="flex:1;margin:0">${esc(p.name)} <span class="badge src">${esc(p.type || '기타')}</span></h2><button class="btn sm" id="pEdit">✏️ 수정</button><button class="btn sm danger" id="pDel" aria-label="업체 삭제">🗑️ 삭제</button></div>
        <div class="small muted mt">코드 <b>${esc(p.code)}</b> · 소개비 ${won(p.fee)}/건${p.phone ? ` · <a href="tel:${phoneKey(p.phone)}">${esc(p.phone)}</a>` : ''}${p.memo ? `<br>${esc(p.memo)}` : ''}</div>
        ${p.account ? `<div class="row small mt" style="background:#f7f7f7;padding:8px 10px;border-radius:10px">
          <span style="flex:1">💳 ${esc([p.bank, p.account, p.holder && '(' + p.holder + ')'].filter(Boolean).join(' '))}</span>
          <button class="btn sm" id="pAcct">계좌 복사</button></div>` : '<div class="small muted mt">💳 계좌 미등록 · ✏️ 수정에서 입력</div>'}
        <div class="qr-box mt">
          <img id="pQr" alt="${esc(p.name)} 전용 예약 QR코드">
          <p class="small muted">휴대폰 카메라로 찍으면 바로 문의 페이지가 열려요</p>
          <div class="grid2"><button class="btn sm" id="pQrSave">⬇️ QR 저장</button><button class="btn sm" id="pQrShare">📤 QR 보내기</button></div>
        </div>
        <div class="row mt" style="background:var(--orange-soft,#fff3e8);padding:8px 10px;border-radius:10px;gap:8px">
          <span class="small" style="flex:1;word-break:break-all" id="pLinkText">${esc(Partners.link(p))}</span>
          <button class="btn sm primary" id="pCopyLink">링크 복사</button>
        </div>
        <button class="btn block mt" id="pShare">🙋 손님용 예약 링크 보내기</button>
        <div class="link-group biz mt"><small>📊 업체용 · 업체 사장님만 보는 실적·입금 확인 페이지</small>
          <button class="btn block" id="pBizLink">📊 실적 확인 링크 보내기</button>
          <button class="btn sm block mt" id="pReport">🖼 실적 카드 이미지로 보내기</button></div>
        <div class="stats mt">
          <div class="stat"><small>실적 (시공 완료)</small><b>${st.done}건</b><small>소개 ${st.count}건 중</small></div>
          <div class="stat"><small>소개로 올린 매출</small><b>${won(st.sales)}</b></div>
          <div class="stat"><small>나갈 소개비 (미정산)</small><b style="color:var(--orange-dark,#ea580c)">${won(st.unpaid)}</b><small>${st.unpaidCount}건</small></div>
          <div class="stat"><small>입금 완료</small><b>${won(st.paid)}</b></div>
        </div>
        ${st.paid ? `<button class="btn block mt" id="pLastCard">🧾 마지막 입금 확인 카드 보내기</button>` : ''}
        ${unpaid.length ? `<div class="grid2 mt">
          <button class="btn" id="pCopy">📋 정산 문구</button>
          <button class="btn primary" id="pPayAll">💰 ${won(st.unpaid)} 입금 처리</button></div>` : ''}
      </section>
      <section class="card">
        <h2>소개 고객 (${qs.length}건)</h2>
        <button class="btn primary block" id="pAddWork" style="margin-bottom:10px">＋ 소개 시공 직접 입력 (설치비·소개비)</button>
        <div class="list">${qs.map(q => `
          <div class="item-wrap">${quoteItem(q)}
            <div class="row small ref-row">
              ${Partners.earned(q)
                ? `<span>소개비 <input class="input money" data-fee="${esc(q.id)}" value="${moneyVal(q.refFee)}" style="width:96px;min-height:36px;display:inline-block"></span>
                   <span class="spacer"></span>
                   ${q.refPaid ? `<button type="button" class="btn sm" data-pcard="${esc(q.id)}" style="min-height:36px">🧾 카드</button>` : ''}
                   <label class="check" style="margin:0"><input type="checkbox" data-paid="${esc(q.id)}" ${q.refPaid ? 'checked' : ''}> 입금 완료${q.refPaidDate ? ` <small class="muted">${esc(q.refPaidDate.slice(5).replace('-', '/'))}</small>` : ''}</label>`
                : `<span class="muted">${q.status === '취소' ? '취소된 건 · 소개비 없음' : `시공 완료되면 소개비 ${won(q.refFee)}`}</span>`}
            </div></div>`).join('') || '<div class="empty">아직 이 링크로 들어온 고객이 없습니다.</div>'}</div>
      </section>`;
    bindMoneyInputs(el);
    $('#pEdit', el).onclick = () => this.edit(p.id, () => App.render(true));
    $('#pDel', el).onclick = () => this.drop(p);
    $('#pShare', el).onclick = () => this.share(p);
    $('#pReport', el).onclick = () => this.showReportCard(p);
    $('#pBizLink', el).onclick = () => this.shareReportLink(p);
    $('#pAddWork', el).onclick = () => this.addWork(p, () => this.renderDetail(el, id));
    $('#pCopyLink', el).onclick = async () => { await copyText(Partners.link(p)); toast('링크를 복사했습니다'); };
    const qrCv = this.qrCard(p);
    if (qrCv) $('#pQr', el).src = qrCv.toDataURL('image/png');
    else $('#pQr', el).closest('.qr-box').hidden = true;
    const qrBlob = () => new Promise(r => qrCv.toBlob(r, 'image/jpeg', 0.95));
    const qrName = `QR_${p.name.replace(/[\\/:*?"<>|\s]+/g, '_')}.jpg`;
    $('#pQrSave', el).onclick = async () => { downloadBlob(await qrBlob(), qrName); toast('QR 이미지를 저장했습니다'); };
    if (!DocView.isMobile()) $('#pQrShare', el).textContent = '📋 QR 이미지 복사';
    $('#pQrShare', el).onclick = () => this.sendImage(qrCv, qrName);
    const ac = $('#pAcct', el);
    if (ac) ac.onclick = () => this.copyAccount(p);
    const payAll = $('#pPayAll', el);
    if (payAll) payAll.onclick = () => Partners.payAll(p, () => this.renderDetail(el, id));
    const cp = $('#pCopy', el);
    if (cp) cp.onclick = async () => { await copyText(this.settleText(p, unpaid)); toast('정산 내역을 복사했습니다'); };
    const last = $('#pLastCard', el);
    if (last) last.onclick = () => {
      const paid = qs.filter(q => Partners.earned(q) && q.refPaid);
      const d = paid.map(q => q.refPaidDate || '').sort().pop();
      this.showPaidCard(p, paid.filter(q => (q.refPaidDate || '') === d));
    };
    el.onclick = e => {
      const c = e.target.closest('[data-pcard]')?.dataset.pcard;
      if (c) { const q = Store.get('quotes', c); if (q) this.showPaidCard(p, [q]); }
    };
    el.onchange = e => { // 다시 그려도 중복 등록되지 않게 onchange 사용
      const t = e.target;
      const q = Store.get('quotes', t.dataset.paid || t.dataset.fee || '');
      if (!q) return;
      if (t.dataset.paid) { q.refPaid = t.checked; if (t.checked) q.refPaidDate = ymd(); else delete q.refPaidDate; }
      else q.refFee = num(t.value);
      Store.upsert('quotes', q);
      this.renderDetail(el, id);
    };
  },

  /* 업체 링크를 거치지 않은 소개 건(전화로 받은 일 등)을 직접 기록: 시공완료 건으로 저장 → 매출·소개비에 반영 */
  addWork(p, after) {
    if (!p) return;
    const s = Store.settings;
    openModal(`
      <h2>＋ ${esc(p.name)} 소개 시공 입력</h2>
      <p class="small muted">저장하면 <b>시공 완료</b> 건으로 매출에 들어가고, 소개비는 이 업체 미정산에 쌓입니다.<br>⚠ 이미 구글 시트 '앱으로가져오기'로 넣은 건은 매출이 두 번 잡히니 다시 입력하지 마세요.</p>
      <div class="grid2">
        <label class="field"><span>시공 날짜</span><input class="input" type="date" id="wkDate" value="${ymd()}"></label>
        <label class="field"><span>상태</span><select class="input" id="wkStatus"><option>시공완료</option><option>예약완료</option></select></label>
      </div>
      <label class="field"><span>고객명</span><input class="input" id="wkName" placeholder="이름 (모르면 비워도 됨)"></label>
      <label class="field"><span>연락처</span><input class="input" type="tel" id="wkPhone" placeholder="010-0000-0000"></label>
      <label class="field"><span>설치 주소 (아파트명)</span><input class="input" id="wkAddr" placeholder="예) 성북 힐스테이트"></label>
      <div class="field"><span class="lbl">TV 크기</span>
        <div class="chips" id="wkSizes">${s.sizes.map(z => `<button type="button" class="chip sm" data-size="${z.id}">${esc(z.label)}</button>`).join('')}</div>
      </div>
      <div class="grid2">
        <label class="field"><span>설치비 (받은 금액)</span><input class="input money" id="wkAmount" placeholder="0"></label>
        <label class="field"><span>소개비 (업체 수당)</span><input class="input money" id="wkFee" value="${moneyVal(p.fee)}"></label>
      </div>
      <label class="check"><input type="checkbox" id="wkPaid"> 소개비 이미 보냄 (정산 완료)</label>
      <label class="field"><span>메모</span><input class="input" id="wkMemo" placeholder="예) 75인치, 콘크리트 타공"></label>
      <div class="grid2 mt">
        <button type="button" class="btn" data-a="close">닫기</button>
        <button type="button" class="btn primary" data-a="save">✓ 저장</button>
      </div>`, sheet => {
      bindMoneyInputs(sheet);
      let sizeId = '';
      $('#wkSizes', sheet).onclick = e => {
        const b = e.target.closest('[data-size]'); if (!b) return;
        sizeId = sizeId === b.dataset.size ? '' : b.dataset.size;
        $$('[data-size]', sheet).forEach(x => x.classList.toggle('on', x.dataset.size === sizeId));
      };
      sheet.addEventListener('click', e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'close') closeModal();
        if (a !== 'save') return;
        const v = id => $(id, sheet).value.trim();
        const date = v('#wkDate'), amt = num(v('#wkAmount'));
        if (!date) { toast('날짜를 선택해 주세요'); return; }
        if (!amt) { toast('설치비를 입력해 주세요'); $('#wkAmount', sheet).focus(); return; }
        const size = s.sizes.find(z => z.id === sizeId);
        const q = Object.assign(newQuote(), { status: v('#wkStatus'), conditions: '', booking: true, date });
        q.customer = { name: v('#wkName'), phone: fmtPhone(v('#wkPhone')), address: v('#wkAddr') };
        q.visitDate = date; q.memo = v('#wkMemo');
        q.sizeId = size ? size.id : '';
        q.bookingAmount = amt; q.total = amt;
        q.lines = [{ name: `설치 비용${size ? ` (${size.label})` : ''}`, qty: 1, unit: amt, amount: amt }];
        q.calc = { subtotal: amt, discount: 0, net: amt, supply: amt, vat: 0, total: amt, vatMode: 'none', sizeLabel: size ? size.label : '크기 미정', wallName: '' };
        if (q.status === '시공완료') q.doneDate = date;
        Partners.assign(q, p.id);
        q.refFee = num(v('#wkFee'));
        if ($('#wkPaid', sheet).checked) { q.refPaid = true; q.refPaidDate = ymd(); }
        q.no = Store.nextQuoteNo(date);
        Store.upsert('quotes', q);
        closeModal();
        toast(`${p.name} 소개 건을 저장했습니다 (설치비 ${won(amt)} · 소개비 ${won(q.refFee)})`);
        after && after();
      });
    });
  },

  /* 업체 매장에 붙이거나 보낼 QR 카드 이미지 (인터넷 없이 기기에서 바로 만듦) */
  qrCard(p) {
    if (typeof qrcode === 'undefined') return null;
    const link = Partners.link(p);
    const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
    const n = qr.getModuleCount(), W = 720, cell = Math.floor(480 / n), qs = cell * n, top = 140 + cell * 4; // 위아래 여백(4칸)이 있어야 잘 읽힘
    const cv = document.createElement('canvas'); cv.width = W; cv.height = top + qs + cell * 4 + 165;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, cv.height);
    g.fillStyle = '#f97316'; g.fillRect(0, 0, W, 14);
    g.textAlign = 'center'; g.fillStyle = '#222';
    const font = (w, s) => `${w} ${s}px -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
    g.font = font(800, 40); g.fillText('벽걸이 TV 설치 간편 문의', W / 2, 78);
    g.font = font(600, 26); g.fillStyle = '#ea580c'; g.fillText(`${p.name} 고객 전용`, W / 2, 122);
    const x0 = (W - qs) / 2;
    g.fillStyle = '#111';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(x0 + c * cell, top + r * cell, cell, cell);
    g.fillStyle = '#444'; g.font = font(600, 26);
    g.fillText('📷 카메라로 찍으면 바로 문의할 수 있어요', W / 2, top + qs + cell * 4 + 30);
    g.fillStyle = '#888'; g.font = font(400, 20);
    g.fillText(link, W / 2, top + qs + cell * 4 + 70);
    const co = Store.settings.company;
    g.fillStyle = '#222'; g.font = font(700, 24);
    g.fillText([co.name, co.phone].filter(Boolean).join(' · '), W / 2, top + qs + cell * 4 + 125);
    return cv;
  },

  /* 업체에 보내는 카드 이미지 (견적서 카드처럼 머리글·표·합계). mode: 'paid' 입금 확인 / 'report' 실적 안내 */
  async partnerCanvas(p, mode, qs) {
    const co = Store.settings.company, st = Partners.stats(p.id);
    const md = d => d ? d.slice(5).replace('-', '/') : '';
    const paid = mode === 'paid';
    const rows = qs.slice().sort((a, b) => (a.doneDate || a.visitDate || a.date || '').localeCompare(b.doneDate || b.visitDate || b.date || ''));
    const sum = rows.reduce((a, q) => a + Partners.fee(q), 0);
    const date = paid ? (rows.map(q => q.refPaidDate || '').sort().pop() || ymd()) : ymd();
    const acct = [p.bank, p.account, p.holder && `(${p.holder})`].filter(Boolean).join(' ');
    const W = 720, M = 40, rowH = 52;
    const H = 370 + 56 + Math.max(rows.length, 1) * rowH + 100 + (paid ? 0 : 100) + (acct ? 80 : 0) + 120;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const font = (w, sz) => `${w} ${sz}px -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
    const text = (t, x, y, f, c = '#222', al = 'left') => { g.font = f; g.fillStyle = c; g.textAlign = al; g.fillText(t, x, y); };
    const line = (y, c = '#e5e7eb', w = 2) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); };
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    // 머리글: 로고 + 업체명·연락처
    let tx = M;
    if (co.logo) {
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = co.logo; });
        g.drawImage(img, M, 30, 72, 72); tx = M + 90;
      } catch { /* 로고 없이 */ }
    }
    text(co.name || '', tx, 62, font(800, 30));
    text([co.phone, co.address].filter(Boolean).join(' · '), tx, 96, font(500, 20), '#666');
    line(124, '#f97316', 4);
    // 제목
    text(paid ? '소개비 입금 확인' : '소개 실적 안내', W / 2, 190, font(800, 40), '#111', 'center');
    // 정보
    const info = [['업체', `${p.name} 님`], [paid ? '입금일' : '기준일', date.replace(/-/g, '.')],
      ['실적', paid ? `이번 입금 ${rows.length}건` : `소개 ${st.count}건 중 시공 완료 ${st.done}건`]];
    info.forEach(([k, v], i) => { text(k, M + 4, 248 + i * 36, font(500, 22), '#666'); text(v, M + 120, 248 + i * 36, font(600, 22)); });
    // 표 머리
    let y = 362;
    line(y - 6, '#111', 3);
    g.fillStyle = '#fff3e8'; g.fillRect(M, y - 4, W - 2 * M, 48);
    text('시공일 · 고객', M + 14, y + 29, font(700, 21), '#333');
    if (!paid) text('입금', W - M - 170, y + 29, font(700, 21), '#333', 'center');
    text('소개비', W - M - 14, y + 29, font(700, 21), '#333', 'right');
    y += 44;
    if (!rows.length) { text('시공 완료 건이 없습니다', W / 2, y + 34, font(500, 22), '#888', 'center'); y += rowH; }
    rows.forEach(q => {
      const size = q.calc?.sizeLabel && q.calc.sizeLabel !== '크기 미정' ? ' · ' + q.calc.sizeLabel : '';
      text(`${md(q.doneDate || q.visitDate || q.date)}  ${maskName(q.customer.name)} 님${size}`, M + 14, y + 34, font(500, 22), '#333');
      if (!paid) text(q.refPaid ? `완료 ${md(q.refPaidDate)}` : '예정', W - M - 170, y + 34, font(600, 20), q.refPaid ? '#16a34a' : '#ea580c', 'center');
      text(won(Partners.fee(q)), W - M - 14, y + 34, font(600, 22), '#222', 'right');
      y += rowH; line(y, '#eee', 1);
    });
    // 합계 (검은 띠)
    y += 20;
    g.fillStyle = '#111'; g.beginPath(); g.roundRect ? g.roundRect(M, y, W - 2 * M, 64, 10) : g.rect(M, y, W - 2 * M, 64); g.fill();
    text(paid ? '입금 금액' : '소개비 합계', M + 20, y + 42, font(800, 26), '#fff');
    text(won(paid ? sum : st.paid + st.unpaid), W - M - 20, y + 43, font(800, 30), '#fff', 'right');
    y += 64;
    if (!paid) {
      y += 46; text('입금 완료', M + 20, y, font(600, 22), '#333'); text(won(st.paid), W - M - 20, y, font(700, 22), '#16a34a', 'right');
      y += 40; text('입금 예정', M + 20, y, font(600, 22), '#333'); text(won(st.unpaid), W - M - 20, y, font(700, 22), '#ea580c', 'right');
    }
    if (acct) { y += 34; g.fillStyle = '#f4f4f5'; g.fillRect(M, y, W - 2 * M, 52); text(`입금 계좌  ${acct}`, W / 2, y + 34, font(500, 21), '#444', 'center'); y += 52; }
    y += 60; text('소개해 주셔서 감사합니다 🙏', W / 2, y, font(600, 24), '#333', 'center');
    // 실제 높이로 자르기
    const out = document.createElement('canvas'); out.width = W; out.height = y + 44;
    out.getContext('2d').drawImage(cv, 0, 0);
    return out;
  },

  /* 이미지 보내기: 휴대폰은 공유창(카톡 선택), PC는 윈도우 공유창이 멈추는 일이 많아 클립보드 복사 → PC 카톡에 Ctrl+V */
  async sendImage(cv, name) {
    if (!DocView.isMobile()) {
      try {
        const png = await new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('png')), 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        toast('이미지를 복사했습니다. PC 카톡 채팅방에서 Ctrl+V 하세요');
      } catch {
        downloadBlob(await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.95)), name);
        toast('복사가 안 돼서 사진 파일로 저장했습니다. 카톡에 파일로 보내세요');
      }
      return;
    }
    const file = new File([await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.95))], name, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); }
      catch (err) { if (err.name !== 'AbortError') { downloadBlob(file, name); toast('공유가 안 돼서 사진으로 저장했습니다'); } }
    } else { downloadBlob(file, name); toast('이 기기는 바로 보내기가 안 돼서 사진으로 저장했습니다'); }
  },

  showPaidCard(p, qs) { if (p && qs.length) this.showCard(p, 'paid', qs); },
  showReportCard(p) { if (p) this.showCard(p, 'report', Partners.quotesOf(p.id).filter(q => Partners.earned(q))); },

  async showCard(p, mode, qs) {
    const cv = await this.partnerCanvas(p, mode, qs);
    const paid = mode === 'paid';
    const day = (paid ? qs.map(q => q.refPaidDate || '').sort().pop() : '') || ymd();
    const name = `${paid ? '소개비입금' : '소개실적'}_${p.name.replace(/[\\/:*?"<>|\s]+/g, '_')}_${day.replace(/-/g, '')}.jpg`;
    const blob = () => new Promise(r => cv.toBlob(r, 'image/jpeg', 0.95));
    const mobile = DocView.isMobile();
    openModal(`
      <h2>${paid ? '🧾 입금 확인 카드' : '📊 실적 안내 카드'}</h2>
      <p class="small muted">${esc(p.name)}에 보낼 카드입니다. 카톡은 사진만 보내세요.</p>
      <img src="${cv.toDataURL('image/jpeg', 0.92)}" alt="${paid ? '소개비 입금 확인' : '소개 실적 안내'} 카드" style="width:100%;border:1px solid #eee;border-radius:12px">
      <div class="grid2 mt">
        <button type="button" class="btn" data-a="save">⬇️ 사진 저장</button>
        <button type="button" class="btn primary" data-a="share">${mobile ? '📤 카톡으로 보내기' : '📋 이미지 복사'}</button>
      </div>
      ${mobile ? '' : '<p class="small muted mt">PC에서는 [이미지 복사]를 누른 뒤 PC 카카오톡 채팅방에서 Ctrl+V 하세요.</p>'}
      <div class="grid2 mt">
        <button type="button" class="btn" data-a="copy">📋 문구로 복사</button>
        <button type="button" class="btn" data-a="close">닫기</button>
      </div>`, sheet => {
      sheet.onclick = async e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'close') closeModal();
        if (a === 'copy') { await copyText(paid ? this.settleText(p, qs) : this.reportText(p)); toast('문구를 복사했습니다'); }
        if (a === 'save') { downloadBlob(await blob(), name); toast('카드를 사진으로 저장했습니다'); }
        if (a === 'share') await this.sendImage(cv, name);
      };
    });
  },

  async copyAccount(p) {
    if (!p || !p.account) return;
    await copyText(`${p.bank || ''} ${p.account}`.trim());
    toast(`계좌번호를 복사했습니다${p.holder ? ` (예금주 ${p.holder})` : ''}. 은행 앱에 붙여넣으세요`);
  },
  async copyReport(p) {
    if (!p) return;
    await copyText(this.reportText(p));
    toast('실적·입금 내역을 복사했습니다. 문자·카톡에 붙여넣으세요');
  },

  /* 업체에 보내는 전체 실적·입금 내역: 시공 완료 건별 소개비와 입금 여부, 받으실 계좌. 고객은 성만 표시 */
  reportText(p) {
    const co = Store.settings.company.name, st = Partners.stats(p.id);
    const done = Partners.quotesOf(p.id).filter(q => Partners.earned(q))
      .sort((a, b) => (a.doneDate || a.visitDate || a.date || '').localeCompare(b.doneDate || b.visitDate || b.date || ''));
    const md = d => d ? d.slice(5).replace('-', '/') : '';
    const lines = done.map(q => {
      const nm = maskName(q.customer.name) + ' 님';
      const size = q.calc?.sizeLabel && q.calc.sizeLabel !== '크기 미정' ? q.calc.sizeLabel + ' ' : '';
      return `· ${md(q.doneDate || q.visitDate || q.date)} ${nm} ${size}설치 완료 — ${won(Partners.fee(q))} ${q.refPaid ? `(입금 완료${q.refPaidDate ? ' ' + md(q.refPaidDate) : ''})` : '(입금 예정)'}`;
    });
    const acct = [p.bank, p.account, p.holder && `예금주 ${p.holder}`].filter(Boolean).join(' ');
    return [`[${co}] ${p.name} 소개 실적 안내 (${md(ymd())} 기준)`,
      `소개 ${st.count}건 중 시공 완료 ${st.done}건`,
      ...(lines.length ? ['', ...lines] : []),
      '', `소개비 합계 ${won(st.paid + st.unpaid)}`, `· 입금 완료 ${won(st.paid)}`, `· 입금 예정 ${won(st.unpaid)}${st.unpaidCount ? ` (${st.unpaidCount}건)` : ''}`,
      acct && `입금 계좌: ${acct}`, '', '소개해 주셔서 감사합니다 🙏'].filter(x => x !== false && x !== '' || x === '').join('\n').replace(/\n{3,}/g, '\n\n');
  },

  /* 업체에 보내는 정산 문구: 고객 연락처·상세 주소는 빼고 성만 표시 */
  settleText(p, qs) {
    const co = Store.settings.company.name;
    const lines = qs.map(q => {
      const nm = maskName(q.customer.name);
      const d = q.doneDate || q.visitDate || q.date;
      return `· ${d ? d.slice(5).replace('-', '/') : ''} ${nm} 님 ${q.calc?.sizeLabel && q.calc.sizeLabel !== '크기 미정' ? q.calc.sizeLabel + ' ' : ''}설치 완료 — ${won(Partners.fee(q))}`;
    });
    const sum = qs.reduce((a, q) => a + Partners.fee(q), 0);
    return `[${co}] ${p.name} 소개비 정산 내역\n${lines.join('\n')}\n합계 ${qs.length}건 ${won(sum)}\n소개해 주셔서 감사합니다 🙏`;
  }
};
