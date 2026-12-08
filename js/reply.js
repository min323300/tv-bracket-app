/* 당근 빠른 답장: 버튼 몇 번 → 답장 문구 자동 완성 → 복사 한 번
   당근 견적 요청은 여러 업체에 동시에 가므로 먼저 답하는 쪽이 유리합니다.
   단가는 모두 설정값을 그대로 씁니다. */
const ReplyView = {
  st: null,
  savedId: '',

  fresh() {
    return { sizeId: '', wallId: '', extras: {}, day: '', time: '', nick: '', phone: localStorage.getItem('tvb.reply.phone') !== '0' };
  },
  /* 설정의 업체 연락처 (기본 예시값은 없는 것으로 봄) */
  myPhone() {
    const p = (Store.settings.company.phone || '').trim();
    return p && p !== '010-0000-0000' ? fmtPhone(p) : '';
  },
  phoneOn() { return !!(this.st.phone && this.myPhone()); },

  askPhone(after) {
    openModal(`<h2>내 전화번호</h2>
      <p class="small muted">답장에 넣을 번호입니다. 설정 → 업체 정보의 연락처에 저장되고, 이 휴대폰에만 보관됩니다.</p>
      <input class="input" id="qrPhoneIn" type="tel" inputmode="tel" placeholder="010-1234-5678" value="${esc(this.myPhone())}">
      <div class="grid2 mt"><button class="btn" data-a="no">취소</button><button class="btn primary" data-a="yes">저장</button></div>`, sheet => {
      const inp = $('#qrPhoneIn', sheet);
      setTimeout(() => inp.focus(), 50);
      sheet.onclick = e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        if (a === 'yes') {
          const v = fmtPhone(inp.value.trim());
          if (phoneKey(v).length < 9) { toast('전화번호를 확인해 주세요'); return; }
          Store.settings.company.phone = v;
          Store.save();
          toast('전화번호를 저장했습니다');
        }
        closeModal();
        after && after();
      };
    });
  },
  saveOn() { return localStorage.getItem('tvb.reply.save') !== '0'; },

  render(el) {
    if (!this.st) this.st = this.fresh();
    const st = this.st, s = Store.settings;
    const chip = (attr, val, on, title, sub) =>
      `<button type="button" class="chip ${on ? 'on' : ''}" data-${attr}="${esc(val)}"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
    el.innerHTML = `
      <p class="small muted" style="margin:0 0 10px">아는 것만 누르세요. 모르면 그냥 두면 "알려주세요" 문구가 들어갑니다.</p>
      <section class="card">
        <h2>TV 크기</h2>
        <div class="chips">
          ${s.sizes.map(z => chip('size', z.id, st.sizeId === z.id, z.label, z.price == null ? '별도 견적' : won(z.price))).join('')}
        </div>
      </section>
      <section class="card">
        <h2>벽 종류 · 타공 가능 여부</h2>
        <div class="chips">
          ${s.walls.map(w => chip('wall', w.id, st.wallId === w.id, w.name, num(w.price) ? '+' + won(w.price) : '기본 포함')).join('')}
          ${chip('wall', 'nodrill', st.wallId === 'nodrill', '타공 불가', '→ 무타공 견적')}
          ${chip('wall', '', !st.wallId, '모름', '사진 요청')}
        </div>
      </section>
      <section class="card">
        <h2>추가 옵션</h2>
        <div class="chips">
          ${s.extras.map(x => chip('extra', x.id, st.extras[x.id], x.name.replace(/ 설치$/, ''), '+' + won(x.price))).join('')}
        </div>
      </section>
      <section class="card">
        <h2>방문 가능 (선택)</h2>
        <div class="chips" style="grid-template-columns:repeat(4,minmax(0,1fr))">
          ${['오늘', '내일', '모레', '이번 주말'].map(d => chip('day', d, st.day === d, d)).join('')}
        </div>
        <div class="chips mt">
          ${['오전', '오후', '저녁'].map(t => chip('time', t, st.time === t, t)).join('')}
        </div>
      </section>

      <section class="card">
        <h2>내 전화번호</h2>
        <div class="chips two">
          ${chip('phone', '1', this.phoneOn(), '📱 답장에 번호 넣기', this.myPhone() || '눌러서 번호 입력')}
          <button type="button" class="chip" id="qrPhoneCopy"><b>☎ 번호만 복사</b><small>${this.myPhone() ? '채팅에 따로 보낼 때' : '번호 입력 필요'}</small></button>
        </div>
        ${this.myPhone() ? '<button type="button" class="btn sm ghost mt" id="qrPhoneEdit">번호 바꾸기</button>' : ''}
      </section>

      <section class="card">
        <div class="row"><h2 style="margin:0">① 짧은 답장</h2><span class="spacer"></span><button type="button" class="btn sm" data-copy="short">복사</button></div>
        <div class="qr-text" id="qrShort"></div>
      </section>
      <section class="card">
        <div class="row"><h2 style="margin:0">② 견적 내역</h2><span class="spacer"></span><small class="muted" id="qrCount"></small><button type="button" class="btn sm" data-copy="detail">복사</button></div>
        <div class="qr-text" id="qrDetail"></div>
      </section>

      <section class="card">
        <label class="check"><input type="checkbox" id="qrSave" ${this.saveOn() ? 'checked' : ''}> 복사할 때 견적 목록에도 저장 (문의 경로: 당근)</label>
        <label class="field mt"><span>당근 닉네임 (선택, 저장용)</span>
          <input class="input" id="qrNick" value="${esc(st.nick)}" placeholder="예: 행복한하루"></label>
        <div id="qrSaved"></div>
        <button type="button" class="btn block mt" id="qrReset">↺ 새 문의 (처음부터)</button>
        <p class="small muted">문구 끝맺음은 설정 → 견적서 문구에서 바꿀 수 있습니다.</p>
      </section>

      <div class="totalbar"><div class="inner">
        <button type="button" class="btn primary" style="flex:1.2" data-copy="short">💬 짧은 답장 복사</button>
        <button type="button" class="btn" style="flex:1" data-copy="detail">📄 견적 내역 복사</button>
      </div></div>`;
    this.bind(el);
    this.update();
  },

  bind(el) {
    const st = this.st;
    el.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.size != null) st.sizeId = st.sizeId === d.size ? '' : d.size;
      else if (d.wall != null) st.wallId = d.wall;
      else if (d.extra != null) st.extras[d.extra] = !st.extras[d.extra];
      else if (d.day != null) st.day = st.day === d.day ? '' : d.day;
      else if (d.time != null) st.time = st.time === d.time ? '' : d.time;
      else if (d.phone != null) {
        if (!this.myPhone()) { this.askPhone(() => { st.phone = true; localStorage.setItem('tvb.reply.phone', '1'); App.render(); }); return; }
        st.phone = !st.phone;
        localStorage.setItem('tvb.reply.phone', st.phone ? '1' : '0');
      }
      else if (b.id === 'qrPhoneEdit') { this.askPhone(() => App.render()); return; }
      else if (b.id === 'qrPhoneCopy') {
        if (!this.myPhone()) { this.askPhone(() => App.render()); return; }
        await copyText(this.myPhone()); toast('전화번호를 복사했습니다'); return;
      }
      else if (d.copy) { await this.copy(d.copy); return; }
      else if (b.id === 'qrReset') { this.st = this.fresh(); this.savedId = ''; App.render(); return; }
      else return;
      const key = Object.keys(d)[0];
      $$(`[data-${key}]`, el).forEach(x => {
        const v = x.dataset[key];
        x.classList.toggle('on', key === 'extra' ? !!st.extras[v] : key === 'phone' ? this.phoneOn() : st[{ size: 'sizeId', wall: 'wallId', day: 'day', time: 'time' }[key]] === v);
      });
      this.update();
    });
    el.addEventListener('input', e => {
      if (e.target.id === 'qrNick') st.nick = e.target.value;
      if (e.target.id === 'qrSave') localStorage.setItem('tvb.reply.save', e.target.checked ? '1' : '0');
    });
    el.addEventListener('change', e => { if (e.target.id === 'qrSave') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  },

  /* 선택값 → 앱 견적 형식 (계산은 기존 calcQuote 그대로) */
  toQuote(wallOverride) {
    const st = this.st, q = newQuote();
    q.sizeId = st.sizeId || q.sizeId;
    const w = wallOverride ?? st.wallId;
    if (w === 'nodrill') { q.method = 'nodrill'; q.noDrillAmount = num(Store.settings.noDrillPrice); }
    else q.wallId = w || 'concrete';
    Store.settings.extras.forEach(x => { if (st.extras[x.id]) q.qty[x.id] = 1; });
    q.source = '당근';
    return q;
  },

  facts() {
    const st = this.st, s = Store.settings;
    const size = s.sizes.find(z => z.id === st.sizeId);
    const wall = s.walls.find(w => w.id === st.wallId);
    const nodrill = st.wallId === 'nodrill';
    const priced = s.sizes.filter(z => z.price != null).map(z => num(z.price));
    const range = priced.length ? `${won(Math.min(...priced))}~${won(Math.max(...priced))}` : '';
    // "석고보드·가벽 +20,000원" (추가비가 있는 벽만)
    const extraWalls = s.walls.filter(w => num(w.price));
    const wallTip = extraWalls.length ? extraWalls.map(w => w.name).join('·') + ' +' + won(Math.max(...extraWalls.map(w => num(w.price)))) : '';
    const extras = s.extras.filter(x => st.extras[x.id]);
    const visit = [st.day, st.time].filter(Boolean).join(' ');
    const vat = s.vatMode === 'add' ? ' (부가세 별도)' : '';
    return { st, s, size, wall, nodrill, range, wallTip, extras, visit, vat, company: (s.company.name || '').trim() };
  },

  shortText() {
    const f = this.facts(), s = f.s;
    const parts = [f.company ? `안녕하세요, ${f.company}입니다!` : '안녕하세요!'];
    const extraTxt = f.extras.length ? `, ${f.extras.map(x => x.name.replace(/ 설치$/, '')).join('·')} 포함` : '';
    if (f.nodrill) {
      const r = calcQuote(this.toQuote());
      parts.push(`${f.size ? f.size.label + ' ' : ''}무타공 설치는 ${won(r.total)}부터입니다${extraTxt ? ` (${extraTxt.slice(2)})` : ''}${f.vat}.`);
    } else if (f.size && f.size.price == null) {
      parts.push(`${f.size.label} TV는 벽 상태를 보고 별도로 견적 드리고 있어요.`);
    } else if (f.size) {
      const r = calcQuote(this.toQuote());
      if (f.wall) parts.push(`${f.size.label} 벽걸이 설치 ${f.wall.name} 벽 기준 ${won(r.total)}입니다${extraTxt ? ` (${extraTxt.slice(2)})` : ''}${f.vat}.`);
      else parts.push(`${f.size.label} 벽걸이 설치 ${won(r.total)}부터입니다 (콘크리트 기준${f.wallTip ? ', ' + f.wallTip : ''}${extraTxt})${f.vat}.`);
    } else {
      parts.push(`벽걸이 설치는 TV 크기별 ${f.range}입니다${f.wall && num(f.wall.price) ? ` (${f.wall.name} +${won(f.wall.price)})` : ''}${f.vat}.`);
    }
    if (s.qrPriceNote) parts.push(s.qrPriceNote.trim());
    if (f.visit) parts.push(`${f.visit} 방문 가능합니다.`);
    const need = [!f.size && 'TV 크기', !f.st.wallId && '벽 종류(벽 사진 한 장이면 충분해요)'].filter(Boolean);
    parts.push(need.length ? `${need.join('와 ')} 알려주시면 바로 확정해 드릴게요!` : (s.qrClosing || '').trim());
    if (this.phoneOn()) parts.push(`전화 상담도 편하게 주세요 ☎ ${this.myPhone()}`);
    return parts.filter(Boolean).join(' ');
  },

  detailText() {
    const f = this.facts(), s = f.s;
    const out = [`[${f.company ? f.company + ' ' : ''}TV 벽걸이 설치 견적]`];
    if (!f.size) {
      out.push('■ TV 크기별 기본 설치비');
      s.sizes.forEach(z => out.push(`- ${z.label}: ${z.price == null ? '별도 견적' : won(z.price)}`));
      if (f.nodrill) out.push(`- 무타공 설치: ${won(s.noDrillPrice)}부터 (기본 설치비 대신)`);
      else if (f.wall && num(f.wall.price)) out.push(`- ${f.wall.name} 타공: +${won(f.wall.price)}`);
      else if (!f.wall && f.wallTip) out.push(`- ${f.wallTip}`);
      f.extras.forEach(x => out.push(`- ${x.name}: +${won(x.price)}`));
    } else if (f.size.price == null && !f.nodrill) {
      out.push(`TV: ${f.size.label} → 벽 상태 확인 후 별도 견적`);
      f.extras.forEach(x => out.push(`- ${x.name}: +${won(x.price)}`));
    } else {
      const r = calcQuote(this.toQuote());
      out.push(`TV: ${f.size.label} / 벽: ${f.nodrill ? '무타공' : f.wall ? f.wall.name : '콘크리트 기준'}`);
      r.lines.filter(l => !(l.hideZero && !l.amount)).forEach(l => out.push(`- ${l.name.replace(/ \(.*\)$/, '')}${l.qty > 1 ? ' ×' + l.qty : ''}: ${won(l.amount)}`));
      if (s.vatMode === 'add') out.push(`- 부가세(10%): ${won(r.vat)}`);
      out.push(`합계: ${won(r.total)}${f.nodrill ? '부터' : ''}`);
      if (!f.wall && !f.nodrill && f.wallTip) out.push(`※ ${f.wallTip}`);
    }
    if (s.qrDetailNote) out.push(s.qrDetailNote.trim());
    if (f.visit) out.push(`방문 가능: ${f.visit}`);
    if (this.phoneOn()) out.push(`☎ 전화 상담: ${this.myPhone()}`);
    return out.join('\n');
  },

  update() {
    const sh = this.shortText(), dt = this.detailText();
    $('#qrShort').textContent = sh;
    $('#qrDetail').textContent = dt;
    const n = dt.length;
    $('#qrCount').textContent = `${n}자${n > 500 ? ' (500자 넘음)' : ''} `;
    $('#qrCount').style.color = n > 500 ? 'var(--red)' : '';
  },

  async copy(kind) {
    const text = kind === 'short' ? this.shortText() : this.detailText();
    await copyText(text);
    let msg = '복사했습니다. 당근 채팅에 붙여넣기 하세요';
    if (this.saveOn()) { this.store(); msg += ' (견적 목록에 저장됨)'; }
    toast(msg);
  },

  /* 당근 문의를 견적으로 저장 (같은 문의는 한 건으로 계속 갱신) */
  store() {
    const st = this.st;
    const prev = this.savedId && Store.get('quotes', this.savedId);
    const q = this.toQuote();
    if (prev) Object.assign(q, { id: prev.id, no: prev.no, date: prev.date, createdAt: prev.createdAt, status: prev.status, customer: prev.customer });
    else q.no = Store.nextQuoteNo(q.date);
    if (!prev || prev.customer.name === '' || prev.customer.name.startsWith('당근 문의')) q.customer.name = st.nick.trim() || '당근 문의 ' + new Date().toTimeString().slice(0, 5);
    if (!prev) q.status = '견적발송';
    const memo = [];
    if (!st.sizeId) memo.push('TV 크기 미확인');
    if (!st.wallId) memo.push('벽 종류 미확인');
    const visit = [st.day, st.time].filter(Boolean).join(' ');
    if (visit) memo.push('방문 가능 안내: ' + visit);
    q.memo = '당근 빠른 답장' + (memo.length ? ' · ' + memo.join(' · ') : '');
    const r = calcQuote(q);
    q.total = r.total;
    q.lines = r.lines.filter(l => !(l.hideZero && !l.amount));
    q.calc = { subtotal: r.subtotal, discount: r.discount, net: r.net, supply: r.supply, vat: r.vat, total: r.total, vatMode: Store.settings.vatMode, sizeLabel: st.sizeId ? r.sizeLabel : '크기 미확인', wallName: r.wallName };
    const saved = Store.upsert('quotes', q);
    this.savedId = saved.id;
    const box = $('#qrSaved');
    if (box) box.innerHTML = `<a class="item mt" href="#quote/${saved.id}">✅ ${esc(saved.no)} 저장됨 · 고객 정보 채우러 가기 ›</a>`;
  }
};
