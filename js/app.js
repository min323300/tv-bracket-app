/* 앱 시작 · 화면 이동 · 홈 화면 */
const APP_VERSION = '1.10.0';

const App = {
  installEvt: null,

  routes: {
    home: { title: '홈', tab: 'home', render: el => App.renderHome(el) },
    quote: { title: '견적 계산', tab: 'quote', render: (el, arg) => QuoteView.render(el, arg) },
    reply: { title: '당근 빠른 답장', tab: 'quote', render: el => ReplyView.render(el) },
    doc: { title: '견적서', tab: 'quote', render: (el, arg) => DocView.render(el, arg) },
    customers: { title: '고객 관리', tab: 'customers', render: el => CustomersView.render(el) },
    customer: { title: '고객 이력', tab: 'customers', render: (el, arg) => CustomersView.renderDetail(el, arg) },
    schedule: { title: '일정', tab: 'schedule', render: el => ScheduleView.render(el) },
    sales: { title: '매출 관리', tab: 'sales', render: el => SalesView.render(el) },
    partners: { title: '매출 관리', tab: 'sales', render: el => { SalesView.tab = 'partners'; SalesView.render(el); } },
    partner: { title: '소개 내역', tab: 'sales', render: (el, arg) => PartnersView.renderDetail(el, arg) },
    settings: { title: '설정', tab: 'settings', render: el => SettingsView.render(el) }
  },

  /* keepScroll: 같은 화면을 새 데이터로 다시 그릴 때(동기화 등) 보던 위치 유지 */
  render(keepScroll = false) {
    const y = window.scrollY;
    if (location.hash.startsWith('#connect/')) return this.connect(location.hash.slice(9));
    const [name, ...rest] = (location.hash.slice(1) || 'home').split('/');
    const arg = rest.length ? decodeURIComponent(rest.join('/')) : '';
    const r = this.routes[name] || this.routes.home;
    $('#pageTitle').textContent = r.title;
    $$('.tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === r.tab));
    closeModal();
    const el = $('#view');
    const fresh = el.cloneNode(false); // 이전 화면의 이벤트 정리
    el.replaceWith(fresh);
    r.render(fresh, arg);
    window.scrollTo(0, keepScroll ? y : 0);
    Sync.updatePill();
    NewInq.badge();
  },

  /* 입력칸을 쓰는 중이면 입력이 끝날 때까지 기다렸다가 다시 그림 (달력·키보드가 닫히지 않게) */
  renderWhenIdle() {
    clearTimeout(this.idleTimer);
    const a = document.activeElement;
    if (!a || !a.matches('input, select, textarea')) { this.render(true); return; }
    const hash = location.hash;
    a.addEventListener('blur', () => {
      // 칸을 벗어나며 누른 버튼이 먼저 처리되도록 잠깐 기다림
      clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => {
        if (location.hash === hash && !$('#modal').innerHTML) this.renderWhenIdle();
      }, 500);
    }, { once: true });
  },

  /* 연결 링크로 들어오면 구글 시트 연결 정보를 이 기기에 저장하고 바로 동기화 */
  async connect(code) {
    try {
      const j = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(code)))));
      if (!j.u || !j.t) throw new Error();
      Store.settings.sheet.url = j.u;
      Store.settings.sheet.token = j.t;
      Store.save(false);
      history.replaceState(null, '', location.pathname + '#home');
      this.render();
      toast('구글 시트에 연결했습니다. 동기화 중…');
      await Sync.run(true);
    } catch {
      history.replaceState(null, '', location.pathname + '#settings');
      this.render();
      toast('연결 링크가 올바르지 않습니다');
    }
  },

  renderHome(el) {
    const today = ymd();
    const qs = Store.list('quotes');
    const todays = qs.filter(q => q.visitDate === today && q.status !== '취소')
      .sort((a, b) => (a.visitTime || '').localeCompare(b.visitTime || ''));
    const m = SalesView.summary(SalesView.range('month', new Date()));
    const waiting = qs.filter(q => q.status === '상담중' || q.status === '견적발송').length;
    const draft = QuoteView.loadDraft();
    const draftTotal = draft && !draft.id ? calcQuote(draft).total : 0;
    const recent = [...qs].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 5);
    el.innerHTML = `
      ${NewInq.section()}
      <a class="hero-btn" href="#reply">⚡ 당근 문의 빠른 답장</a>
      <a class="btn block" href="#quote" id="newQuoteBtn" style="margin-bottom:12px">＋ 새 견적서 작성</a>
      ${draftTotal ? `<a class="item" href="#quote" style="margin-bottom:12px">📝 작성 중인 견적 이어서 하기 · <b>${won(draftTotal)}</b></a>` : ''}
      <section class="card">
        <h2>오늘 일정 · ${fmtDate(today)}</h2>
        <div class="list">${todays.length ? todays.map(q => quoteItem(q, { showAddr: true, actions: true })).join('') : '<div class="empty">오늘 방문 일정이 없습니다.</div>'}</div>
      </section>
      <section class="card">
        <h2>이번 달</h2>
        <div class="stats">
          <div class="stat"><small>매출</small><b>${won(m.revenue)}</b></div>
          <div class="stat"><small>시공 완료</small><b>${m.count}건</b></div>
          <div class="stat"><small>예상 수익</small><b class="${m.profit >= 0 ? 'pos' : 'neg'}">${won(m.profit)}</b></div>
          <div class="stat"><small>응답 대기 견적</small><b>${waiting}건</b></div>
        </div>
      </section>
      <section class="card">
        <h2>최근 견적</h2>
        <div class="list">${recent.length ? recent.map(q => quoteItem(q)).join('') : '<div class="empty">아직 저장된 견적이 없습니다.</div>'}</div>
      </section>
      <section class="card" id="installCard" ${this.installEvt ? '' : 'hidden'}>
        <h2>홈 화면에 앱 추가</h2>
        <button class="btn primary block" id="installBtn">📲 앱 설치하기</button>
      </section>
      ${!Sync.configured() ? `<section class="card"><h2>구글 시트 연결</h2><p class="small muted">시트를 연결하면 휴대폰과 PC에서 같은 데이터를 쓰고, 기기를 잃어버려도 데이터가 남습니다.</p><a class="btn block" href="#settings">설정에서 연결하기</a></section>` : ''}`;
    bindCancel(el, () => this.render());
    $('#newQuoteBtn').onclick = () => { if (draft && draft.id) QuoteView.clearDraft(); };
    const ib = $('#installBtn');
    if (ib) ib.onclick = async () => {
      if (!this.installEvt) return;
      this.installEvt.prompt();
      await this.installEvt.userChoice;
      this.installEvt = null;
      $('#installCard').hidden = true;
    };
  },

  init() {
    Store.load();
    window.addEventListener('hashchange', () => this.render());
    // 새 문의 확인 버튼 (홈·고객 화면 공통)
    document.addEventListener('click', e => {
      const one = e.target.closest('[data-seen]'), all = e.target.closest('[data-seenall]');
      if (!one && !all) return;
      e.preventDefault();
      if (one) NewInq.seen(one.dataset.seen); else NewInq.seenAll();
      this.render(true);
    });
    window.addEventListener('online', () => { Sync.updatePill(); if (Store.data.meta.dirty) Sync.run(false); });
    window.addEventListener('offline', () => Sync.updatePill());
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.installEvt = e;
      const c = $('#installCard'); if (c) c.hidden = false;
    });
    $('#syncBtn').onclick = () => Sync.run(true);
    this.render();
    Alarm.start();
    if (Sync.configured() && navigator.onLine) Sync.run(false);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('service-worker.js').catch(err => console.warn('SW 등록 실패', err));
    }
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
