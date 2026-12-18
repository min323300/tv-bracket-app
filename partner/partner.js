/* 소개업체 실적 확인 페이지: partner/?k=업체키&s=구글스크립트배포ID
   업체키는 앱이 업체마다 만든 추측할 수 없는 값이고, 구글 시트(앱 동기화)에 올라간 내용을 읽어 옴 */
(function () {
  const $ = id => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const key = (qs.get('k') || '').replace(/[^A-Za-z0-9]/g, '');
  const sid = (qs.get('s') || '').replace(/[^A-Za-z0-9_-]/g, '');
  const won = n => (Number(n) || 0).toLocaleString('ko-KR') + '원';
  const md = d => d ? String(d).slice(5, 10).replace('-', '/') : '';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fail = t => { $('msg').innerHTML = t; };
  let timer;
  const toast = t => { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(timer); timer = setTimeout(() => el.classList.remove('show'), 2200); };

  if (!key || !sid) return fail('링크가 올바르지 않습니다.<br>받으신 링크 전체를 다시 눌러 주세요.');

  // 지난번에 본 내용을 바로 보여 주고, 최신 내용은 뒤에서 받아와 바꿈 (구글 스크립트 응답이 몇 초 걸림)
  const CK = 'bs.partner.' + key;
  let shown = false;
  try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); if (c && c.ok) { render(c, true); shown = true; } } catch { /* 무시 */ }
  fetch(`https://script.google.com/macros/s/${sid}/exec?k=${encodeURIComponent(key)}`)
    .then(r => r.json())
    .then(d => {
      if (!d.ok) { if (!shown) fail(d.error === 'not_found' ? '확인할 수 없는 링크입니다.<br>업체에 새 링크를 요청해 주세요.' : '잠시 후 다시 열어 주세요.'); return; }
      try { localStorage.setItem(CK, JSON.stringify(d)); } catch { /* 무시 */ }
      render(d);
    })
    .catch(() => { if (!shown) fail('불러오지 못했습니다.<br>인터넷 연결을 확인하고 다시 열어 주세요.'); else $('updated').textContent = $('updated').textContent.replace(' (최신 내용 확인 중…)', ''); });

  function render(d, cached) {
    const co = d.company || {}, p = d.partner || {}, s = d.summary || {};
    document.title = `${p.name} 소개 실적 | ${co.name || '비에스컴퍼니TV설치'}`;
    if (co.name) $('coName').textContent = co.name;
    $('coInfo').textContent = [co.phone, co.bizNo && '사업자 ' + co.bizNo].filter(Boolean).join(' · ');
    $('pName').textContent = `${p.name} 님`;
    $('pName2').textContent = p.name;
    if (d.updatedAt) { const t = new Date(d.updatedAt); if (!isNaN(t)) $('updated').textContent = `· ${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} 기준${cached ? ' (최신 내용 확인 중…)' : ''}`; }
    $('sCount').textContent = `${s.count || 0}건`;
    $('sDone').textContent = `${s.done || 0}건`;
    $('sPaid').textContent = won(s.paid);
    $('sUnpaid').textContent = won(s.unpaid);
    $('sFee').textContent = won(s.fee);
    $('feeEach').textContent = won(p.fee);
    const badge = st => `<span class="badge ${st === '시공완료' ? 'b-done' : st === '취소' ? 'b-cancel' : 'b-wait'}">${esc(st)}</span>`;
    $('rows').innerHTML = (d.items || []).map(x => `<tr>
      <td>${md(x.date)} ${esc(x.name)} 님${x.size ? `<br><small style="color:#888">${esc(x.size)}</small>` : ''}</td>
      <td>${badge(x.status)}</td>
      <td class="r">${x.status === '시공완료' ? `<b>${won(x.fee)}</b><br><small class="${x.paid ? 'pos' : 'due'}">${x.paid ? '입금 완료 ' + md(x.paidDate) : '입금 예정'}</small>` : '<small style="color:#999">-</small>'}</td>
    </tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:#888;padding:20px">아직 소개 고객이 없습니다.</td></tr>';
    if (p.account) { $('acctBox').hidden = false; $('acct').textContent = [p.bank, p.account, p.holder && `(${p.holder})`].filter(Boolean).join(' '); }
    // 손님용 예약 링크 + QR
    const link = new URL('../ask/?ref=' + encodeURIComponent(p.code || ''), location.href).href;
    $('custLink').textContent = link;
    if (window.qrcode) {
      const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
      $('qr').src = qr.createDataURL(6, 2);
    }
    const copy = async () => {
      try { await navigator.clipboard.writeText(link); }
      catch { const t = document.createElement('textarea'); t.value = link; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
      toast('링크를 복사했습니다');
    };
    $('copyLink').onclick = copy;
    $('shareLink').onclick = async () => {
      const text = `벽걸이 TV 설치 간편 문의 (${co.name || '비에스컴퍼니TV설치'})\n${link}`;
      if (navigator.share) { try { await navigator.share({ text }); } catch { /* 취소 */ } }
      else copy();
    };
    $('call').href = 'tel:' + String(co.phone || '').replace(/\D/g, '');
    $('msg').hidden = true;
    $('view').hidden = false;
  }
})();
