/* 블로그 문의 폼: 입력 내용을 구글 Apps Script로 보내면 사장님 텔레그램으로 전달됩니다.
   ENDPOINT 에는 apps-script/inquiry-telegram.gs 를 웹 앱으로 배포한 주소를 넣습니다.
   (비어 있거나 전송이 실패하면 고객 휴대폰의 문자 앱으로 같은 내용을 보내도록 안내) */
const ENDPOINT = 'https://script.google.com/macros/s/AKfycbztnKjYTZfXw0kqidSZUQLMBXm37raryUgPoPcGbUSltpjFnlgmrPA-nC6svn-NgmQhCA/exec';
const PHONE = '01054785289';
const MAX_PHOTOS = 4;

const form = document.getElementById('ask');

// 소개업체 전용 링크(?ref=코드): 코드를 60일 동안 기억해서 나중에 다시 들어와 문의해도 그 업체 소개로 접수
const REF_KEY = 'bs.ref';
const REF_DAYS = 60;
function readRef() {
  const fromUrl = (new URLSearchParams(location.search).get('ref') || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
  try {
    if (fromUrl) { localStorage.setItem(REF_KEY, JSON.stringify({ code: fromUrl, at: Date.now() })); return fromUrl; }
    const saved = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
    if (saved && saved.code && Date.now() - saved.at < REF_DAYS * 86400000) return saved.code;
  } catch { /* 저장 공간을 못 쓰는 브라우저 */ }
  return fromUrl;
}
const REF = readRef();
if (REF) {
  document.getElementById('refNote').hidden = false;
  document.getElementById('refAsk').hidden = true; // 링크로 이미 알기 때문에 묻지 않음
}
const errBox = document.getElementById('err');
const photos = { modelPhoto: [], wallPhoto: [] };
let busy = 0; // 사진 줄이는 중인 개수
const picked = {};

// 선택 버튼(칩): 한 줄에서 하나만 선택, 다시 누르면 해제
form.querySelectorAll('.chips[data-name]').forEach(box => {
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const on = !b.classList.contains('on');
    box.querySelectorAll('button').forEach(x => x.classList.remove('on'));
    if (on) b.classList.add('on');
    picked[box.dataset.name] = on ? b.textContent : '';
  });
});

// 설치할 것: TV, 커튼·블라인드(창문 수), 기타 벽걸이(선반·거울·액자 등). 숫자는 개수, 0이면 안 함
// 요금을 바꿀 때는 index.html 의 '설치비' 표도 함께 고치세요.
const ETC_VISIT = 50000, ETC_UNIT = 20000; // TV 없이 방문할 때 기본(1개 포함) / 1개당
const jobs = { tv: 1, curtain: 0, hang: 0 };
const wonText = n => n.toLocaleString('ko-KR') + '원';
function etcPrice() {
  const n = jobs.curtain + jobs.hang;
  return !n ? 0 : jobs.tv ? n * ETC_UNIT : ETC_VISIT + (n - 1) * ETC_UNIT;
}
/* 사장님께 가는 요청사항 첫 줄. 관리 앱(js/partners.js)이 이 문구에서 개수를 읽으므로 모양을 바꾸면 함께 고칠 것 */
function jobLine() {
  if (!jobs.curtain && !jobs.hang) return '';
  const what = [jobs.curtain && `커튼·블라인드 창문 ${jobs.curtain}개`, jobs.hang && `기타 벽걸이 ${jobs.hang}개`].filter(Boolean).join(', ');
  return `${jobs.tv ? '추가 작업' : '작업'}: ${what} (예상 ${jobs.tv ? '+' : ''}${wonText(etcPrice())})`;
}
function setJob(name, on) {
  jobs[name] = on ? jobs[name] || 1 : 0;
  drawJobs();
}
function drawJobs() {
  const box = document.getElementById('job');
  if (!box) return;
  box.querySelectorAll('[data-job]').forEach(b => b.setAttribute('aria-pressed', !!jobs[b.dataset.job]));
  box.querySelectorAll('[data-cnt]').forEach(c => { c.hidden = !jobs[c.dataset.cnt]; c.querySelector('output').textContent = jobs[c.dataset.cnt] || 1; });
  form.querySelectorAll('[data-tv]').forEach(f => { f.hidden = !jobs.tv; });
  const est = document.getElementById('jobEst'), price = etcPrice();
  est.hidden = !price;
  est.textContent = `${jobs.tv ? 'TV 설치비에 더해지는 금액' : '예상 설치비'} ${wonText(price)}. 제품값은 별도이고, 무거운 것은 사진을 보고 안내드려요.`;
  form.dispatchEvent(new Event('jobchange'));
}
form.addEventListener('click', e => {
  const j = e.target.closest('[data-job]'), step = e.target.closest('[data-cnt] button');
  if (j) setJob(j.dataset.job, !jobs[j.dataset.job]);
  if (step) {
    const name = step.closest('[data-cnt]').dataset.cnt;
    jobs[name] = Math.min(30, Math.max(1, jobs[name] + Number(step.dataset.d)));
    drawJobs();
  }
});

