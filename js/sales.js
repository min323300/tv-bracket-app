/* 매출 관리 · 브라켓 매입/판매 · 경비 */
const SalesView = {
  tab: 'stats',
  period: 'month', // day | week | month
  anchor: null,    // 기준 날짜

  render(el) {
    if (!this.anchor) this.anchor = new Date();
    el.innerHTML = `
      <div class="seg" id="salesTabs">
        <button data-t="stats" class="${this.tab === 'stats' ? 'on' : ''}">매출 통계</button>
        <button data-t="ledger" class="${this.tab === 'ledger' ? 'on' : ''}">브라켓 매입·판매</button>
        <button data-t="expense" class="${this.tab === 'expense' ? 'on' : ''}">광고비·경비</button>
      </div>
      <div id="salesBody" class="mt"></div>`;
    $('#salesTabs').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      this.tab = b.dataset.t; this.render(el);
    };
    const body = $('#salesBody');
    if (this.tab === 'stats') this.renderStats(body);
    if (this.tab === 'ledger') this.renderLedger(body);
    if (this.tab === 'expense') this.renderExpense(body);
  },

  /* 기간 [start, end) 계산 */
  range(period = this.period, anchor = this.anchor) {
    let s, e, label;
    if (period === 'day') {
      s = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
      e = new Date(s); e.setDate(e.getDate() + 1);
      label = fmtDate(ymd(s));
    } else if (period === 'week') {
      s = weekStart(anchor);
      e = new Date(s); e.setDate(e.getDate() + 7);
      const last = new Date(e); last.setDate(last.getDate() - 1);
      label = `${s.getMonth() + 1}/${s.getDate()} ~ ${last.getMonth() + 1}/${last.getDate()}`;
    } else {
      s = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      e = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1);
      label = `${s.getFullYear()}년 ${s.getMonth() + 1}월`;
    }
    return { s: ymd(s), e: ymd(e), label };
  },

  summary(r) {
    const inR = d => d && d >= r.s && d < r.e;
    const done = Store.list('quotes').filter(q => q.status === '시공완료' && inR(q.doneDate || q.visitDate || q.date));
    const install = done.reduce((a, q) => a + num(q.total), 0);
    const led = Store.list('ledger').filter(x => inR(x.date));
    const bracketSales = led.filter(x => x.kind === 'sell').reduce((a, x) => a + num(x.qty) * num(x.unit), 0);
    const purchase = led.filter(x => x.kind === 'buy').reduce((a, x) => a + num(x.qty) * num(x.unit), 0);
    const subPay = Store.list('quotes').filter(q => q.status === '시공완료' && inR(q.doneDate || q.visitDate || q.date)).reduce((a, q) => a + num(q.subPay), 0);
    const exps = Store.list('expenses').filter(x => inR(x.date));
    const byCat = {};
    EXPENSE_CATS.forEach(c => byCat[c] = 0);
    exps.forEach(x => byCat[x.category] = (byCat[x.category] || 0) + num(x.amount));
    const expTotal = Object.values(byCat).reduce((a, b) => a + b, 0);
    const vat = done.reduce((a, q) => a + (q.calc?.vatMode && q.calc.vatMode !== 'none' ? num(q.calc.vat) : 0), 0);
    const revenue = install + bracketSales;
    const refFee = done.reduce((a, q) => a + Partners.fee(q), 0); // 소개업체 소개비 (시공완료 건)
    return {
      done, count: done.length, install, bracketSales, revenue, purchase, byCat, expTotal, vat,
      avg: done.length ? Math.round(install / done.length) : 0,
      subPay, refFee, profit: revenue - vat - purchase - expTotal - subPay - refFee
    };
  },

  renderStats(body) {
    const r = this.range(), m = this.summary(r);
    body.innerHTML = `
      <div class="seg" id="periodSeg">
        ${[['day', '일별'], ['week', '주별'], ['month', '월별']].map(([k, l]) => `<button data-p="${k}" class="${this.period === k ? 'on' : ''}">${l}</button>`).join('')}
      </div>
      <section class="card">
        <div class="row">
          <button class="btn sm" data-nav="-1" aria-label="이전">◀</button>
          <h2 style="flex:1;text-align:center;margin:0">${r.label}</h2>
          <button class="btn sm" data-nav="1" aria-label="다음">▶</button>
        </div>
        <div class="stats mt">
          <div class="stat"><small>총 매출</small><b>${won(m.revenue)}</b></div>
          <div class="stat"><small>시공 완료</small><b>${m.count}건</b></div>
          <div class="stat"><small>평균 시공 금액</small><b>${won(m.avg)}</b></div>
          <div class="stat"><small>예상 수익</small><b class="${m.profit >= 0 ? 'pos' : 'neg'}">${won(m.profit)}</b></div>
        </div>
        <table class="lines mt">
          <tr><td>시공 매출</td><td>${won(m.install)}</td></tr>
          <tr><td>중고·신품 브라켓 판매</td><td>${won(m.bracketSales)}</td></tr>
          ${m.vat ? `<tr class="disc"><td>부가세 (납부 예정)</td><td>-${won(m.vat)}</td></tr>` : ''}
          ${m.subPay ? `<tr class="disc"><td>하청 지급</td><td>-${won(m.subPay)}</td></tr>` : ''}
          ${m.refFee ? `<tr class="disc"><td>소개업체 소개비</td><td>-${won(m.refFee)}</td></tr>` : ''}
          <tr class="disc"><td>브라켓 매입</td><td>-${won(m.purchase)}</td></tr>
          ${EXPENSE_CATS.map(c => `<tr class="disc"><td>${c}</td><td>-${won(m.byCat[c])}</td></tr>`).join('')}
          <tr class="total"><td>예상 수익</td><td>${won(m.profit)}</td></tr>
        </table>
      </section>
      <section class="card">
        <h2>매출 추이</h2>
        <canvas class="chart" id="salesChart"></canvas>
      </section>
      <section class="card">
        <h2>시공 시간 · 시공자별 (${r.label})</h2>
        ${WorkLog.statsHtml(m.done)}
      </section>
      <section class="card">
        <h2>🤝 소개업체 · 소개비</h2>
        ${(() => { const u = Partners.unpaidTotal(); return `<p class="small">${Partners.list().length ? `등록 업체 ${Partners.list().length}곳 · 미정산 <b>${won(u.amount)}</b> (${u.count}건)` : '업체별 전용 예약 링크를 만들면 소개 고객과 소개비가 자동으로 정리됩니다.'}</p>`; })()}
        <a class="btn block" href="#partners">소개업체 관리 · 정산</a>
      </section>
      <section class="card">
        <h2>문의 경로별 (${r.label})</h2>
        ${this.sourceTable(r)}
      </section>
      <section class="card">
        <h2>이 기간 시공 완료 (${m.count}건)</h2>
        <div class="list">${m.done.length ? m.done.map(q => quoteItem(q)).join('') : '<div class="empty">시공 완료 건이 없습니다.</div>'}</div>
      </section>
      <section class="card">
        <h2>CSV 내보내기 (엑셀)</h2>
        <div class="btn-col">
          <button class="btn" data-csv="quotes">견적·고객 전체</button>
          <button class="btn" data-csv="ledger">브라켓 매입·판매</button>
          <button class="btn" data-csv="expenses">광고비·경비</button>
          <button class="btn" data-csv="monthly">월별 매출 요약</button>
        </div>
      </section>`;
    $('#periodSeg').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      this.period = b.dataset.p; this.renderStats(body);
    };
    body.onclick = e => {
      const n = e.target.closest('[data-nav]')?.dataset.nav;
      if (n) {
        const a = this.anchor, d = Number(n);
        if (this.period === 'day') a.setDate(a.getDate() + d);
        else if (this.period === 'week') a.setDate(a.getDate() + 7 * d);
        else a.setMonth(a.getMonth() + d, 1);
        this.renderStats(body);
      }
      const c = e.target.closest('[data-csv]')?.dataset.csv;
      if (c) this.exportCsv(c);
    };
    this.drawChart();
  },

  /* 경로별: 이 기간에 작성된 견적(문의) 수, 시공완료 수·매출, 전환율 */
  sourceTable(r) {
    const inR = d => d && d >= r.s && d < r.e;
    const qs = Store.list('quotes');
    const names = [...Store.settings.sources];
    const rows = {};
    const row = k => rows[k] = rows[k] || { ask: 0, done: 0, amt: 0 };
    qs.forEach(q => {
      const k = q.source || '미입력';
      if (inR(q.date)) row(k).ask++;
      if (q.status === '시공완료' && inR(q.doneDate || q.visitDate || q.date)) { row(k).done++; row(k).amt += num(q.total); }
    });
    Object.keys(rows).forEach(k => { if (!names.includes(k)) names.push(k); });
    const list = names.filter(k => rows[k]);
    if (!list.length) return '<div class="empty">이 기간 문의가 없습니다.</div>';
    const maxAmt = Math.max(...list.map(k => rows[k].amt), 1);
    return `<table class="srcs">
      <tr><th>경로</th><th>문의</th><th>시공</th><th>매출</th></tr>
      ${list.sort((a, b) => rows[b].amt - rows[a].amt || rows[b].ask - rows[a].ask).map(k => {
        const x = rows[k], rate = x.ask ? Math.round(x.done / x.ask * 100) : 0;
        return `<tr><td><b>${esc(k)}</b></td><td>${x.ask}</td><td>${x.done}${x.ask ? `<small> (${rate}%)</small>` : ''}</td>
          <td>${won(x.amt)}<div class="bar"><i style="width:${Math.round(x.amt / maxAmt * 100)}%"></i></div></td></tr>`;
      }).join('')}
    </table>
    <p class="small muted">문의 = 이 기간에 작성한 견적 수, 시공 = 이 기간 시공완료 수 (괄호는 문의 대비 시공 비율)</p>`;
  },

  drawChart() {
    const cv = $('#salesChart'); if (!cv) return;
    const n = this.period === 'month' ? 12 : this.period === 'week' ? 8 : 14;
    const pts = [];
    for (let i = n - 1; i >= 0; i--) {
      const a = new Date(this.anchor);
      if (this.period === 'day') a.setDate(a.getDate() - i);
      else if (this.period === 'week') a.setDate(a.getDate() - 7 * i);
      else a.setMonth(a.getMonth() - i, 1);
      const r = this.range(this.period, a);
      const lab = this.period === 'month' ? `${a.getMonth() + 1}월` : this.period === 'week' ? r.label.split(' ~ ')[0] : `${a.getDate()}`;
      pts.push({ lab, v: this.summary(r).revenue, cur: i === 0 });
    }
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth || 320, H = cv.clientHeight || 220;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    g.clearRect(0, 0, W, H);
    const max = Math.max(...pts.map(p => p.v), 10000);
    const top = 22, bottom = 24, left = 4, right = 4;
    const bw = (W - left - right) / n;
    g.strokeStyle = '#e7e7ea'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(left, H - bottom + .5); g.lineTo(W - right, H - bottom + .5); g.stroke();
    g.font = '11px sans-serif'; g.textAlign = 'center';
    pts.forEach((p, i) => {
      const h = (H - top - bottom) * (p.v / max);
      const x = left + i * bw + bw * 0.18, w = bw * 0.64, y = H - bottom - h;
      g.fillStyle = p.cur ? '#f97316' : '#fdba74';
      if (h > 0) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, [4, 4, 0, 0]) : g.rect(x, y, w, h); g.fill(); }
      g.fillStyle = '#6b7280';
      g.fillText(p.lab, x + w / 2, H - 8);
      if (p.v && (p.cur || n <= 8 || p.v === max)) {
        g.fillStyle = '#1f2328';
        g.fillText(p.v >= 10000 ? (Math.round(p.v / 1000) / 10) + '만' : p.v.toLocaleString(), x + w / 2, y - 5);
      }
    });
  },

  /* ----- 브라켓 매입·판매 ----- */
  renderLedger(body) {
    const st = Store.stock();
    const rows = Store.list('ledger').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    body.innerHTML = `
      <section class="card">
        <h2>브라켓 재고</h2>
        <div class="stats">
          <div class="stat"><small>신품 재고 · 평균 매입가</small><b>${st.new}개</b> <span class="small muted">${won(Store.avgCost('new'))}</span></div>
          <div class="stat"><small>중고 재고 · 평균 매입가</small><b>${st.used}개</b> <span class="small muted">${won(Store.avgCost('used'))}</span></div>
        </div>
        <p class="small muted">재고 = 매입 − 판매 − 시공완료 견적에서 "재고에서 사용"으로 선택한 수량</p>
        <div class="grid2"><button class="btn primary" data-add="buy">+ 매입 등록</button><button class="btn" data-add="sell">+ 판매 등록</button></div>
      </section>
      <section class="card">
        <h2>매입·판매 내역</h2>
        <div class="list">${rows.length ? rows.map(x => `
          <div class="item" data-edit="${x.id}">
            <div class="top"><span class="badge ${x.grade}">${x.grade === 'new' ? '신품' : '중고'}</span>
              <b>${x.kind === 'buy' ? '매입' : '판매'} · ${esc(x.item || '브라켓')}</b>
              <span class="amt" style="color:${x.kind === 'buy' ? 'var(--red)' : 'var(--green)'}">${x.kind === 'buy' ? '-' : '+'}${won(num(x.qty) * num(x.unit))}</span></div>
            <div class="meta">${fmtDate(x.date)} · ${num(x.qty)}개 × ${won(x.unit)}${x.party ? ' · ' + esc(x.party) : ''}${x.memo ? '<br>' + esc(x.memo) : ''}</div>
          </div>`).join('') : '<div class="empty">등록된 내역이 없습니다.</div>'}</div>
      </section>`;
    body.onclick = e => {
      const add = e.target.closest('[data-add]')?.dataset.add;
      if (add) return this.ledgerForm({ kind: add, grade: 'new', date: ymd(), qty: 1 }, body);
      const id = e.target.closest('[data-edit]')?.dataset.edit;
      if (id) this.ledgerForm(JSON.parse(JSON.stringify(Store.get('ledger', id))), body);
    };
  },

  ledgerForm(x, body) {
    openModal(`
      <h2>${x.id ? '내역 수정' : x.kind === 'buy' ? '브라켓 매입 등록' : '브라켓 판매 등록'}</h2>
      <div class="chips two" id="lkind">
        <button type="button" class="chip ${x.kind === 'buy' ? 'on' : ''}" data-v="buy"><b>매입</b></button>
        <button type="button" class="chip ${x.kind === 'sell' ? 'on' : ''}" data-v="sell"><b>판매</b></button>
      </div>
      <div class="chips two mt" id="lgrade">
        <button type="button" class="chip ${x.grade === 'new' ? 'on' : ''}" data-v="new"><b>신품</b></button>
        <button type="button" class="chip ${x.grade === 'used' ? 'on' : ''}" data-v="used"><b>중고</b></button>
      </div>
      <label class="field mt"><span>날짜</span><input class="input" type="date" id="ldate" value="${esc(x.date)}"></label>
      <label class="field"><span>품목 (모델·규격)</span><input class="input" id="litem" value="${esc(x.item || '')}" placeholder="예: 고정형 32~85인치"></label>
      <label class="field"><span id="lpartyLabel">${x.kind === 'buy' ? '매입처' : '판매처'}</span><input class="input" id="lparty" value="${esc(x.party || '')}" placeholder="예: 당근 거래, 도매상"></label>
      <div class="grid2">
        <label class="field"><span>수량</span><input class="input" type="number" inputmode="numeric" min="1" id="lqty" value="${num(x.qty) || 1}"></label>
        <label class="field"><span>단가</span><input class="input money" id="lunit" value="${moneyVal(x.unit)}"></label>
      </div>
      <label class="field"><span>메모</span><input class="input" id="lmemo" value="${esc(x.memo || '')}"></label>
      <div class="grid2 mt">
        ${x.id ? '<button class="btn danger" id="ldel">삭제</button>' : '<button class="btn" id="lcancel">취소</button>'}
        <button class="btn primary" id="lsave">저장</button>
      </div>`, sheet => {
      bindMoneyInputs(sheet);
      const pick = (boxId, key) => $('#' + boxId, sheet).onclick = e => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        x[key] = b.dataset.v;
        $$('#' + boxId + ' .chip', sheet).forEach(c => c.classList.toggle('on', c === b));
        if (key === 'kind') $('#lpartyLabel', sheet).textContent = x.kind === 'buy' ? '매입처' : '판매처';
      };
      pick('lkind', 'kind'); pick('lgrade', 'grade');
      $('#lcancel', sheet) && ($('#lcancel', sheet).onclick = closeModal);
      $('#ldel', sheet) && ($('#ldel', sheet).onclick = async () => {
        if (await confirmBox('이 내역을 삭제할까요?')) { Store.remove('ledger', x.id); this.renderLedger(body); toast('삭제했습니다'); }
      });
      $('#lsave', sheet).onclick = () => {
        x.date = $('#ldate', sheet).value || ymd();
        x.item = $('#litem', sheet).value.trim();
        x.party = $('#lparty', sheet).value.trim();
        x.qty = Math.max(1, num($('#lqty', sheet).value));
        x.unit = num($('#lunit', sheet).value);
        x.memo = $('#lmemo', sheet).value.trim();
        if (!x.unit) { toast('단가를 입력해 주세요'); return; }
        Store.upsert('ledger', x);
        closeModal();
        this.renderLedger(body);
        toast('저장했습니다');
      };
    });
  },

  /* ----- 광고비·경비 ----- */
  renderExpense(body) {
    const rows = Store.list('expenses').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const r = this.range('month', new Date()), m = this.summary(r);
    body.innerHTML = `
      <section class="card">
        <h2>이번 달 경비 ${won(m.expTotal)}</h2>
        <div class="stats">${EXPENSE_CATS.map(c => `<div class="stat"><small>${c}</small><b>${won(m.byCat[c])}</b></div>`).join('')}</div>
        <button class="btn primary block mt" id="addExp">+ 경비 등록</button>
      </section>
      <section class="card">
        <h2>경비 내역</h2>
        <div class="list">${rows.length ? rows.map(x => `
          <div class="item" data-edit="${x.id}">
            <div class="top"><span class="badge">${esc(x.category)}</span><b>${esc(x.memo || x.category)}</b><span class="amt">${won(x.amount)}</span></div>
            <div class="meta">${fmtDate(x.date)}</div>
          </div>`).join('') : '<div class="empty">등록된 경비가 없습니다.</div>'}</div>
      </section>`;
    body.onclick = e => {
      if (e.target.closest('#addExp')) return this.expenseForm({ date: ymd(), category: '광고비' }, body);
      const id = e.target.closest('[data-edit]')?.dataset.edit;
      if (id) this.expenseForm(JSON.parse(JSON.stringify(Store.get('expenses', id))), body);
    };
  },

  expenseForm(x, body) {
    openModal(`
      <h2>${x.id ? '경비 수정' : '경비 등록'}</h2>
      <div class="chips two" id="ecat">${EXPENSE_CATS.map(c => `<button type="button" class="chip ${x.category === c ? 'on' : ''}" data-v="${c}"><b>${c}</b></button>`).join('')}</div>
      <label class="field mt"><span>날짜</span><input class="input" type="date" id="edate" value="${esc(x.date)}"></label>
      <label class="field"><span>금액</span><input class="input money" id="eamt" value="${moneyVal(x.amount)}"></label>
      <label class="field"><span>내용</span><input class="input" id="ememo" value="${esc(x.memo || '')}" placeholder="예: 당근 비즈프로필 광고, 주유비"></label>
      <div class="grid2 mt">
        ${x.id ? '<button class="btn danger" id="edel">삭제</button>' : '<button class="btn" id="ecancel">취소</button>'}
        <button class="btn primary" id="esave">저장</button>
      </div>`, sheet => {
      bindMoneyInputs(sheet);
      $('#ecat', sheet).onclick = e => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        x.category = b.dataset.v;
        $$('#ecat .chip', sheet).forEach(c => c.classList.toggle('on', c === b));
      };
      $('#ecancel', sheet) && ($('#ecancel', sheet).onclick = closeModal);
      $('#edel', sheet) && ($('#edel', sheet).onclick = async () => {
        if (await confirmBox('이 경비를 삭제할까요?')) { Store.remove('expenses', x.id); this.renderExpense(body); toast('삭제했습니다'); }
      });
      $('#esave', sheet).onclick = () => {
        x.date = $('#edate', sheet).value || ymd();
        x.amount = num($('#eamt', sheet).value);
        x.memo = $('#ememo', sheet).value.trim();
        if (!x.amount) { toast('금액을 입력해 주세요'); return; }
        Store.upsert('expenses', x);
        closeModal();
        this.renderExpense(body);
        toast('저장했습니다');
      };
    });
  },

  /* ----- CSV (엑셀에서 한글이 깨지지 않도록 BOM 포함) ----- */
  exportCsv(kind) {
    const cell = v => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    let head, rows;
    if (kind === 'quotes') {
      head = ['견적번호', '작성일', '상태', '문의경로', '고객명', '연락처', '주소', 'TV크기', '모델명', '벽체', '공법', '방문일', '방문시간', '시공완료일', '할인', '부가세', '총액', '항목내역', '특이사항', '메모', '시공자', '시공시작', '시공종료', '소요(분)', '하청지급액', '소개업체', '소개코드', '소개비', '소개비정산'];
      rows = Store.list('quotes').sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(q => [
        q.no, q.date, q.status, q.source || '', q.customer.name, fmtPhone(q.customer.phone), q.customer.address, q.calc?.sizeLabel, q.tvModel,
        q.calc?.wallName, q.method === 'nodrill' ? '무타공' : '타공', q.visitDate, q.visitTime, q.doneDate || '',
        q.calc?.discount || 0, q.calc?.vat || 0, q.total, (q.lines || []).map(l => `${l.name}${l.qty > 1 ? 'x' + l.qty : ''} ${l.amount}`).join(' / '),
        q.conditions, q.memo, q.worker || '', (q.workStart || '').replace('T', ' '), (q.workEnd || '').replace('T', ' '), WorkLog.minutes(q) ?? '', q.subPay || '',
        q.partnerName || '', q.refCode || '', q.partnerId ? num(q.refFee) : '', q.partnerId ? (q.refPaid ? '정산완료' + (q.refPaidDate ? ' ' + q.refPaidDate : '') : '미정산') : '']);
    } else if (kind === 'ledger') {
      head = ['날짜', '구분', '상태', '품목', '거래처', '수량', '단가', '금액', '메모'];
      rows = Store.list('ledger').sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(x => [
        x.date, x.kind === 'buy' ? '매입' : '판매', x.grade === 'new' ? '신품' : '중고', x.item, x.party, x.qty, x.unit, num(x.qty) * num(x.unit), x.memo]);
    } else if (kind === 'expenses') {
      head = ['날짜', '분류', '금액', '내용'];
      rows = Store.list('expenses').sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(x => [x.date, x.category, x.amount, x.memo]);
    } else {
      head = ['월', '시공건수', '시공매출', '브라켓판매', '총매출', '평균시공금액', '부가세', '브라켓매입', ...EXPENSE_CATS, '하청지급', '소개비', '예상수익'];
      const dates = [...Store.list('quotes').map(q => q.doneDate || q.date), ...Store.list('ledger').map(x => x.date), ...Store.list('expenses').map(x => x.date)].filter(Boolean).sort();
      rows = [];
      if (dates.length) {
        const a = parseYmd(dates[0]); a.setDate(1);
        const end = parseYmd(dates[dates.length - 1]);
        while (a <= end) {
          const r = this.range('month', a), m = this.summary(r);
          rows.push([`${a.getFullYear()}-${pad2(a.getMonth() + 1)}`, m.count, m.install, m.bracketSales, m.revenue, m.avg, m.vat, m.purchase, ...EXPENSE_CATS.map(c => m.byCat[c]), m.subPay, m.refFee, m.profit]);
          a.setMonth(a.getMonth() + 1);
        }
      }
    }
    const csv = '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
    const names = { quotes: 'quotes', ledger: 'bracket-ledger', expenses: 'expenses', monthly: 'monthly-sales' };
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${names[kind]}_${ymd()}.csv`);
    toast('CSV 파일을 저장했습니다');
  }
};
