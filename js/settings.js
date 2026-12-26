/* 관리자 설정 */
const SettingsView = {
  render(el) {
    const s = Store.settings, c = s.company;
    el.innerHTML = `
      <section class="card">
        <h2>업체 정보</h2>
        <div class="row" style="margin-bottom:10px">
          <div id="logoPrev" style="width:72px;height:72px;border:1px dashed var(--line);border-radius:12px;display:flex;align-items:center;justify-content:center;overflow:hidden">
            ${c.logo ? `<img src="${c.logo}" style="max-width:100%;max-height:100%">` : '<span class="small muted">로고</span>'}</div>
          <div class="btn-col" style="flex:1">
            <label class="btn sm">로고 이미지 선택<input type="file" accept="image/*" id="logoFile" hidden></label>
            ${c.logo ? '<button class="btn sm ghost" id="logoDel">로고 삭제</button>' : ''}
          </div>
        </div>
        <label class="field"><span>업체명</span><input class="input" data-co="name" value="${esc(c.name)}"></label>
        <label class="field"><span>연락처</span><input class="input" data-co="phone" type="tel" value="${esc(c.phone)}"></label>
        <label class="field"><span>주소 (선택)</span><input class="input" data-co="address" value="${esc(c.address)}"></label>
        <label class="field"><span>사업자등록번호 (선택)</span><input class="input" data-co="bizNo" value="${esc(c.bizNo)}"></label>
      </section>

      <section class="card">
        <h2>TV 크기별 기본 설치 단가</h2>
        ${s.sizes.map((z, i) => `
          <div class="money-row"><input class="input" data-size-label="${i}" value="${esc(z.label)}" style="flex:1">
            ${z.price == null ? '<span class="muted small" style="max-width:170px;flex:0 0 120px;text-align:right">직접 입력</span>' : `<input class="input money" data-size-price="${i}" value="${moneyVal(z.price)}">`}</div>`).join('')}
      </section>

      <section class="card">
        <h2>벽체 · 공법 단가</h2>
        ${s.walls.map((w, i) => `<div class="money-row"><span>${esc(w.name)}</span><input class="input money" data-wall-price="${i}" value="${moneyVal(w.price)}" placeholder="0 (기본 포함)"></div>`).join('')}
        <div class="money-row"><span>무타공 설치비 시작 가격<br><small class="muted">기본 설치비 대신 적용</small></span><input class="input money" id="noDrill" value="${moneyVal(s.noDrillPrice)}"></div>
      </section>

      <section class="card">
        <h2>커튼 · 기타 벽걸이 단가</h2>
        <div class="money-row"><span>TV 없이 갈 때 기본 금액<br><small class="muted">1개 포함, 한 번만 적용</small></span><input class="input money" id="curtainVisit" value="${moneyVal(s.curtainVisitPrice)}"></div>
        <div class="money-row"><span>커튼 창문 1개당<br><small class="muted">TV와 함께할 때 · 추가할 때</small></span><input class="input money" id="curtainUnit" value="${moneyVal(s.curtainPrice)}"></div>
        <div class="money-row"><span>기타 벽걸이 1개당<br><small class="muted">선반·거울·액자·시계 등</small></span><input class="input money" id="hangUnit" value="${moneyVal(s.hangPrice)}"></div>
      </section>

      <section class="card">
        <h2>시공자 (본인 · 직원 · 하청 업체)</h2>
        <div id="wkList"></div>
        <button class="btn sm" id="addWk">+ 시공자 추가</button>
      </section>

      <section class="card">
        <h2>🤝 소개업체 전용 예약 링크</h2>
        <p class="small muted">이삿짐센터 등 소개업체마다 전용 링크를 만들어 주면, 그 링크로 문의한 고객이 자동으로 업체 소개 고객으로 기록되고 소개비 정산까지 관리됩니다.</p>
        <a class="btn block" href="#partners">소개업체 관리 (${Partners.list().length}곳)</a>
      </section>

      <section class="card">
        <h2>문의 경로</h2>
        <div id="srcList"></div>
        <button class="btn sm" id="addSrc">+ 경로 추가</button>
      </section>

      <section class="card">
        <h2>추가 시공 항목</h2>
        <div id="extraList"></div>
        <button class="btn sm" id="addExtra">+ 새 시공 항목</button>
      </section>

      <section class="card">
        <h2>일정 알림 · 색상</h2>
        <p class="small muted">달력 색상: 파랑(예정) → 주황 → 빨강. 빨강이 되는 순간 소리·진동·알림이 울립니다.</p>
        <div class="grid2">
          <label class="field"><span>주황색 시작 (방문 몇 시간 전)</span><input class="input" type="number" inputmode="numeric" min="1" id="orangeHours" value="${Alarm.cfg().orangeHours}"></label>
          <label class="field"><span>빨간색·알람 (방문 몇 분 전)</span><input class="input" type="number" inputmode="numeric" min="5" id="redMinutes" value="${Alarm.cfg().redMinutes}"></label>
        </div>
        <label class="check"><input type="checkbox" id="alarmOn" ${Alarm.cfg().on ? 'checked' : ''}> 알람 켜기</label>
        <div class="grid2 mt">
          <button class="btn" id="notifyPerm">🔔 휴대폰 알림 허용</button>
          <button class="btn" id="alarmTest">▶ 알람 테스트</button>
        </div>
        <p class="small muted">※ 웹앱 특성상 <b>앱이 열려 있을 때</b>(화면에 띄워 두거나 최근 앱에 남아 있을 때) 알람이 울립니다. 앱을 완전히 종료하면 울리지 않으니, 시공 날에는 앱을 켜 두세요.</p>
      </section>

      <section class="card">
        <h2>부가세</h2>
        <div class="btn-col" id="vatSeg">
          ${[['none', '부가세 없음 (간이·면세)'], ['included', '금액에 부가세 포함'], ['add', '부가세 10% 별도 추가']].map(([k, l]) =>
            `<label class="check"><input type="radio" name="vat" value="${k}" ${s.vatMode === k ? 'checked' : ''}> ${l}</label>`).join('')}
        </div>
      </section>

      <section class="card">
        <h2>견적서 문구</h2>
        <label class="field"><span>견적 유효기간 (일)</span><input class="input" type="number" inputmode="numeric" id="validDays" value="${num(s.validDays) || 14}"></label>
        <label class="field"><span>견적서 하단 안내 문구</span><textarea class="input" id="footerNote" rows="5">${esc(s.footerNote)}</textarea></label>
        <label class="field"><span>새 견적의 기본 시공 조건 (선택)</span><textarea class="input" id="defaultConditions">${esc(s.defaultConditions)}</textarea></label>
        <h3>당근 빠른 답장 문구</h3>
        <label class="field"><span>짧은 답장 – 가격 뒤에 붙는 말</span><input class="input" id="qrPriceNote" value="${esc(s.qrPriceNote)}"></label>
        <label class="field"><span>짧은 답장 – 마무리 (크기·벽을 다 알 때)</span><input class="input" id="qrClosing" value="${esc(s.qrClosing)}"></label>
        <label class="field"><span>견적 내역 – 하단 안내</span><textarea class="input" id="qrDetailNote">${esc(s.qrDetailNote)}</textarea></label>
      </section>

      <section class="card">
        <h2>구글 시트 연결</h2>
        <p class="small muted">안내서의 순서대로 만든 Apps Script 웹앱 주소와 비밀 키를 입력하세요. 이 값은 이 기기에만 저장되며 GitHub에 올라가지 않습니다.</p>
        <label class="field"><span>웹앱 주소 (https://script.google.com/macros/s/…/exec)</span><input class="input" id="sheetUrl" value="${esc(s.sheet.url)}" autocomplete="off"></label>
        <label class="field"><span>비밀 키</span><input class="input" id="sheetToken" value="${esc(s.sheet.token)}" autocomplete="off"></label>
        <label class="check"><input type="checkbox" id="sheetAuto" ${s.sheet.auto ? 'checked' : ''}> 저장할 때마다 자동 동기화</label>
        <div class="grid2 mt">
          <button class="btn" id="sheetTest">연결 테스트</button>
          <button class="btn primary" id="sheetSync">지금 동기화</button>
        </div>
        <button class="btn block mt" id="sheetLink">📲 휴대폰·다른 기기 연결 링크 보내기</button>
        <p class="small muted">연결 정보는 기기마다 따로 저장됩니다. 이 버튼으로 링크를 카톡 "나와의 채팅"에 보내고, 휴대폰에서 그 링크를 누르면 자동으로 연결됩니다. (링크에 비밀 키가 들어 있으니 다른 사람에게는 보내지 마세요)</p>
        <p class="small muted" id="sheetInfo">${Store.data.meta.lastSync ? '마지막 동기화: ' + new Date(Store.data.meta.lastSync).toLocaleString('ko-KR') : '아직 동기화하지 않았습니다.'}</p>
      </section>

      <section class="card">
        <h2>데이터 백업 · 복원</h2>
        <p class="small muted">백업 파일에는 고객 개인정보가 들어 있습니다. GitHub 저장소에 올리지 마세요. 시공 사진은 이 기기에만 저장되며 백업 파일에 들어가지 않으니, 견적서 화면의 "사진 한꺼번에 저장"으로 따로 보관하세요.</p>
        <div class="btn-col">
          <button class="btn" id="backupBtn">⬇️ JSON 백업 파일 저장</button>
          <label class="btn">⬆️ 백업 파일로 복원<input type="file" accept="application/json,.json" id="restoreFile" hidden></label>
          <button class="btn danger" id="resetPrices">단가를 처음 값으로 되돌리기</button>
        </div>
      </section>
      <p class="small muted" style="text-align:center">TV 브라켓 견적·고객관리 v${APP_VERSION}</p>`;
    bindMoneyInputs(el);
    this.renderExtras();
    this.renderSources();
    this.renderWorkers();
    this.bind(el);
  },

  /* 설정 변경 시각을 기록해 다른 기기와 동기화할 때 최신 설정이 이기도록 */
  touch() {
    Store.data.meta.settingsAt = new Date().toISOString();
    Store.save();
  },

  renderWorkers() {
    const s = Store.settings, box = $('#wkList');
    box.innerHTML = s.workers.map((x, i) => `
      <div class="row" style="margin-bottom:8px">
        <input class="input" data-wk-name="${i}" value="${esc(x)}" style="flex:1">
        <button class="btn sm ghost" data-wk-del="${i}" aria-label="삭제">✕</button>
      </div>`).join('');
  },

  renderSources() {
    const s = Store.settings, box = $('#srcList');
    box.innerHTML = s.sources.map((x, i) => `
      <div class="row" style="margin-bottom:8px">
        <input class="input" data-src-name="${i}" value="${esc(x)}" style="flex:1">
        <button class="btn sm ghost" data-src-del="${i}" aria-label="삭제">✕</button>
      </div>`).join('');
  },

  renderExtras() {
    const s = Store.settings, box = $('#extraList');
    box.innerHTML = s.extras.map((x, i) => `
      <div class="row" style="margin-bottom:8px">
        <input class="input" data-extra-name="${i}" value="${esc(x.name)}" style="flex:1.4">
        <input class="input money" data-extra-price="${i}" value="${moneyVal(x.price)}" style="flex:1">
        <button class="btn sm ghost" data-extra-del="${i}" aria-label="삭제">✕</button>
      </div>`).join('') || '<p class="muted small">등록된 항목이 없습니다.</p>';
    bindMoneyInputs(box);
  },

  bind(el) {
    const s = Store.settings;
    let t;
    const saveSoon = () => { clearTimeout(t); t = setTimeout(() => { this.touch(); toast('설정을 저장했습니다'); }, 500); };
    el.addEventListener('input', e => {
      const x = e.target, d = x.dataset;
      if (d.co) s.company[d.co] = x.value;
      else if (d.sizeLabel != null) s.sizes[d.sizeLabel].label = x.value;
      else if (d.sizePrice != null) s.sizes[d.sizePrice].price = num(x.value);
      else if (d.wallPrice != null) s.walls[d.wallPrice].price = num(x.value);
      else if (d.extraName != null) s.extras[d.extraName].name = x.value;
      else if (d.srcName != null) s.sources[d.srcName] = x.value.trim();
      else if (d.wkName != null) s.workers[d.wkName] = x.value.trim();
      else if (d.extraPrice != null) s.extras[d.extraPrice].price = num(x.value);
      else if (x.id === 'noDrill') s.noDrillPrice = num(x.value);
      else if (x.id === 'curtainVisit') s.curtainVisitPrice = num(x.value);
      else if (x.id === 'curtainUnit') s.curtainPrice = num(x.value);
      else if (x.id === 'hangUnit') s.hangPrice = num(x.value);
      else if (x.name === 'vat') s.vatMode = x.value;
      else if (x.id === 'validDays') s.validDays = num(x.value) || 14;
      else if (x.id === 'orangeHours') s.alarm.orangeHours = Math.max(1, num(x.value) || 3);
      else if (x.id === 'redMinutes') s.alarm.redMinutes = Math.max(5, num(x.value) || 60);
      else if (x.id === 'alarmOn') s.alarm.on = x.checked;
      else if (['footerNote', 'defaultConditions', 'qrPriceNote', 'qrClosing', 'qrDetailNote'].includes(x.id)) s[x.id] = x.value;
      else if (x.id === 'sheetUrl') s.sheet.url = x.value.trim();
      else if (x.id === 'sheetToken') s.sheet.token = x.value.trim();
      else if (x.id === 'sheetAuto') s.sheet.auto = x.checked;
      else return;
      saveSoon();
      if (x.id === 'sheetUrl' || x.id === 'sheetToken') Sync.updatePill();
    });

    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'addWk') {
        s.workers.push('직원'); this.touch(); this.renderWorkers();
        $(`[data-wk-name="${s.workers.length - 1}"]`).select();
      } else if (b.dataset.wkDel != null) {
        if (await confirmBox(`"${s.workers[b.dataset.wkDel]}"을(를) 시공자 목록에서 뺄까요? (지난 기록은 그대로 남습니다)`)) {
          s.workers.splice(b.dataset.wkDel, 1); this.touch(); this.renderWorkers();
        }
      } else if (b.id === 'addSrc') {
        s.sources.push('새 경로'); this.touch(); this.renderSources();
        $(`[data-src-name="${s.sources.length - 1}"]`).select();
      } else if (b.dataset.srcDel != null) {
        if (await confirmBox(`"${s.sources[b.dataset.srcDel]}" 경로를 목록에서 뺄까요? (이미 저장된 견적의 경로는 그대로 남습니다)`)) {
          s.sources.splice(b.dataset.srcDel, 1); this.touch(); this.renderSources();
        }
      } else if (b.id === 'addExtra') {
        s.extras.push({ id: 'x' + uid(), name: '새 항목', price: 10000 });
        this.touch(); this.renderExtras();
        $(`[data-extra-name="${s.extras.length - 1}"]`).select();
      } else if (b.dataset.extraDel != null) {
        const x = s.extras[b.dataset.extraDel];
        if (await confirmBox(`"${x.name}" 항목을 삭제할까요? (저장된 견적은 그대로 유지됩니다)`)) {
          s.extras.splice(b.dataset.extraDel, 1); this.touch(); this.renderExtras();
        }
      } else if (b.id === 'logoDel') {
        s.company.logo = ''; this.touch(); this.render(el);
      } else if (b.id === 'sheetLink') {
        if (!Sync.configured()) { toast('웹앱 주소와 비밀 키를 먼저 입력하세요'); return; }
        const code = btoa(unescape(encodeURIComponent(JSON.stringify({ u: s.sheet.url, t: s.sheet.token }))));
        const link = location.origin + location.pathname + '#connect/' + code;
        await copyText(link);
        if (navigator.share) { try { await navigator.share({ text: 'TV견적 앱 구글시트 연결 링크 (휴대폰에서 누르세요)\n' + link }); } catch { /* 취소 */ } }
        toast('연결 링크를 복사했습니다. 나와의 채팅에 붙여넣어 휴대폰에서 누르세요');
      } else if (b.id === 'notifyPerm') {
        Alarm.requestPermission();
      } else if (b.id === 'alarmTest') {
        Alarm.test();
      } else if (b.id === 'backupBtn') {
        this.backup();
      } else if (b.id === 'resetPrices') {
        if (await confirmBox('TV 크기·벽체·무타공·추가 시공·커튼·기타 벽걸이 단가를 처음 값으로 되돌릴까요?')) {
          const d = defaultSettings();
          Object.assign(s, { sizes: d.sizes, walls: d.walls, noDrillPrice: d.noDrillPrice, extras: d.extras, curtainPrice: d.curtainPrice, hangPrice: d.hangPrice, curtainVisitPrice: d.curtainVisitPrice });
          this.touch(); this.render(el); toast('단가를 초기화했습니다');
        }
      } else if (b.id === 'sheetTest') {
        Store.save(false);
        const r = await Sync.test();
        toast(r.ok ? '연결 성공! 시트: ' + (r.name || '') : '연결 실패: ' + r.error);
      } else if (b.id === 'sheetSync') {
        Store.save(false);
        await Sync.run(true);
        $('#sheetInfo').textContent = Store.data.meta.lastSync ? '마지막 동기화: ' + new Date(Store.data.meta.lastSync).toLocaleString('ko-KR') : '';
      }
    });

    $('#logoFile').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      this.resizeImage(f, 256).then(url => { s.company.logo = url; this.touch(); this.render(el); toast('로고를 변경했습니다'); });
    };
    $('#restoreFile').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      this.restore(f).finally(() => { e.target.value = ''; });
    };
  },

  /* 로고는 작게 줄여서 저장 (저장 공간 절약) */
  resizeImage(file, max) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(img.src);
        res(cv.toDataURL('image/png'));
      };
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  },

  backup() {
    const d = JSON.parse(JSON.stringify(Store.data));
    const payload = { app: 'tv-bracket-app', version: APP_VERSION, exportedAt: new Date().toISOString(), data: d };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `tv-bracket-backup_${ymd()}.json`);
    toast('백업 파일을 저장했습니다');
  },

  async restore(file) {
    try {
      const j = JSON.parse(await file.text());
      const d = j.data || j;
      if (!d || !Array.isArray(d.quotes) || !d.settings) throw new Error('올바른 백업 파일이 아닙니다');
      const n = d.quotes.filter(q => !q.deleted).length;
      if (!(await confirmBox(`백업 파일(견적 ${n}건)로 복원할까요? 지금 기기의 데이터는 백업 내용으로 바뀝니다.`))) return;
      Store.data = Store.normalize(d);
      Store.data.meta.dirty = true;
      this.touch();
      toast('복원했습니다');
      App.render();
    } catch (e) {
      toast('복원 실패: ' + e.message);
    }
  }
};
