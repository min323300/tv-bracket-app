/* 견적 계산 화면 */
const DRAFT_KEY = 'tvb.draft';

const QuoteView = {
  q: null,

  loadDraft() {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { return null; }
  },
  saveDraft() { localStorage.setItem(DRAFT_KEY, JSON.stringify(this.q)); },
  clearDraft() { localStorage.removeItem(DRAFT_KEY); },

  /* id가 있으면 기존 견적 수정, 없으면 작성 중이던 견적 또는 새 견적 */
  render(el, id) {
    this.bookingAmount = 0;
    if (id) {
      const found = Store.get('quotes', id);
      if (!found) { el.innerHTML = '<div class="empty">견적을 찾을 수 없습니다.</div>'; return; }
      this.q = JSON.parse(JSON.stringify(found));
      if (this.q.booking) this.fromBooking(this.q);
    } else {
      this.q = this.loadDraft() || newQuote();
      if (this.q.id && !Store.get('quotes', this.q.id)) this.q = newQuote();
    }
    const q = this.q, s = Store.settings;
    q.qty = q.qty || {};
    q.custom = q.custom || [];

    el.innerHTML = `
      ${q.id ? '' : '<a class="btn block" href="#reply" style="margin-bottom:12px">⚡ 당근 문의 빠른 답장 (30초)</a>'}
      ${q.id ? `<div class="card row"><span>✏️ <b>${esc(q.no)}</b> 수정 중</span><span class="spacer"></span><a class="btn sm" href="#doc/${q.id}">견적서</a></div>` : ''}
      ${this.bookingAmount ? `<div class="card small" style="background:var(--orange-soft)">📞 전화 예약에서 안내한 금액: <b>${won(this.bookingAmount)}</b><br>항목을 고르면 금액이 다시 계산됩니다. 같은 금액으로 맞추려면 할인 또는 기타 항목을 쓰세요. <b>저장</b>해야 견적서에 반영됩니다.</div>` : ''}
      <section class="card">
        <h2>작업 종류</h2>
        <div class="chips two">
          <button type="button" class="chip" data-job="tv"><b>TV 설치</b><small>커튼·선반 추가 가능</small></button>
          <button type="button" class="chip" data-job="curtain"><b>커튼·벽걸이만</b><small>기본 ${won(s.curtainVisitPrice)}</small></button>
        </div>
      </section>

      <section class="card" data-only="curtain">
        <h2>1. 설치 개수</h2>
        <p class="small muted">기본 ${won(s.curtainVisitPrice)}에 1개가 포함되고, 커튼과 벽걸이를 같이 해도 기본 금액은 한 번만 붙습니다.</p>
        ${this.stepperRow('커튼·블라인드 (창문)', `추가 1개당 ${won(s.curtainPrice)}`, 'windows', num(q.windows))}
        ${this.stepperRow('기타 벽걸이', `선반·거울·액자·시계 등<br>추가 1개당 ${won(s.hangPrice)}`, 'hangs', num(q.hangs))}
        <p class="small muted">무거운 거울처럼 따로 견적할 것은 아래 "기타 추가 비용"에 이름과 금액을 적으세요.</p>
      </section>

      <section class="card" data-only="tv">
        <h2>1. TV 크기</h2>
        <div class="chips" id="sizeChips">
          ${s.sizes.map(z => `<button type="button" class="chip ${q.sizeId === z.id ? 'on' : ''}" data-size="${z.id}">
            <b>${esc(z.label)}</b><small>${z.price == null ? '직접 입력' : won(z.price)}</small></button>`).join('')}
        </div>
        <div id="customBaseWrap" class="mt ${(q.method !== 'nodrill' && s.sizes.find(z => z.id === q.sizeId)?.price == null) ? '' : 'hidden'}">
          <label class="field"><span>86인치 이상 별도 견적 금액</span>
            <input class="input money" id="customBase" value="${moneyVal(q.customBase)}" placeholder="0"></label>
        </div>
        <label class="field mt"><span>TV 모델명 (선택)</span>
          <input class="input" id="tvModel" value="${esc(q.tvModel)}" placeholder="예: 삼성 KQ65QD70AFXKR"></label>
      </section>

      <section class="card" data-only="tv">
        <h2>2. 벽체 · 시공 방식</h2>
        <div class="chips">
          ${s.walls.map(w => `<button type="button" class="chip ${q.wallId === w.id ? 'on' : ''}" data-wall="${w.id}">
            <b>${esc(w.name)}</b><small>${num(w.price) ? '+' + won(w.price) : '기본 포함'}</small></button>`).join('')}
        </div>
        <p class="small muted">벽체는 한 가지만 선택되어 가벽·석고보드 추가비가 중복 부과되지 않습니다.</p>
        <div class="chips two">
          <button type="button" class="chip ${q.method !== 'nodrill' ? 'on' : ''}" data-method="drill"><b>타공</b><small>일반 설치</small></button>
          <button type="button" class="chip ${q.method === 'nodrill' ? 'on' : ''}" data-method="nodrill"><b>무타공</b><small>${won(s.noDrillPrice)}부터</small></button>
        </div>
        <div id="noDrillWrap" class="mt ${q.method === 'nodrill' ? '' : 'hidden'}">
          <label class="field"><span>무타공 설치비 (기본 설치비 대신 적용, 타공비 없음)</span>
            <input class="input money" id="noDrillAmount" value="${moneyVal(q.noDrillAmount || s.noDrillPrice)}"></label>
          <p class="small" id="noDrillWarn" style="color:var(--red)"></p>
        </div>
        <label class="check mt"><input type="checkbox" id="reinforce" ${q.reinforce ? 'checked' : ''}> 벽체 보강 필요 (별도 견적)</label>
        <div id="reinforceWrap" class="${q.reinforce ? '' : 'hidden'}">
          <input class="input money" id="reinforceAmount" value="${moneyVal(q.reinforceAmount)}" placeholder="보강 금액">
        </div>
      </section>

      <section class="card" data-only="tv">
        <h2>3. 추가 시공</h2>
        ${s.extras.map(x => `
          <div class="stepper-row">
            <div class="name">${esc(x.name)}<small>개당 ${won(x.price)}</small></div>
            <div class="stepper">
              <button type="button" data-step="${x.id}" data-d="-1" aria-label="${esc(x.name)} 빼기">−</button>
              <output id="qty-${x.id}">${num(q.qty[x.id])}</output>
              <button type="button" class="plus" data-step="${x.id}" data-d="1" aria-label="${esc(x.name)} 더하기">+</button>
            </div>
          </div>`).join('') || '<p class="muted">설정에서 추가 시공 항목을 등록하세요.</p>'}
        ${this.stepperRow('커튼·블라인드 설치', `창문 1개당 ${won(s.curtainPrice)}`, 'curtainAdd', num(q.curtainAdd))}
        ${this.stepperRow('기타 벽걸이 설치', `선반·거울·액자·시계 등<br>1개당 ${won(s.hangPrice)}`, 'hangAdd', num(q.hangAdd))}
      </section>

      <section class="card">
        <h2><span data-only="tv">4</span><span data-only="curtain">2</span>. 직접 입력 비용</h2>
        <div data-only="tv">
        <div class="money-row"><span>브라켓 비용</span><input class="input money" data-f="bracket" value="${moneyVal(q.bracket)}" placeholder="0"></div>
        <div class="row small" style="margin:2px 0 8px">
          <span class="muted">사용 브라켓 재고</span>
          <select class="input" id="bracketSource" style="min-height:40px;max-width:200px">
            <option value="">재고 사용 안 함</option>
            <option value="new" ${q.bracketSource === 'new' ? 'selected' : ''}>신품 재고에서</option>
            <option value="used" ${q.bracketSource === 'used' ? 'selected' : ''}>중고 재고에서</option>
          </select>
        </div>
        <div class="money-row"><span>기존 TV 철거비</span><input class="input money" data-f="removal" value="${moneyVal(q.removal)}" placeholder="0"></div>
        </div>
        <div class="money-row"><span>출장비</span><input class="input money" data-f="travel" value="${moneyVal(q.travel)}" placeholder="0"></div>
        <h3>기타 추가 비용</h3>
        <div id="customList"></div>
        <button type="button" class="btn sm" id="addCustom">+ 항목 추가</button>
        <h3>할인</h3>
        <div class="money-row"><span>할인 금액</span><input class="input money" data-f="discount" value="${moneyVal(q.discount)}" placeholder="0"></div>
      </section>

      <section class="card">
        <h2>견적 내역</h2>
        <table class="lines" id="lines"></table>
      </section>

      <section class="card">
        <h2><span data-only="tv">5</span><span data-only="curtain">3</span>. 고객 · 일정</h2>
        <label class="field"><span>문의 경로 (어디서 연락 왔나요?)</span></label>
        <div class="chips" id="srcChips" style="margin-bottom:12px">
          ${s.sources.map(x => `<button type="button" class="chip ${q.source === x ? 'on' : ''}" data-src="${esc(x)}" style="min-height:46px"><b>${esc(x)}</b></button>`).join('')}
        </div>
        ${Partners.list().length || q.partnerId ? `<label class="field"><span>🤝 소개업체 (소개비 정산용)</span>${Partners.selectHtml('qPartner', q.partnerId)}</label>` : ''}
        <label class="field"><span>고객명</span><input class="input" data-c="name" value="${esc(q.customer.name)}" placeholder="홍길동"></label>
        <label class="field"><span>연락처</span><input class="input" data-c="phone" type="tel" inputmode="tel" value="${esc(q.customer.phone)}" placeholder="010-1234-5678"></label>
        <label class="field"><span>설치 주소</span><input class="input" data-c="address" value="${esc(q.customer.address)}" placeholder="시/구/동, 아파트 동·호수"></label>
        <div class="grid2">
          <label class="field"><span>방문 날짜</span><input class="input" type="date" id="visitDate" value="${esc(q.visitDate)}"></label>
          <label class="field"><span>방문 시간</span><input class="input" type="time" id="visitTime" value="${esc(q.visitTime)}"></label>
        </div>
        <label class="field"><span>진행 상태</span>
          <select class="input" id="status">${STATUSES.map(st => `<option ${q.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
        <label class="field"><span>시공 조건 · 특이사항 (견적서에 표시)</span>
          <textarea class="input" id="conditions" placeholder="예: 벽 내부 배관 확인 후 위치 확정">${esc(q.conditions)}</textarea></label>
        <label class="field"><span>내부 메모 (견적서에 표시 안 됨)</span>
          <textarea class="input" id="memo">${esc(q.memo)}</textarea></label>
      </section>

      <div class="btn-col no-print">
        <button type="button" class="btn danger" id="resetBtn">${q.id ? '수정 취소' : '초기화 (새 견적)'}</button>
      </div>

      <div class="totalbar"><div class="inner">
        <div class="sum"><small id="totalLabel">최종 견적</small><b id="totalAmt">0원</b></div>
        <button type="button" class="btn primary" id="saveBtn">저장 · 견적서</button>
      </div></div>
    `;
    bindMoneyInputs(el);
    this.renderCustom();
    this.showJob(el);
    this.bind(el);
    this.update();
  },

  /* 전화 예약 → 항목별 견적: 예약 정보는 그대로, 금액은 항목으로 다시 계산 (저장해야 바뀜) */
  fromBooking(q) {
    const s = Store.settings;
    q.booking = false;
    if (!s.sizes.some(z => z.id === q.sizeId)) q.sizeId = 's55';
    const size = s.sizes.find(z => z.id === q.sizeId);
    if (size && size.price == null && !num(q.customBase)) q.customBase = num(q.bookingAmount);
    q.wallId = q.wallId || 'concrete';
    q.method = q.method || 'drill';
    q.qty = q.qty || {}; q.custom = q.custom || [];
    if (!q.conditions) q.conditions = s.defaultConditions || '';
    this.bookingAmount = num(q.bookingAmount);
  },

  stepperRow(name, note, field, value) {
    const btn = (d, label, cls = '') => `<button type="button" ${cls} data-count="${field}" data-d="${d}" aria-label="${name} ${label}">${d > 0 ? '+' : '−'}</button>`;
    return `<div class="stepper-row">
      <div class="name">${name}<small>${note}</small></div>
      <div class="stepper">${btn(-1, '빼기')}<output id="count-${field}">${value}</output>${btn(1, '더하기', 'class="plus"')}</div>
    </div>`;
  },

  /* 작업 종류에 맞는 입력 칸만 보이기 (입력한 값은 지우지 않아 되돌려도 그대로) */
  showJob(el) {
    const job = isNoTv(this.q) ? 'curtain' : 'tv';
    $$('[data-job]', el).forEach(b => b.classList.toggle('on', b.dataset.job === job));
    $$('[data-only]', el).forEach(x => x.classList.toggle('hidden', x.dataset.only !== job));
  },

  toggleCustomBase() {
    const q = this.q, z = Store.settings.sizes.find(x => x.id === q.sizeId);
    $('#customBaseWrap').classList.toggle('hidden', q.method === 'nodrill' || z?.price != null);
  },

  renderCustom() {
    const box = $('#customList');
    box.innerHTML = this.q.custom.map((c, i) => `
      <div class="row" style="margin-bottom:8px">
        <input class="input" data-ci="${i}" data-k="name" value="${esc(c.name)}" placeholder="항목명" style="flex:1.3">
        <input class="input money" data-ci="${i}" data-k="amount" value="${moneyVal(c.amount)}" placeholder="금액" style="flex:1">
        <button type="button" class="btn sm ghost" data-delci="${i}" aria-label="삭제">✕</button>
      </div>`).join('');
    bindMoneyInputs(box);
  },

  bind(el) {
    const q = this.q, s = Store.settings;
    el.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.src != null) {
        q.source = q.source === t.dataset.src ? '' : t.dataset.src;
        $$('[data-src]', el).forEach(b => b.classList.toggle('on', b.dataset.src === q.source));
      } else if (t.dataset.job) {
        q.job = t.dataset.job;
        this.showJob(el);
      } else if (t.dataset.count) {
        const f = t.dataset.count;
        q[f] = Math.max(0, num(q[f]) + Number(t.dataset.d));
        $('#count-' + f).textContent = q[f];
      } else if (t.dataset.size) {
        q.sizeId = t.dataset.size;
        $$('[data-size]', el).forEach(b => b.classList.toggle('on', b === t));
        this.toggleCustomBase();
      } else if (t.dataset.wall) {
        q.wallId = t.dataset.wall;
        $$('[data-wall]', el).forEach(b => b.classList.toggle('on', b === t));
      } else if (t.dataset.method) {
        q.method = t.dataset.method;
        $$('[data-method]', el).forEach(b => b.classList.toggle('on', b === t));
        $('#noDrillWrap').classList.toggle('hidden', q.method !== 'nodrill');
        this.toggleCustomBase();
        if (q.method === 'nodrill' && !num(q.noDrillAmount)) { q.noDrillAmount = num(s.noDrillPrice); $('#noDrillAmount').value = moneyVal(q.noDrillAmount); }
      } else if (t.dataset.step) {
        const id = t.dataset.step;
        q.qty[id] = Math.max(0, num(q.qty[id]) + Number(t.dataset.d));
        $('#qty-' + id).textContent = q.qty[id];
      } else if (t.id === 'addCustom') {
        q.custom.push({ name: '', amount: 0 });
        this.renderCustom();
        $(`[data-ci="${q.custom.length - 1}"][data-k="name"]`).focus();
      } else if (t.dataset.delci != null) {
        q.custom.splice(Number(t.dataset.delci), 1);
        this.renderCustom();
      } else if (t.id === 'resetBtn') {
        this.reset();
        return;
      } else if (t.id === 'saveBtn') {
        this.saveQuote();
        return;
      } else return;
      this.update();
    });

    el.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.f) q[t.dataset.f] = num(t.value);
      else if (t.dataset.c) q.customer[t.dataset.c] = t.value;
      else if (t.dataset.ci != null) {
        const c = q.custom[Number(t.dataset.ci)];
        c[t.dataset.k] = t.dataset.k === 'amount' ? num(t.value) : t.value;
      } else if (t.id === 'customBase') q.customBase = num(t.value);
      else if (t.id === 'reinforceAmount') q.reinforceAmount = num(t.value);
      else if (t.id === 'noDrillAmount') q.noDrillAmount = num(t.value);
      else if (t.id === 'qPartner') {
        Partners.assign(q, t.value);
        $$('[data-src]', el).forEach(b => b.classList.toggle('on', b.dataset.src === q.source));
      }
      else if (t.id === 'reinforce') { q.reinforce = t.checked; $('#reinforceWrap').classList.toggle('hidden', !t.checked); }
      else if (['tvModel', 'visitDate', 'visitTime', 'status', 'conditions', 'memo', 'bracketSource'].includes(t.id)) q[t.id] = t.value;
      else return;
      this.update();
    });
    el.addEventListener('change', e => { if (['reinforce', 'status', 'bracketSource', 'qPartner'].includes(e.target.id)) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  },

  update() {
    const r = calcQuote(this.q);
    const s = Store.settings;
    const warn = $('#noDrillWarn');
    if (warn) warn.textContent = this.q.method === 'nodrill' && num(this.q.noDrillAmount) && num(this.q.noDrillAmount) < num(s.noDrillPrice) ? `무타공 시작 가격(${won(s.noDrillPrice)})보다 낮습니다` : '';
    const wallBox = $('[data-wall]')?.parentElement;
    if (wallBox) wallBox.style.opacity = this.q.method === 'nodrill' ? '.45' : '';
    const rows = r.lines.filter(l => !(l.hideZero && !l.amount)).map(l => `
      <tr><td>${esc(l.name)}${l.qty > 1 ? ` × ${l.qty}` : ''}</td><td>${won(l.amount)}</td></tr>`).join('');
    let tail = '';
    if (r.discount) tail += `<tr class="disc"><td>할인</td><td>-${won(r.discount)}</td></tr>`;
    if (s.vatMode === 'add') tail += `<tr class="sub"><td>공급가액</td><td>${won(r.net)}</td></tr><tr class="sub"><td>부가세 (10%)</td><td>${won(r.vat)}</td></tr>`;
    if (s.vatMode === 'included') tail += `<tr class="sub"><td>공급가액 / 부가세</td><td>${won(r.supply)} / ${won(r.vat)}</td></tr>`;
    $('#lines').innerHTML = rows + tail + `<tr class="total"><td>최종 견적 금액</td><td>${won(r.total)}</td></tr>`;
    $('#totalAmt').textContent = won(r.total);
    $('#totalLabel').textContent = s.vatMode === 'add' ? '최종 견적 (부가세 포함)' : s.vatMode === 'included' ? '최종 견적 (부가세 포함)' : '최종 견적';
    if (!this.q.id) this.saveDraft();
  },

  async reset() {
    if (this.q.id) { location.hash = '#doc/' + this.q.id; return; }
    if (!(await confirmBox('입력한 내용을 지우고 새 견적을 작성할까요?'))) return;
    this.clearDraft();
    App.render();
    toast('새 견적을 시작합니다');
  },

  saveQuote() {
    const q = this.q;
    const r = calcQuote(q);
    const size = Store.settings.sizes.find(z => z.id === q.sizeId);
    if (isNoTv(q) && !r.lines.some(l => l.amount)) { toast('커튼 창문이나 벽걸이 개수를 눌러 주세요'); return; }
    if (!isNoTv(q) && q.method !== 'nodrill' && size && size.price == null && !num(q.customBase)) { toast('86인치 이상은 별도 견적 금액을 입력해 주세요'); $('#customBase')?.focus(); return; }
    if (isNoTv(q)) { q.bracketSource = ''; q.tvModel = ''; q.method = 'drill'; } // TV용 값이 재고·통계에 섞이지 않게
    if (!q.no) q.no = Store.nextQuoteNo(q.date || ymd());
    q.total = r.total;
    q.lines = r.lines.filter(l => !(l.hideZero && !l.amount));
    q.calc = { subtotal: r.subtotal, discount: r.discount, net: r.net, supply: r.supply, vat: r.vat, total: r.total, vatMode: Store.settings.vatMode, sizeLabel: r.sizeLabel, wallName: r.wallName };
    if (q.status === '시공완료' && !q.doneDate) q.doneDate = q.visitDate || ymd();
    if (q.status !== '시공완료') delete q.doneDate;
    const saved = Store.upsert('quotes', q);
    this.clearDraft();
    toast('견적이 저장되었습니다');
    location.hash = '#doc/' + saved.id;
  },

  /* 기존 견적 복제 → 견적 화면에서 이어서 편집 */
  duplicate(id) {
    const src = Store.get('quotes', id);
    if (!src) return;
    const c = JSON.parse(JSON.stringify(src));
    ['id', 'no', 'createdAt', 'updatedAt', 'lines', 'calc', 'total', 'doneDate', 'refPaid', 'refPaidDate', 'inquiry'].forEach(k => delete c[k]);
    c.date = ymd();
    c.status = '상담중';
    c.visitDate = ''; c.visitTime = '';
    localStorage.setItem(DRAFT_KEY, JSON.stringify(c));
    toast('견적을 복제했습니다. 수정 후 저장하세요');
    location.hash = '#quote';
  },

  /* 같은 고객으로 새 견적 */
  newFor(customer) {
    const q = newQuote();
    q.customer = { name: customer.name || '', phone: customer.phone || '', address: customer.address || '' };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(q));
    location.hash = '#quote';
  }
};
