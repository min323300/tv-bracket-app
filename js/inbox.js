/* 구글 시트 '앱으로가져오기' 탭 → 앱
   시트에 적어 둔 매출·경비·매입·판매 줄을 동기화할 때 앱 기록으로 만듭니다.
   한 번 가져간 줄(삭제한 것 포함)은 ID로 기억해 다시 만들지 않습니다. */
const Inbox = {
  /* list: Apps Script readInbox() 결과. 반환: { added, ids } (ids = 시트에 ✓ 표시할 줄) */
  import(list) {
    const res = { added: 0, ids: [] };
    if (!Array.isArray(list) || !list.length) return res;
    const d = Store.data, now = new Date().toISOString();
    const exists = id => ['quotes', 'ledger', 'expenses'].some(k => d[k].some(r => r.id === id));
    list.forEach(x => {
      if (!x || !x.id) return;
      const id = 'inb_' + String(x.id).replace(/[^\w-]/g, '');
      res.ids.push(String(x.id));
      if (exists(id)) return;
      const rec = this.toRecord(x, id, now);
      if (!rec) return;
      d[rec.kind].push(rec.data);
      res.added++;
    });
    return res;
  },

  toRecord(x, id, now) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || '').trim()) ? String(x.date).trim() : ymd();
    const amount = num(x.amount);
    if (!amount) return null;
    const base = { id, createdAt: now, updatedAt: now, date, fromSheet: true };
    const text = String(x.text || '').trim(), memo = String(x.memo || '').trim();
    const grade = /중고/.test(x.grade) ? 'used' : /신품|새/.test(x.grade) ? 'new' : '';

    if (x.kind === '경비') {
      const raw = String(x.cat || '').trim();
      const cat = (raw && EXPENSE_CATS.find(c => c.includes(raw) || raw.includes(c.slice(0, 2)))) || '기타';
      return { kind: 'expenses', data: Object.assign(base, { category: cat, amount, memo: [text, memo].filter(Boolean).join(' / ') }) };
    }
    if (x.kind === '매입' || x.kind === '판매') {
      const qty = Math.max(1, num(x.qty) || 1);
      return { kind: 'ledger', data: Object.assign(base, {
        kind: x.kind === '매입' ? 'buy' : 'sell', grade: grade || 'new', item: text || '브라켓',
        party: String(x.party || ''), qty, unit: Math.round(amount / qty), memo }) };
    }
    if (x.kind === '매출') {
      const s = Store.settings;
      const inch = num((text.match(/(\d{2,3})\s*(인치|형|")/) || [])[1]);
      const size = inch ? s.sizes.find(z => z.id === sizeIdForInch(inch)) : null;
      const cat = String(x.cat || '').trim();
      const source = (s.sources || []).find(v => v === cat) || '';
      const q = Object.assign(newQuote(), base, {
        no: Store.nextQuoteNo(date), status: '시공완료', booking: true, conditions: '',
        visitDate: date, doneDate: date,
        customer: { name: String(x.party || ''), phone: fmtPhone(x.phone), address: String(x.address || '') },
        sizeId: size ? size.id : '', method: /무타공/.test(text) ? 'nodrill' : 'drill',
        bracketSource: grade, source,
        bookingAmount: amount, total: amount,
        lines: [{ name: text || '설치 비용', qty: 1, unit: amount, amount }],
        calc: { subtotal: amount, discount: 0, net: amount, supply: amount, vat: 0, total: amount, vatMode: 'none', sizeLabel: size ? size.label : '크기 미정', wallName: '' },
        memo: [memo, cat && !source ? `분류: ${cat}` : '', '구글 시트에서 가져옴'].filter(Boolean).join(' / ')
      });
      return { kind: 'quotes', data: q };
    }
    return null;
  }
};
