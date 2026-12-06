/* 공통 유틸리티 */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function won(n) {
  n = Math.round(Number(n) || 0);
  return n.toLocaleString('ko-KR') + '원';
}
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return isFinite(n) ? n : 0;
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function pad2(n) { return String(n).padStart(2, '0'); }
function ymd(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function parseYmd(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function fmtDate(s) {
  if (!s) return '';
  const d = parseYmd(s);
  const w = '일월화수목금토'[d.getDay()];
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}(${w})`;
}
function fmtPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 11) return d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
  if (d.length === 10) return d.startsWith('02') ? d.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3') : d.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
  if (d.length === 9 && d.startsWith('02')) return d.replace(/(\d{2})(\d{3})(\d{4})/, '$1-$2-$3');
  return p || '';
}
function phoneKey(p) { return String(p || '').replace(/\D/g, ''); }

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function openModal(html, onMount) {
  const m = $('#modal');
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false;
  m.onclick = e => { if (e.target === m) closeModal(); };
  if (onMount) onMount($('.sheet', m));
}
function closeModal() {
  const m = $('#modal');
  m.hidden = true;
  m.innerHTML = '';
}
function confirmBox(msg) {
  return new Promise(resolve => {
    openModal(`<h2>확인</h2><p style="white-space:pre-wrap">${esc(msg)}</p>
      <div class="grid2 mt"><button class="btn" data-a="no">취소</button><button class="btn primary" data-a="yes">확인</button></div>`,
      sheet => {
        sheet.onclick = e => {
          const a = e.target.closest('[data-a]')?.dataset.a;
          if (!a) return;
          closeModal();
          resolve(a === 'yes');
        };
      });
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* 금액 입력: 숫자만 받고 콤마 표시 */
function bindMoneyInputs(root) {
  $$('input.money', root).forEach(inp => {
    inp.setAttribute('inputmode', 'numeric');
    inp.addEventListener('focus', () => {
      const v = inp.value.replace(/,/g, '');
      if (v !== inp.value) inp.value = v;
      if (inp.value === '0') inp.value = '';
      setTimeout(() => { try { inp.select(); } catch {} }, 0);
    });
    inp.addEventListener('blur', () => { inp.value = num(inp.value) ? num(inp.value).toLocaleString('ko-KR') : ''; });
  });
}
function moneyVal(n) { return num(n) ? num(n).toLocaleString('ko-KR') : ''; }

/* 주의 시작(월요일) */
function weekStart(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  return x;
}