// 날짜를 고르면 요일 표시
const dateIn = form.elements.date;
dateIn.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const dateText = () => {
  if (!dateIn.value) return '';
  const d = new Date(dateIn.value + 'T00:00:00');
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`;
};
dateIn.addEventListener('change', () => { document.getElementById('dow').textContent = dateText(); });

// 사진: 휴대폰 사진은 크기가 커서 1600px JPEG로 줄여서 보냄
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}
function drawThumbs(name) {
  const box = form.querySelector(`.thumbs[data-for="${name}"]`);
  box.innerHTML = '';
  photos[name].forEach((src, i) => {
    const d = document.createElement('div');
    d.innerHTML = `<img alt=""><button type="button" aria-label="사진 빼기">×</button>`;
    d.querySelector('img').src = src;
    d.querySelector('button').onclick = () => { photos[name].splice(i, 1); drawThumbs(name); };
    box.appendChild(d);
  });
}
form.querySelectorAll('input[type=file]').forEach(inp => {
  inp.addEventListener('change', async () => {
    const box = inp.closest('.f');
    clearBad(box);
    const files = [...inp.files];
    inp.value = '';
    busy++;
    for (const f of files) {
      if (photos.modelPhoto.length + photos.wallPhoto.length >= MAX_PHOTOS) { markBad(box, `사진은 ${MAX_PHOTOS}장까지 올릴 수 있어요.`); break; }
      try { photos[inp.name].push(await shrink(f)); }
      catch { markBad(box, '이 사진은 열 수 없어요. 화면 캡처(스크린샷)로 다시 올리거나 모델명을 글로 적어 주세요.'); }
      drawThumbs(inp.name);
    }
    busy--;
  });
});

function showErr(msg) { errBox.textContent = msg; }

// 빠진 칸을 빨갛게 표시하고 그 칸 바로 아래에 이유를 적어 줌
function clearBad(box) {
  if (!box) return;
  box.classList.remove('bad');
  const m = box.querySelector(':scope > .msg');
  if (m) m.remove();
}
function markBad(box, msg) {
  clearBad(box);
  box.classList.add('bad');
  const m = document.createElement('span');
  m.className = 'msg';
  m.textContent = '⚠ ' + msg;
  box.appendChild(m);
}
form.addEventListener('input', e => clearBad(e.target.closest('.f')));
form.addEventListener('click', e => { if (e.target.closest('.chips button')) clearBad(e.target.closest('.f')); });

// 폼을 보는 동안에는 아래 고정 버튼(간편 문의/전화)을 숨겨서 [문의 보내기]와 헷갈리지 않게
const bar = document.getElementById('bar');
if (bar && 'IntersectionObserver' in window) {
  new IntersectionObserver(es => es.forEach(en => bar.classList.toggle('hide', en.isIntersecting)), { rootMargin: '0px 0px -30% 0px' })
    .observe(form);
}

function collect() {
  const v = n => (form.elements[n].value || '').trim();
  return {
    phone: v('phone'), name: v('name'), model: jobs.tv ? v('model') : '해당 없음', address: v('address'),
    date: dateText(), time: picked.time || '', size: jobs.tv ? picked.size || '' : 'TV 없음', bracket: jobs.tv ? picked.bracket || '' : '',
    wall: picked.wall || '', memo: [jobLine(), v('memo')].filter(Boolean).join('\n'), website: v('website'),
    ref: REF, refName: REF ? '' : v('refName'),
    photos: [
      ...(jobs.tv ? photos.modelPhoto : []).map(data => ({ label: '모델명', data })),
      ...photos.wallPhoto.map(data => ({ label: '벽', data }))
    ]
  };
}

function check(d) {
  const box = n => form.elements[n].closest('.f');
  const bad = [];
  if (!jobs.tv && !jobs.curtain && !jobs.hang) bad.push([document.getElementById('job'), '설치할 것을 하나 이상 골라 주세요.']);
  if (!/^0\d{8,10}$/.test(d.phone.replace(/\D/g, ''))) bad.push([box('phone'), '연락처(휴대폰 번호)를 적어 주세요.']);
  if (jobs.tv && !d.model && !photos.modelPhoto.length) bad.push([box('model'), '모델명을 적거나 사진을 1장 올려 주세요.']);
  if (jobs.tv && !d.bracket) bad.push([form.querySelector('[data-name=bracket]').closest('.f'), '브라켓이 있는지 하나 골라 주세요.']);
  if (!d.address) bad.push([box('address'), '설치 주소를 적어 주세요.']);
  if (!d.date) bad.push([box('date'), '희망 날짜를 골라 주세요.']);
  if (!form.elements.agree.checked) bad.push([box('agree'), '동의에 체크해 주세요.']);
  return bad;
}

function smsFallback(d) {
  const body = [jobs.tv ? '[TV 설치 문의]' : '[커튼·벽걸이 설치 문의]', `연락처: ${d.phone}`, d.name && `성함: ${d.name}`, `주소: ${d.address}`,
    jobs.tv && `모델명: ${d.model || '(사진 따로 보낼게요)'}`, jobs.tv && d.size && `크기: ${d.size}`, jobs.tv && `브라켓: ${d.bracket}`,
    d.wall && `벽: ${d.wall}`, `희망: ${d.date} ${d.time}`, d.memo && `요청: ${d.memo}`,
    d.ref && `소개 코드: ${d.ref}`, d.refName && `소개 업체: ${d.refName}`].filter(Boolean).join('\n');
  return `sms:${PHONE}?body=${encodeURIComponent(body)}`;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  showErr('');
  if (busy) { showErr('사진을 올리는 중이에요. 잠시 후 다시 눌러 주세요.'); return; }
  form.querySelectorAll('.f.bad').forEach(clearBad);
  const d = collect();
  const bad = check(d);
  if (bad.length) {
    bad.forEach(([b, msg]) => markBad(b, msg));
    showErr(`빨간 칸 ${bad.length}곳을 채워 주세요.`);
    bad[0][0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const btn = form.querySelector('.submit');
  if (!ENDPOINT) { location.href = smsFallback(d); return; }
  btn.disabled = true; btn.textContent = '보내는 중…';
  try {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'fail');
    form.hidden = true;
    document.getElementById('done').hidden = false;
    document.getElementById('form').scrollIntoView();
  } catch (err) {
    btn.disabled = false; btn.textContent = '문의 보내기';
    errBox.innerHTML = '전송이 안 됐어요. <a href="' + smsFallback(d) + '">여기를 눌러 문자로 보내기</a> 또는 <a href="tel:' + PHONE + '">전화하기</a>';
  }
});
