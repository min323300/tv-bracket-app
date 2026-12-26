/* 견적서 발행 화면: 견적서 보기, 이미지 저장, 인쇄/PDF, 당근 문구 복사, 공유 */
const DocView = {
  mode: localStorage.getItem('tvb.docMode') || 'card', // card: 휴대폰 전송용 카드 / doc: A4 문서

  render(el, id) {
    const q = Store.get('quotes', id);
    if (!q) { el.innerHTML = '<div class="empty">견적을 찾을 수 없습니다.<br><a href="#customers">고객 목록으로</a></div>'; return; }
    if (q.unread) { NewInq.seen(q.id); NewInq.badge(); } // 열어 보면 확인한 것으로
    el.innerHTML = `
      <div class="card no-print">
        <div class="row wrap">
          <span class="badge s-${q.status}">${q.status}</span>
          <b>${esc(q.no)}</b>
          ${Partners.tag(q)}
          <span class="spacer"></span>
          <select class="input" id="docStatus" style="max-width:150px;min-height:40px">
            ${STATUSES.map(s => `<option ${q.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="seg no-print" id="docMode">
        <button data-m="card" class="${this.mode === 'card' ? 'on' : ''}">📱 카드형 (휴대폰 전송용)</button>
        <button data-m="doc" class="${this.mode === 'doc' ? 'on' : ''}">📄 문서형 (A4 인쇄용)</button>
      </div>
      <div class="doc-wrap ${this.mode === 'card' ? 'hidden' : ''}" id="docWrap"><div class="doc" id="docSheet">${this.html(q)}</div></div>
      <div class="qcard-wrap no-print ${this.mode === 'card' ? '' : 'hidden'}" id="cardWrap"><div class="qcard" id="docCard">${this.cardHtml(q)}</div></div>
      <div class="card no-print">
        <div class="grid2">
          <button class="btn primary" data-act="copy">💬 당근 문구 복사</button>
          <button class="btn primary" data-act="share">📤 공유하기</button>
          <button class="btn" data-act="image">📸 견적서 캡처</button>
          <button class="btn" data-act="print">🖨️ PDF · 인쇄</button>
          ${q.booking ? '<button class="btn" data-act="bedit">✏️ 예약 수정</button>' : `<a class="btn" href="#quote/${q.id}">✏️ 수정</a>`}
          ${q.booking ? `<a class="btn primary" href="#quote/${q.id}" style="grid-column:1/-1">🧮 항목별 견적서로 작성 (TV 크기·벽체·추가 시공)</a>` : ''}
          <button class="btn" data-act="dup">📄 복제</button>
          <a class="btn" href="#customer/${encodeURIComponent(custKey(q))}">👤 고객 이력</a>
          <button class="btn danger" data-act="del">🗑️ 삭제</button>
        </div>
        <p class="small muted">PDF 저장: 인쇄 화면에서 프린터를 "PDF로 저장"으로 선택하세요.</p>
      </div>
      <section class="card no-print" id="workBox"></section>
      <section class="card no-print" id="photoBox"></section>`;
    WorkLog.renderSection($('#workBox'), q, () => {
      this.render(el, id);
      Photos.count(q.id).then(c => { if (c < PHOTO_MIN) { toast(`시공 사진을 ${PHOTO_MIN}장 이상 찍어 주세요 (현재 ${c}장)`); $('#photoBox')?.scrollIntoView({ behavior: 'smooth' }); } }).catch(() => {});
    });
    Photos.renderSection($('#photoBox'), q);

    $('#docStatus').onchange = e => {
      setStatus(q, e.target.value);
      toast(`상태: ${q.status}`);
      this.render(el, id);
      if (q.status === '시공완료') {
        Photos.count(q.id).then(c => {
          if (c < PHOTO_MIN) {
            toast(`시공 사진을 ${PHOTO_MIN}장 이상 찍어 주세요 (현재 ${c}장)`);
            $('#photoBox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }).catch(() => {});
      }
    };
    $('#docMode').onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      this.mode = b.dataset.m;
      localStorage.setItem('tvb.docMode', this.mode);
      $$('#docMode button').forEach(x => x.classList.toggle('on', x === b));
      $('#docWrap').classList.toggle('hidden', this.mode === 'card');
      $('#cardWrap').classList.toggle('hidden', this.mode !== 'card');
    };
    el.onclick = async e => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'copy') { await copyText(this.text(q)); toast('견적 문구를 복사했습니다. 당근 채팅에 붙여넣기 하세요'); this.markSent(q); }
      if (act === 'share') this.share(q);
      if (act === 'image') this.capture(q);
      if (act === 'print') window.print();
      if (act === 'dup') QuoteView.duplicate(q.id);
      if (act === 'bedit') Booking.open('', q.id, saved => { if (saved) this.render(el, id); else location.hash = '#schedule'; });
      if (act === 'del') {
        if (await confirmBox(`견적 ${q.no} (${q.customer.name || '고객명 없음'})을 삭제할까요?`)) {
          Store.remove('quotes', q.id);
          Photos.removeAll(q.id).catch(() => {});
          toast('삭제했습니다');
          location.hash = '#customers';
        }
      }
    };
  },

  /* 상담중 견적을 보내면 자동으로 '견적발송'으로 */
  markSent(q) {
    if (q.status === '상담중') { q.status = '견적발송'; Store.upsert('quotes', q); const sel = $('#docStatus'); if (sel) sel.value = '견적발송'; }
  },

  jobTitle(q) { return isNoTv(q) ? noTvName(q) + ' 설치' : 'TV 설치'; },

  /* 휴대폰 전송·캡처용 한 장짜리 세로 카드 */
  cardHtml(q) {
    const s = Store.settings, c = s.company, k = q.calc || calcQuote(q);
    const lines = q.lines || calcQuote(q).lines;
    const vatMode = k.vatMode || s.vatMode;
    const valid = parseYmd(q.date); valid.setDate(valid.getDate() + num(s.validDays || 14));
    return `
      <div class="qc-head">
        ${c.logo ? `<img src="${c.logo}" alt="">` : `<div class="qc-logo">${isNoTv(q) ? (num(q.windows) ? '🪟' : '🖼️') : '📺'}</div>`}
        <div><b>${esc(c.name)}</b><span>${esc(c.phone)}</span></div>
      </div>
      <div class="qc-body">
        <div class="qc-title">${this.jobTitle(q)} 견적서</div>
        <div class="qc-no">No. ${esc(q.no)} · ${fmtDate(q.date)}</div>
        <div class="qc-cust">
          <div><span>고객</span><b>${esc(q.customer.name) || '-'} 님</b></div>
          ${isNoTv(q) ? `<div><span>시공</span><b>${noTvCount(q)}</b></div>` : `<div><span>TV</span><b>${esc(k.sizeLabel || '')}${q.tvModel ? '<br><small>' + esc(q.tvModel) + '</small>' : ''}</b></div>
          <div><span>시공</span><b>${q.method === 'nodrill' ? '무타공' : esc(k.wallName || '') + ' 타공'}</b></div>`}
          ${q.visitDate ? `<div><span>방문</span><b>${fmtDate(q.visitDate)} ${esc(visitLabel(q))}</b></div>` : ''}
          ${q.customer.address ? `<div class="full"><span>주소</span><b>${esc(q.customer.address)}</b></div>` : ''}
        </div>
        <div class="qc-lines">
          ${lines.map(l => `<div><span>${esc(l.name)}${l.qty > 1 ? ` ×${l.qty}` : ''}</span><b>${won(l.amount)}</b></div>`).join('')}
          ${k.discount ? `<div class="disc"><span>할인</span><b>-${won(k.discount)}</b></div>` : ''}
          ${vatMode === 'add' ? `<div class="sub"><span>부가세 (10%)</span><b>${won(k.vat)}</b></div>` : ''}
        </div>
        <div class="qc-total"><span>총 견적 금액${vatMode !== 'none' ? ' (VAT 포함)' : ''}</span><b>${won(k.total)}</b></div>
        ${q.conditions ? `<div class="qc-note"><b>특이사항</b>${esc(q.conditions)}</div>` : ''}
        ${s.footerNote ? `<div class="qc-foot">${esc(s.footerNote)}</div>` : ''}
        <div class="qc-valid">유효기간 ${fmtDate(ymd(valid))}까지 · 문의 ${esc(c.phone)}</div>
      </div>`;
  },

  html(q) {
    const s = Store.settings, c = s.company, k = q.calc || calcQuote(q);
    const lines = q.lines || calcQuote(q).lines;
    const vatMode = k.vatMode || s.vatMode;
    const valid = parseYmd(q.date); valid.setDate(valid.getDate() + num(s.validDays || 14));
    return `
      <div class="head">
        ${c.logo ? `<img src="${c.logo}" alt="로고">` : ''}
        <div class="co"><b>${esc(c.name)}</b>
          <span>${esc(c.phone)}${c.address ? ' · ' + esc(c.address) : ''}${c.bizNo ? '<br>사업자등록번호 ' + esc(c.bizNo) : ''}</span></div>
      </div>
      <div class="title">견 적 서</div>
      <table class="info">
        <tr><th>견적번호</th><td>${esc(q.no)}</td></tr>
        <tr><th>작성일</th><td>${fmtDate(q.date)} <span style="color:#777">(유효기간 ${fmtDate(ymd(valid))})</span></td></tr>
        <tr><th>고객명</th><td>${esc(q.customer.name) || '-'} 님</td></tr>
        <tr><th>연락처</th><td>${esc(fmtPhone(q.customer.phone)) || '-'}</td></tr>
        <tr><th>설치 주소</th><td>${esc(q.customer.address) || '-'}</td></tr>
        ${isNoTv(q) ? `<tr><th>시공</th><td>${this.jobTitle(q)} / ${noTvCount(q)}</td></tr>` : `<tr><th>TV</th><td>${esc(k.sizeLabel || '')}${q.tvModel ? ' / ' + esc(q.tvModel) : ''}</td></tr>
        <tr><th>벽체·공법</th><td>${esc(k.wallName || '')} / ${q.method === 'nodrill' ? '무타공' : '타공'}</td></tr>`}
        ${q.visitDate ? `<tr><th>방문 예정</th><td>${fmtDate(q.visitDate)} ${esc(visitLabel(q))}</td></tr>` : ''}
      </table>
      <table class="items">
        <thead><tr><th>항목</th><th style="text-align:center">수량</th><th>금액</th></tr></thead>
        <tbody>
          ${lines.map(l => `<tr><td>${esc(l.name)}${l.qty > 1 ? `<br><small style="color:#777">${won(l.unit)} × ${l.qty}</small>` : ''}</td><td class="q">${l.qty}</td><td>${won(l.amount)}</td></tr>`).join('')}
          ${k.discount ? `<tr class="disc"><td>할인</td><td class="q"></td><td>-${won(k.discount)}</td></tr>` : ''}
        </tbody>
      </table>
      <div class="sum">
        ${vatMode === 'add' ? `<div><span>공급가액</span><span>${won(k.net)}</span></div><div><span>부가세 (10%)</span><span>${won(k.vat)}</span></div>` : ''}
        ${vatMode === 'included' ? `<div><span>공급가액</span><span>${won(k.supply)}</span></div><div><span>부가세</span><span>${won(k.vat)}</span></div>` : ''}
        <div class="grand"><span>총 견적 금액</span><span>${won(k.total)}</span></div>
        ${vatMode === 'none' ? '' : `<div style="justify-content:flex-end;color:#777;font-size:12px">부가세 포함</div>`}
      </div>
      ${q.conditions ? `<div class="notes"><b>시공 조건 · 특이사항</b>${esc(q.conditions)}</div>` : ''}
      ${s.footerNote ? `<div class="foot">${esc(s.footerNote)}</div>` : ''}`;
  },

  text(q) {
    const s = Store.settings, k = q.calc || calcQuote(q);
    const lines = q.lines || calcQuote(q).lines;
    const out = [];
    out.push(`[${s.company.name}] ${this.jobTitle(q)} 견적 안내`);
    out.push(`견적번호 ${q.no} (${fmtDate(q.date)})`);
    out.push('');
    if (q.customer.name) out.push(`고객님: ${q.customer.name} 님`);
    if (isNoTv(q)) out.push(`시공: ${this.jobTitle(q)} / ${noTvCount(q)}`);
    else {
      out.push(`TV: ${k.sizeLabel || ''}${q.tvModel ? ' / ' + q.tvModel : ''}`);
      out.push(`벽체: ${k.wallName || ''} / ${q.method === 'nodrill' ? '무타공' : '타공'}`);
    }
    if (q.customer.address) out.push(`주소: ${q.customer.address}`);
    out.push('');
    out.push('■ 시공 내역');
    lines.forEach(l => out.push(`- ${l.name}${l.qty > 1 ? ` ×${l.qty}` : ''}: ${won(l.amount)}`));
    if (k.discount) out.push(`- 할인: -${won(k.discount)}`);
    if ((k.vatMode || s.vatMode) === 'add') out.push(`- 부가세(10%): ${won(k.vat)}`);
    out.push('');
    out.push(`▶ 총 견적 금액: ${won(k.total)}${(k.vatMode || s.vatMode) !== 'none' ? ' (부가세 포함)' : ''}`);
    if (q.visitDate) out.push(`▶ 방문 예정: ${fmtDate(q.visitDate)} ${visitLabel(q)}`.trim());
    if (q.conditions) { out.push(''); out.push('■ 특이사항'); out.push(q.conditions); }
    if (s.footerNote) { out.push(''); out.push(s.footerNote); }
    out.push('');
    out.push(`문의: ${s.company.phone}`);
    return out.join('\n');
  },

  /* 카카오톡·당근이 잘 받는 JPG(흰 배경)로 만듭니다 */
  async toBlob() {
    if (!window.html2canvas) throw new Error('이미지 모듈을 불러오지 못했습니다');
    const card = this.mode === 'card';
    const node = card ? $('#docCard') : $('#docSheet');
    const canvas = await html2canvas(node, { scale: card ? 3 : 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: card ? 420 : 680 });
    return new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.92));
  },

  imageFile(blob, q) {
    return new File([blob], `quote_${q.no}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  },

  /* 휴대폰인지 (PC의 윈도우 공유 창은 카톡으로 잘 안 넘어가고 멈추는 경우가 많음) */
  isMobile() {
    if (navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') return navigator.userAgentData.mobile;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  },

  /* PC: 이미지를 클립보드에 복사 → PC 카톡 채팅창에 Ctrl+V. 안 되면 파일 저장 */
  async pcCopyImage(q, blob) {
    try {
      const png = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => {
          const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
          cv.getContext('2d').drawImage(img, 0, 0); URL.revokeObjectURL(img.src);
          cv.toBlob(b => b ? res(b) : rej(new Error('png')), 'image/png');
        };
        img.onerror = rej; img.src = URL.createObjectURL(blob);
      });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      this.markSent(q);
      toast('견적서 이미지를 복사했습니다. PC 카톡 채팅창에서 Ctrl+V 하세요');
      return true;
    } catch {
      downloadBlob(blob, this.imageFile(blob, q).name);
      await copyText(this.text(q)).catch(() => {});
      toast('이미지를 저장하고 견적 문구를 복사했습니다');
      return true;
    }
  },

  /* 휴대폰: 이미지 파일만 공유 (문구를 같이 넣으면 카카오톡이 "지원하지 않는 파일 형식"으로 거부함)
     → 문구는 클립보드에 복사해 두어 채팅창에 붙여넣을 수 있게 함 */
  async shareImage(q, blob) {
    const file = this.imageFile(blob, q);
    if (!this.isMobile()) return this.pcCopyImage(q, blob);
    if (!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] }))) {
      downloadBlob(blob, file.name);
      await copyText(this.text(q)).catch(() => {});
      toast('공유가 안 되는 브라우저라 사진으로 저장하고 문구를 복사했습니다');
      return true;
    }
    try { await copyText(this.text(q)); } catch { /* 무시 */ }
    try {
      await navigator.share({ files: [file] });
      this.markSent(q);
      toast('견적 문구도 복사되어 있어요. 채팅창에 붙여넣기 하세요');
    } catch (err) {
      if (err.name !== 'AbortError') { downloadBlob(blob, file.name); toast('공유가 안 되어 사진으로 저장했습니다'); }
    }
    return true;
  },

  /* 견적서 캡처: 이미지로 만들어 미리보기 → 카톡/당근 전송 / 사진 저장 */
  async capture(q) {
    let blob;
    try {
      toast('견적서 캡처 중…');
      blob = await this.toBlob();
    } catch (e) { toast('캡처 실패: ' + e.message); return; }
    const file = this.imageFile(blob, q);
    const url = URL.createObjectURL(blob);
    const mobile = this.isMobile();
    openModal(`
      <h2>📸 견적서 캡처</h2>
      <div class="btn-col" style="margin-bottom:12px">
        <button class="btn primary" data-c="share">${mobile ? '📤 카톡 · 당근으로 보내기' : '📋 이미지 복사 (PC 카톡에 Ctrl+V)'}</button>
        <button class="btn" data-c="save">⬇️ ${mobile ? '사진으로 저장' : '이미지 파일로 저장'}</button>
      </div>
      <img src="${url}" alt="견적서 이미지" style="width:100%;border:1px solid var(--line);border-radius:12px">
      <p class="small muted">${mobile ? '이미지를 길게 눌러 "이미지 저장"을 해도 됩니다.' : 'PC에서는 이미지를 복사해 PC 카카오톡 채팅창에 붙여넣으세요.'}</p>
      <button class="btn block" data-c="close">닫기</button>`, sheet => {
      sheet.onclick = async e => {
        const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return;
        if (c === 'save') { downloadBlob(blob, file.name); toast('사진으로 저장했습니다'); }
        if (c === 'share') await this.shareImage(q, blob);
        if (c === 'close') { closeModal(); URL.revokeObjectURL(url); }
      };
    });
  },

  async share(q) {
    try {
      const blob = await this.toBlob();
      if (await this.shareImage(q, blob)) return;
    } catch { /* 이미지 없이 문구 공유 */ }
    const text = this.text(q);
    if (navigator.share) {
      try { await navigator.share({ text }); this.markSent(q); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    await copyText(text);
    toast('공유 기능이 없는 기기라 문구를 복사했습니다');
  }

};
