/* 구글 시트 동기화 (Apps Script 웹앱 경유)
   - 데이터는 항상 이 기기(브라우저)에 먼저 저장되고, 인터넷이 될 때 시트와 주고받습니다.
   - 같은 항목을 두 기기에서 고친 경우 더 나중에 고친 쪽이 남습니다. */
const Sync = {
  timer: null,
  busy: false,

  configured() { const s = Store.settings.sheet; return !!(s.url && s.token); },

  async call(action, extra = {}) {
    const s = Store.settings.sheet;
    const res = await fetch(s.url, {
      method: 'POST',
      // text/plain 으로 보내면 브라우저 사전 요청(CORS preflight) 없이 Apps Script에 전달됩니다.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: s.token, action, ...extra }),
      redirect: 'follow'
    });
    const text = await res.text();
    let j;
    try { j = JSON.parse(text); } catch { throw new Error('응답 형식 오류 (웹앱 주소와 배포 권한을 확인하세요)'); }
    if (!j.ok) throw new Error(j.error || '알 수 없는 오류');
    return j;
  },

  async test() {
    if (!this.configured()) return { ok: false, error: '웹앱 주소와 비밀 키를 입력하세요' };
    try { const j = await this.call('ping'); return { ok: true, name: j.name }; }
    catch (e) { return { ok: false, error: e.message }; }
  },

  /* 저장 후 3초 뒤 자동 동기화 */
  schedule() {
    this.updatePill();
    if (!this.configured() || !Store.settings.sheet.auto) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(false), 3000);
  },

  merge(localArr, remoteArr) {
    const map = new Map();
    localArr.forEach(r => map.set(r.id, r));
    (remoteArr || []).forEach(r => {
      if (!r || !r.id) return;
      const l = map.get(r.id);
      if (!l || (r.updatedAt || '') > (l.updatedAt || '')) map.set(r.id, r);
    });
    return [...map.values()];
  },

  async run(manual) {
    if (!this.configured()) { if (manual) toast('설정에서 구글 시트 연결 정보를 먼저 입력하세요'); return; }
    if (!navigator.onLine) { if (manual) toast('인터넷 연결이 없어 나중에 동기화합니다'); this.updatePill(); return; }
    if (this.busy) return;
    this.busy = true;
    this.updatePill('busy');
    try {
      const remote = (await this.call('pull')).data || {};
      const d = Store.data;
      d.quotes = this.merge(d.quotes, remote.quotes);
      d.ledger = this.merge(d.ledger, remote.ledger);
      d.expenses = this.merge(d.expenses, remote.expenses);
      if (remote.settings && (remote.settingsAt || '') > (d.meta.settingsAt || '')) {
        const keepSheet = d.settings.sheet;
        d.settings = Object.assign(defaultSettings(), remote.settings, { sheet: keepSheet });
        d.meta.settingsAt = remote.settingsAt;
        fixCompanyName(d);
      }
      // 문의 페이지(소개업체 링크 포함)로 들어온 문의를 고객 목록으로 가져오기
      const newInq = Partners.importInquiries(remote.inquiries);
      if (newInq) { toast(`🆕 새 문의 ${newInq}건이 들어왔습니다`); NewInq.badge(); }
      // 시트 '앱으로가져오기' 탭에 적힌 매출·경비·매입·판매 가져오기
      const inbox = Inbox.import(remote.inbox);
      if (inbox.added) setTimeout(() => toast(`구글 시트에서 ${inbox.added}건을 가져왔습니다`), newInq ? 2500 : 0);
      // 견적번호 순번도 합쳐서 기기 간 번호 중복 방지
      d.meta.seq = Object.assign({}, remote.seq || {}, d.meta.seq);
      Object.keys(remote.seq || {}).forEach(k => { d.meta.seq[k] = Math.max(d.meta.seq[k] || 0, remote.seq[k]); });

      const settings = JSON.parse(JSON.stringify(d.settings));
      delete settings.sheet; // 연결 정보는 시트에 올리지 않음
      await this.call('push', { data: { quotes: d.quotes, ledger: d.ledger, expenses: d.expenses, settings, settingsAt: d.meta.settingsAt || '', seq: d.meta.seq, inboxDone: inbox.ids } });
      d.meta.dirty = false;
      d.meta.lastSync = new Date().toISOString();
      Store.save(false);
      this.lastError = '';
      if (manual) toast('구글 시트와 동기화했습니다');
      if (typeof App !== 'undefined' && !$('#modal').innerHTML && !/^#(quote|settings)/.test(location.hash)) App.renderWhenIdle(); // 보던 위치 유지, 입력 중이면 끝난 뒤에
    } catch (e) {
      this.lastError = e.message;
      toast('동기화 실패: ' + e.message);
    } finally {
      this.busy = false;
      this.updatePill();
    }
  },

  updatePill(state) {
    const b = $('#syncBtn');
    if (!b) return;
    if (!this.configured()) { b.hidden = false; b.className = 'sync-pill err'; b.textContent = '시트 미연결'; b.onclick = () => { location.hash = '#settings'; }; return; }
    b.onclick = () => this.run(true);
    b.hidden = false;
    b.className = 'sync-pill';
    if (state === 'busy') { b.textContent = '동기화 중…'; return; }
    if (this.lastError) { b.textContent = '⚠ 동기화 실패'; b.classList.add('err'); }
    else if (Store.data.meta.dirty) { b.textContent = navigator.onLine ? '● 동기화 대기' : '● 오프라인 저장됨'; b.classList.add('pending'); }
    else { b.textContent = '✓ 시트 동기화됨'; b.classList.add('ok'); }
  }
};
