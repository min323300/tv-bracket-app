/* 블로그 문의 폼: 입력 내용을 구글 Apps Script로 보내면 사장님 텔레그램으로 전달됩니다.
   ENDPOINT 에는 apps-script/inquiry-telegram.gs 를 웹 앱으로 배포한 주소를 넣습니다.
   (비어 있거나 전송이 실패하면 고객 휴대폰의 문자 앱으로 같은 내용을 보내도록 안내) */
const ENDPOINT = 'https://script.google.com/macros/s/AKfycbztnKjYTZfXw0kqidSZUQLMBXm37raryUgPoPcGbUSltpjFnlgmrPA-nC6svn-NgmQhCA/exec';
const PHONE = '01054785289';
const MAX_PHOTOS = 4;

const form = document.getElementById('ask');
const errBox = document.getElementById('err');
const photos = { modelPhoto: [], wallPhoto: [] };
const picked = {};

// 선택 버튼(칩): 한 줄에서 하나만 선택, 다시 누르면 해제
form.querySelectorAll('.chips').forEach(box => {
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const on = !b.classList.contains('on');
    box.querySelectorAll('button').forEach(x => x.classList.remove('on'));
    if (on) b.classList.add('on');
    picked[box.dataset.name] = on ? b.textContent : '';
  });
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
    for (const f of inp.files) {
      if (photos.modelPhoto.length + photos.wallPhoto.length >= MAX_PHOTOS) { showErr(`사진은 ${MAX_PHOTOS}장까지 올릴 수 있어요.`); break; }
      try { photos[inp.name].push(await shrink(f)); } catch { showErr('사진을 읽지 못했어요. 다른 사진으로 해 주세요.'); }
    }
    inp.value = '';
    drawThumbs(inp.name);
  });
});

function showErr(msg) { errBox.textContent = msg; }

function collect() {
  const v = n => (form.elements[n].value || '').trim();
  return {
    phone: v('phone'), name: v('name'), model: v('model'), address: v('address'),
    date: dateText(), time: picked.time || '', size: picked.size || '', bracket: picked.bracket || '',
    wall: picked.wall || '', memo: v('memo'), website: v('website'),
    photos: [
      ...photos.modelPhoto.map(data => ({ label: '모델명', data })),
      ...photos.wallPhoto.map(data => ({ label: '벽', data }))
    ]
  };
}

function check(d) {
  if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(d.phone.replace(/\s/g, ''))) return ['phone', '연락처를 확인해 주세요.'];
  if (!d.model && !photos.modelPhoto.length) return ['model', 'TV 모델명을 적거나 모델명 스티커 사진을 올려 주세요.'];
  if (!d.bracket) return [null, '브라켓이 있는지 골라 주세요.'];
  if (!d.address) return ['address', '설치 주소를 적어 주세요.'];
  if (!d.date) return ['date', '희망 날짜를 골라 주세요.'];
  if (!form.elements.agree.checked) return [null, '개인정보 수집 동의에 체크해 주세요.'];
  return null;
}

function smsFallback(d) {
  const body = ['[TV 설치 문의]', `연락처: ${d.phone}`, d.name && `성함: ${d.name}`, `주소: ${d.address}`,
    `모델명: ${d.model || '(사진 따로 보낼게요)'}`, d.size && `크기: ${d.size}`, `브라켓: ${d.bracket}`,
    d.wall && `벽: ${d.wall}`, `희망: ${d.date} ${d.time}`, d.memo && `요청: ${d.memo}`].filter(Boolean).join('\n');
  return `sms:${PHONE}?body=${encodeURIComponent(body)}`;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  showErr('');
  const d = collect();
  const bad = check(d);
  if (bad) {
    showErr(bad[1]);
    if (bad[0]) form.elements[bad[0]].focus();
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
