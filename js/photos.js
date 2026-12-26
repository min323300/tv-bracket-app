/* 시공 사진: 휴대폰(브라우저 IndexedDB)에 저장, 블로그용 공유·글 초안
   - 사진은 용량이 커서 구글 시트로 동기화하지 않고 이 기기에만 저장합니다.
   - 저장할 때 1600px로 줄이고 다시 저장하므로 위치정보(GPS) 등 사진 정보가 지워집니다. */
const PHOTO_MIN = 5;
const PHOTO_TAGS = ['시공 전', '시공 중', '시공 후'];

const Photos = {
  db: null,

  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('tvb-photos', 1);
      r.onupgradeneeded = () => {
        const s = r.result.createObjectStore('photos', { keyPath: 'id' });
        s.createIndex('quoteId', 'quoteId');
      };
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },

  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('photos', mode);
      const out = fn(t.objectStore('photos'));
      t.oncomplete = () => res(out && 'result' in out ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  },

  async list(quoteId) {
    const rows = await this.tx('readonly', s => s.index('quoteId').getAll(quoteId));
    return (rows || []).sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
  },

  async count(quoteId) {
    return this.tx('readonly', s => s.index('quoteId').count(quoteId));
  },

  async put(rec) { return this.tx('readwrite', s => s.put(rec)); },
  async del(id) { return this.tx('readwrite', s => s.delete(id)); },
  async removeAll(quoteId) {
    const list = await this.list(quoteId);
    for (const p of list) await this.del(p.id);
  },

  /* 사진 줄이기 + 사진 정보(GPS 등) 제거 */
  shrink(file, max = 1600) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * k);
        cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(img.src);
        cv.toBlob(b => b ? res(b) : rej(new Error('변환 실패')), 'image/jpeg', 0.85);
      };
      img.onerror = () => rej(new Error('이미지를 읽을 수 없습니다'));
      img.src = URL.createObjectURL(file);
    });
  },

  async add(quoteId, files) {
    const existing = await this.list(quoteId);
    let order = existing.length;
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      const blob = await this.shrink(f);
      const tag = order === 0 ? '시공 전' : '시공 후';
      await this.put({ id: uid(), quoteId, blob, tag, order: order++, createdAt: Date.now() });
    }
  },

  /* ----- 견적서 화면 안의 사진 영역 ----- */
  urls: [],

  async renderSection(box, q) {
    this.urls.forEach(u => URL.revokeObjectURL(u));
    this.urls = [];
    let list = [];
    try { list = await this.list(q.id); } catch { box.innerHTML = '<p class="muted small">이 브라우저에서는 사진 저장을 사용할 수 없습니다.</p>'; return; }
    const n = list.length, ok = n >= PHOTO_MIN;
    box.innerHTML = `
      <div class="row"><h2 style="margin:0">📷 시공 사진</h2><span class="spacer"></span>
        <span class="badge ${ok ? 's-시공완료' : 's-견적발송'}">${n}장${ok ? ' ✓' : ` / ${PHOTO_MIN}장 이상 필요`}</span></div>
      <p class="small muted">블로그용으로 ${PHOTO_MIN}장 이상 찍어 주세요. 고객 얼굴, 동·호수, 택배 송장, 가족사진 등이 찍히지 않게 주의하세요.</p>
      <div class="grid2">
        <label class="btn primary">📷 촬영하기<input type="file" accept="image/*" capture="environment" id="phCam" hidden></label>
        <label class="btn">🖼️ 앨범에서 추가<input type="file" accept="image/*" multiple id="phPick" hidden></label>
      </div>
      <div class="ph-grid mt">${list.map((p, i) => {
        const u = URL.createObjectURL(p.blob); this.urls.push(u);
        return `<div class="ph" data-id="${p.id}">
          <img src="${u}" alt="시공 사진 ${i + 1}" loading="lazy">
          <span class="ph-n">${i + 1}</span>
          <button type="button" class="ph-tag" data-tag="${p.id}">${esc(p.tag || '시공 후')}</button>
          <button type="button" class="ph-del" data-del="${p.id}" aria-label="삭제">✕</button>
        </div>`;
      }).join('')}</div>
      ${n ? `<div class="btn-col mt">
        <button class="btn ${ok ? 'primary' : ''}" id="phBlog">📝 블로그 글 초안 복사</button>
        <button class="btn" id="phShare">📤 사진 ${n}장 한꺼번에 저장 · 보내기</button>
      </div>` : ''}`;

    const reload = () => this.renderSection(box, q);
    const addFiles = async files => {
      if (!files.length) return;
      toast('사진 저장 중…');
      try { await this.add(q.id, [...files]); } catch (e) { toast('사진 저장 실패: ' + e.message); }
      const c = await this.count(q.id);
      toast(c >= PHOTO_MIN ? `사진 ${c}장 저장됨 ✓` : `사진 ${c}장 저장됨 (블로그용 ${PHOTO_MIN - c}장 더 필요)`);
      reload();
    };
    $('#phCam', box).onchange = e => addFiles(e.target.files).finally(() => { e.target.value = ''; });
    $('#phPick', box).onchange = e => addFiles(e.target.files).finally(() => { e.target.value = ''; });
    box.onclick = async e => {
      const del = e.target.closest('[data-del]')?.dataset.del;
      if (del) { if (await confirmBox('이 사진을 삭제할까요?')) { await this.del(del); reload(); } return; }
      const tagId = e.target.closest('[data-tag]')?.dataset.tag;
      if (tagId) {
        const p = list.find(x => x.id === tagId);
        p.tag = PHOTO_TAGS[(PHOTO_TAGS.indexOf(p.tag) + 1) % PHOTO_TAGS.length];
        await this.put(p);
        e.target.textContent = p.tag;
        return;
      }
      if (e.target.closest('#phBlog')) {
        if (list.length < PHOTO_MIN && !(await confirmBox(`사진이 ${list.length}장입니다. 블로그에는 ${PHOTO_MIN}장 이상 필요해요. 그래도 글 초안을 만들까요?`))) return;
        await copyText(this.blogText(q, list));
        toast('블로그 글 초안을 복사했습니다. 블로그 앱에 붙여넣기 하세요');
      }
      if (e.target.closest('#phShare')) this.shareAll(q, list);
    };
  },

  async shareAll(q, list) {
    const files = list.map((p, i) => new File([p.blob], `tv_${q.no}_${String(i + 1).padStart(2, '0')}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
    if (navigator.share && navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    files.forEach((f, i) => setTimeout(() => downloadBlob(f, f.name), i * 400));
    toast(`사진 ${files.length}장을 내려받았습니다`);
  },

  /* TV 없이 커튼·기타 벽걸이만 시공한 건의 블로그 초안 */
  noTvBlogText(q, list) {
    const s = Store.settings, area = this.area(q.customer.address);
    const work = noTvName(q) + ' 설치', dong = area.split(' ').pop();
    const tags = [num(q.windows) && '#커튼설치 #블라인드설치', !num(q.windows) || num(q.hangs) ? '#벽걸이설치 #선반설치 #거울설치' : '', dong && `#${dong}${num(q.windows) ? '커튼설치' : '벽걸이설치'}`].filter(Boolean).join(' ');
    const put = want => list.map((p, i) => (want(p.tag) ? `[사진 ${i + 1}${p.tag ? ' - ' + p.tag : ''}]` : '')).filter(Boolean).join('\n');
    return [
      `제목: ${area ? area + ' ' : ''}${work} 후기`, '',
      `안녕하세요, ${s.company.name}입니다.`,
      `오늘은 ${area ? area + '에서 ' : ''}${work}를 진행했습니다.`, '',
      '■ 시공 정보',
      `· 지역: ${area || '(지역 입력)'}`,
      `· 작업: ${work} (${noTvCount(q)})`,
      `· 시공일: ${fmtDate(q.doneDate || q.visitDate || q.date)}`, '',
      '■ 시공 전', put(t => t === '시공 전') || '(시공 전 사진)', '',
      '■ 시공 과정', put(t => t === '시공 중') || '(시공 중 사진)', '',
      '■ 시공 후', put(t => t !== '시공 전' && t !== '시공 중') || '(시공 후 사진)', '',
      '■ 문의', `${s.company.name} ☎ ${s.company.phone}`, '',
      `${tags} #${s.company.name.replace(/\s/g, '')}`
    ].join('\n');
  },

  /* 주소에서 동네까지만 (시/구/군/동/읍/면) 남기고 아파트명·동호수는 빼기 */
  area(addr) {
    const parts = String(addr || '').split(/\s+/).filter(w => /(시|도|구|군|동|읍|면|가)$/.test(w) && !/\d/.test(w));
    return parts.slice(0, 3).join(' ');
  },

  blogText(q, list) {
    if (isNoTv(q)) return this.noTvBlogText(q, list);
    const s = Store.settings, k = q.calc || calcQuote(q);
    const lines = (q.lines || calcQuote(q).lines);
    const area = this.area(q.customer.address);
    const nums = (k.sizeLabel || '').match(/\d+/g) || [];
    const size = nums.length ? nums[nums.length - 1] + '인치' + (/이상/.test(k.sizeLabel) ? ' 이상' : '') : (k.sizeLabel || 'TV');
    const method = q.method === 'nodrill' ? '무타공' : `${k.wallName || ''} 벽`;
    const extras = lines.filter(l => !/^기본 설치비|^무타공 설치비|타공/.test(l.name) && !/브라켓|출장비|철거/.test(l.name)).map(l => l.name.replace(/\s*\(.*\)/, ''));
    const removal = lines.some(l => /철거/.test(l.name));
    const n = list.length;
    const ph = i => (i < n ? `[사진 ${i + 1}${list[i].tag ? ' - ' + list[i].tag : ''}]` : '');
    const before = list.map((p, i) => [p, i]).filter(([p]) => p.tag === '시공 전').map(([, i]) => i);
    const mid = list.map((p, i) => [p, i]).filter(([p]) => p.tag === '시공 중').map(([, i]) => i);
    const after = list.map((p, i) => [p, i]).filter(([p]) => p.tag !== '시공 전' && p.tag !== '시공 중').map(([, i]) => i);
    const put = idx => idx.map(ph).filter(Boolean).join('\n');
    const title = `${area ? area + ' ' : ''}${size} TV 벽걸이 설치 후기 | ${method} 시공${extras.length ? ' + ' + extras.join(' · ') : ''}`;
    const body = [
      `제목: ${title}`,
      '',
      `안녕하세요, ${s.company.name}입니다.`,
      `오늘은 ${area ? area + '에서 ' : ''}${size} TV 벽걸이 설치를 진행했습니다.`,
      '',
      '■ 시공 정보',
      `· 지역: ${area || '(지역 입력)'}`,
      `· TV: ${size}${q.tvModel ? ' (' + q.tvModel + ')' : ''}`,
      `· 벽체·공법: ${q.method === 'nodrill' ? '무타공 공법 (벽에 구멍 없이 설치)' : (k.wallName || '') + ' 타공'}`,
      extras.length ? `· 추가 작업: ${extras.join(', ')}` : null,
      removal ? '· 기존 TV 철거 포함' : null,
      `· 시공일: ${fmtDate(q.doneDate || q.visitDate || q.date)}`,
      '',
      '■ 시공 전',
      put(before) || '(시공 전 사진)',
      q.method === 'nodrill'
        ? '벽에 구멍을 내기 어려운 환경이라 무타공 방식으로 진행했습니다.'
        : `${k.wallName || ''} 벽체 상태를 먼저 확인하고 브라켓 위치와 높이를 잡았습니다.`,
      '',
      '■ 시공 과정',
      put(mid) || null,
      '수평을 맞추고 브라켓을 단단히 고정한 뒤 TV를 걸었습니다.',
      extras.length ? `${extras.join(', ')}까지 깔끔하게 마무리했습니다.` : null,
      '',
      '■ 시공 후',
      put(after) || '(시공 후 사진)',
      '선 없이 깔끔하게 정리되어 거실이 훨씬 넓어 보입니다.',
      '',
      '■ 문의',
      `${s.company.name} ☎ ${s.company.phone}`,
      'TV 벽걸이 설치, 전선 정리, 셋톱박스·공유기 숨김 설치 문의 주세요.',
      '',
      `#TV벽걸이설치 #벽걸이TV #TV브라켓 #${size.replace(/\s|이상/g, '')}TV설치${area ? ' #' + area.split(' ').pop() + 'TV설치' : ''}${q.method === 'nodrill' ? ' #무타공설치' : ''}${extras.some(e => /전선/.test(e)) ? ' #전선정리' : ''} #${s.company.name.replace(/\s/g, '')}`
    ];
    return body.filter(l => l !== null).filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').replace(/\n{3,}/g, '\n\n');
  }
};
