/* 시공 시간 기록: 시작/종료 버튼 또는 직접 입력, 시공자(본인·직원·하청), 소요 시간 통계 */
const WorkLog = {
  nowLocal() {
    const d = new Date();
    return `${ymd(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  },

  /* 소요 시간(분). 시작·종료가 모두 있어야 계산 */
  minutes(q) {
    if (!q.workStart || !q.workEnd) return null;
    const m = Math.round((new Date(q.workEnd) - new Date(q.workStart)) / 60000);
    return m >= 0 ? m : null;
  },

  fmt(min) {
    if (min == null) return '-';
    const h = Math.floor(min / 60), m = min % 60;
    return h ? `${h}시간${m ? ' ' + m + '분' : ''}` : `${m}분`;
  },

  timeOnly(v) { return v ? v.slice(11, 16) : '--:--'; },

  badgeHtml(q) {
    const min = this.minutes(q);
    if (q.workStart && !q.workEnd) return '<span class="badge ub-red">시공 중</span>';
    return min != null ? `<span class="badge s-시공완료">소요 ${this.fmt(min)}</span>` : '';
  },

  /* 직접 입력 중에는 입력칸을 건드리지 않고 소요 시간·버튼 표시만 바꿈 (다시 그리면 달력 창이 닫힘) */
  refreshTimes(box, q) {
    $('#wkBadge', box).innerHTML = this.badgeHtml(q);
    const st = $('#wkStart', box), en = $('#wkEnd', box);
    $('small', st).textContent = this.timeOnly(q.workStart);
    $('small', en).textContent = this.timeOnly(q.workEnd);
    st.classList.toggle('primary', !q.workStart);
    en.classList.toggle('primary', !!q.workStart && !q.workEnd);
    en.disabled = !q.workStart;
  },

  renderSection(box, q, onDone) {
    const s = Store.settings;
    const running = q.workStart && !q.workEnd;
    box.innerHTML = `
      <div class="row"><h2 style="margin:0">⏱️ 시공 시간</h2><span class="spacer"></span>
        <span id="wkBadge">${this.badgeHtml(q)}</span></div>
      <label class="field mt"><span>시공자</span></label>
      <div class="chips" id="wkChips">
        ${s.workers.map(w => `<button type="button" class="chip ${q.worker === w ? 'on' : ''}" data-wk="${esc(w)}" style="min-height:46px"><b>${esc(w)}</b></button>`).join('')}
      </div>
      <div class="grid2 mt">
        <button class="btn ${!q.workStart ? 'primary' : ''}" id="wkStart">▶ 시공 시작<br><small>${this.timeOnly(q.workStart)}</small></button>
        <button class="btn ${running ? 'primary' : ''}" id="wkEnd" ${q.workStart ? '' : 'disabled'}>■ 시공 종료<br><small>${this.timeOnly(q.workEnd)}</small></button>
      </div>
      <div class="mt">
        <label class="field"><span>시작 (직접 입력)</span><input class="input" type="datetime-local" id="wkS" value="${esc(q.workStart || '')}"></label>
        <label class="field"><span>종료 (직접 입력)</span><input class="input" type="datetime-local" id="wkE" value="${esc(q.workEnd || '')}"></label>
      </div>
      <label class="field"><span>하청 지급액 (하청을 준 경우, 선택)</span><input class="input money" id="wkPay" value="${moneyVal(q.subPay)}" placeholder="0"></label>`;
    bindMoneyInputs(box);

    const save = (msg) => { Store.upsert('quotes', q); if (msg) toast(msg); this.renderSection(box, q, onDone); };
    box.onclick = async e => {
      const w = e.target.closest('[data-wk]')?.dataset.wk;
      if (w != null) { q.worker = q.worker === w ? '' : w; return save(); }
      if (e.target.closest('#wkStart')) {
        if (q.workStart && !(await confirmBox('시작 시간을 지금으로 다시 기록할까요?'))) return;
        q.workStart = this.nowLocal(); delete q.workEnd;
        if (q.status !== '시공완료') q.status = '예약완료';
        return save('시공 시작 ' + this.timeOnly(q.workStart));
      }
      if (e.target.closest('#wkEnd')) {
        q.workEnd = this.nowLocal();
        const m = this.minutes(q);
        Store.upsert('quotes', q);
        toast(`시공 종료 · 소요 ${this.fmt(m)}`);
        if (q.status !== '시공완료' && await confirmBox(`소요 시간 ${this.fmt(m)}. 상태를 '시공완료'로 바꿀까요?`)) {
          q.status = '시공완료'; q.doneDate = q.workEnd.slice(0, 10);
          Store.upsert('quotes', q);
          onDone && onDone();
          return;
        }
        this.renderSection(box, q, onDone);
      }
    };
    box.onchange = e => {
      if (e.target.id === 'wkS' || e.target.id === 'wkE') {
        if (e.target.validity.badInput) return; // 날짜·시간을 아직 일부만 채운 상태
        q[e.target.id === 'wkS' ? 'workStart' : 'workEnd'] = e.target.value;
        Store.upsert('quotes', q);
        this.refreshTimes(box, q);
      }
      if (e.target.id === 'wkPay') { q.subPay = num(e.target.value); Store.upsert('quotes', q); toast('하청 지급액 저장'); }
    };
  },

  /* 매출 화면: 기간 내 시공완료 건의 시공자별·크기별·공법별 평균 소요 시간 */
  statsHtml(done) {
    const timed = done.filter(q => this.minutes(q) != null);
    const group = (keyFn) => {
      const g = {};
      done.forEach(q => {
        const k = keyFn(q) || '미입력';
        const x = g[k] = g[k] || { n: 0, tn: 0, min: 0, amt: 0, pay: 0 };
        x.n++; x.amt += num(q.total); x.pay += num(q.subPay);
        const m = this.minutes(q);
        if (m != null) { x.tn++; x.min += m; }
      });
      return Object.entries(g).sort((a, b) => b[1].n - a[1].n);
    };
    const table = (title, rows, withPay) => `
      <h3>${title}</h3>
      <table class="srcs"><tr><th></th><th>건수</th><th>평균 시간</th><th>평균 금액</th>${withPay ? '<th>시간당</th>' : ''}</tr>
      ${rows.map(([k, x]) => {
        const avgMin = x.tn ? Math.round(x.min / x.tn) : null;
        const perHour = x.tn && x.min ? Math.round((x.amt / x.n) / (x.min / x.tn) * 60) : null;
        return `<tr><td><b>${esc(k)}</b>${withPay && x.pay ? `<br><small>하청 ${won(x.pay)}</small>` : ''}</td><td>${x.n}</td><td>${this.fmt(avgMin)}</td><td>${won(x.amt / x.n)}</td>${withPay ? `<td>${perHour ? won(perHour) : '-'}</td>` : ''}</tr>`;
      }).join('')}</table>`;
    if (!done.length) return '<div class="empty">이 기간 시공 완료 건이 없습니다.</div>';
    return `
      <p class="small muted">시간 기록 ${timed.length}건 / 시공완료 ${done.length}건 기준</p>
      ${table('시공자별', group(q => q.worker), true)}
      ${table('TV 크기별', group(q => q.calc?.sizeLabel))}
      ${table('공법별', group(q => isCurtain(q) ? '커튼·블라인드' : q.method === 'nodrill' ? '무타공' : (q.calc?.wallName || '') + ' 타공'))}`;
  }
};
