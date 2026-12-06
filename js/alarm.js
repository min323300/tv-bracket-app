/* 일정 색상(파랑 → 주황 → 빨강)과 방문 1시간 전 알람
   ※ 웹앱은 앱이 열려 있을 때(화면 켜짐 또는 뒤에 떠 있을 때) 알람이 울립니다. */
const Alarm = {
  timer: null,
  audio: null,
  KEY: 'tvb.alarmed',

  cfg() {
    const a = Store.settings.alarm || {};
    return { orangeHours: num(a.orangeHours) || 3, redMinutes: num(a.redMinutes) || 60, on: a.on !== false };
  },

  visitTime(q) {
    if (!q.visitDate) return null;
    const d = parseYmd(q.visitDate);
    const [h, m] = (q.visitTime || '09:00').split(':').map(Number);
    d.setHours(h || 0, m || 0, 0, 0);
    return d;
  },

  /* 남은 시간에 따라 색상 단계 */
  level(q, now = new Date()) {
    if (q.status === '취소') return '';
    if (q.status === '시공완료') return 'done';
    const t = this.visitTime(q);
    if (!t) return '';
    const min = (t - now) / 60000;
    const c = this.cfg();
    if (min < -60) return 'past';
    if (min <= c.redMinutes) return 'red';
    if (min <= c.orangeHours * 60) return 'orange';
    return 'blue';
  },

  label(q, now = new Date()) {
    const lv = this.level(q, now);
    const t = this.visitTime(q);
    if (!t || !lv || lv === 'done' || lv === 'past') return lv === 'past' ? '시간 지남' : '';
    const min = Math.round((t - now) / 60000);
    if (min <= 0) return '지금 방문';
    if (min < 60) return `${min}분 전`;
    if (min < 24 * 60) return `${Math.floor(min / 60)}시간 ${min % 60 ? (min % 60) + '분 ' : ''}전`;
    return `${Math.floor(min / 1440)}일 전`;
  },

  alarmed() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch { return {}; } },
  markAlarmed(key) {
    const a = this.alarmed();
    a[key] = Date.now();
    // 오래된 기록 정리
    Object.keys(a).forEach(k => { if (Date.now() - a[k] > 3 * 864e5) delete a[k]; });
    localStorage.setItem(this.KEY, JSON.stringify(a));
  },

  start() {
    // 모바일은 화면을 한 번 터치해야 소리를 낼 수 있어서 첫 터치 때 소리 준비
    const unlock = () => {
      try {
        if (!this.audio) this.audio = new (window.AudioContext || window.webkitAudioContext)();
        if (this.audio.state === 'suspended') this.audio.resume();
      } catch { /* 무시 */ }
    };
    document.addEventListener('pointerdown', unlock, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.tick(); });
    this.tick();
    this.timer = setInterval(() => this.tick(), 30000);
  },

  tick() {
    if (typeof Store === 'undefined' || !Store.data) return;
    const now = new Date();
    if (this.cfg().on) {
      const done = this.alarmed();
      Store.list('quotes').forEach(q => {
        if (this.level(q, now) !== 'red') return;
        const t = this.visitTime(q);
        if ((t - now) / 60000 < -10) return; // 방문 시간 10분 지나면 울리지 않음
        const key = `${q.id}|${q.visitDate}|${q.visitTime || ''}`;
        if (done[key]) return;
        this.markAlarmed(key);
        this.fire(q);
      });
    }
    // 색상 갱신 (일정·홈 화면을 보고 있을 때)
    if (!$('#modal').innerHTML) {
      if (location.hash.startsWith('#schedule') && $('#cal')) ScheduleView.draw();
    }
  },

  beep() {
    try {
      if (!this.audio) this.audio = new (window.AudioContext || window.webkitAudioContext)();
      const ctx = this.audio;
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime + 0.05;
      for (let i = 0; i < 6; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = i % 2 ? 880 : 1175;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.45);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.45 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.45 + 0.35);
        o.connect(g).connect(ctx.destination);
        o.start(t0 + i * 0.45);
        o.stop(t0 + i * 0.45 + 0.4);
      }
    } catch { /* 소리 불가 기기 */ }
  },

  async notify(title, body, tag) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      const opts = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/favicon.png', vibrate: [400, 200, 400, 200, 400], requireInteraction: true, renotify: true };
      if (reg) await reg.showNotification(title, opts);
      else new Notification(title, opts);
    } catch { /* 무시 */ }
  },

  fire(q) {
    const t = this.visitTime(q);
    const min = Math.max(0, Math.round((t - new Date()) / 60000));
    const title = `🔴 ${min ? min + '분 뒤' : '지금'} 방문: ${q.customer.name || '고객'} 님`;
    const body = `${q.visitTime || ''} · ${q.customer.address || '주소 미입력'}${q.customer.phone ? '\n📞 ' + fmtPhone(q.customer.phone) : ''}`;
    this.beep();
    try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch { /* 무시 */ }
    this.notify(title, body, 'visit-' + q.id);
    const tel = phoneKey(q.customer.phone);
    openModal(`
      <div style="text-align:center">
        <div class="alarm-dot"></div>
        <h2 style="color:var(--red)">${esc(title)}</h2>
        <p style="white-space:pre-wrap">${esc(body)}</p>
      </div>
      <div class="btn-col">
        ${tel ? `<a class="btn primary" href="tel:${tel}">📞 고객에게 전화</a>` : ''}
        <a class="btn" href="#doc/${q.id}" data-close>견적서 보기</a>
        <button class="btn" data-close>확인</button>
      </div>`, sheet => {
      sheet.onclick = e => { if (e.target.closest('[data-close]')) closeModal(); };
    });
  },

  async requestPermission() {
    if (!('Notification' in window)) { toast('이 브라우저는 알림을 지원하지 않습니다. 앱을 홈 화면에 설치해 주세요'); return false; }
    const p = await Notification.requestPermission();
    toast(p === 'granted' ? '알림이 허용되었습니다' : '알림이 차단되어 있습니다. 휴대폰 설정에서 허용해 주세요');
    return p === 'granted';
  },

  test() {
    this.fire({ id: 'test', customer: { name: '테스트', phone: '', address: '알람 테스트입니다' }, visitDate: ymd(), visitTime: '' });
  }
};
