// Budget rules only: no screen code and no Firebase here, so it can be tested alone.
//
// A cutoff key is yyyy + mm + slot, such as "2027011" (slot 1 = first cutoff of
// the month, slot 2 = second). The day itself comes from settings, so changing the
// payday dates never touches saved amounts.
//
// An item holds:
//   a: amounts typed for one cutoff,  { k2027011o: 700 }   (o and n are the two people)
//   r: repeating amounts per person,  { o: {amt, when, from, to} }
//   p: paid marks,                    { k2027011o: true }
// A typed amount always wins over a repeating one.
(function (root) {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const P = ['o', 'n'];
  const pad = (n) => String(n).padStart(2, '0');
  const key = (y, m, s) => `${y}${pad(m)}${s}`;
  const parts = (k) => ({ y: +k.slice(0, 4), m: +k.slice(4, 6), s: +k.slice(6) });
  const validKey = (k) => /^2\d{3}(0[1-9]|1[0-2])[12]$/.test(k || '');
  const next = (k) => { const { y, m, s } = parts(k); return s === 1 ? key(y, m, 2) : m === 12 ? key(y + 1, 1, 1) : key(y, m + 1, 1); };
  const prev = (k) => { const { y, m, s } = parts(k); return s === 2 ? key(y, m, 1) : m === 1 ? key(y - 1, 12, 2) : key(y, m - 1, 2); };
  const date = (k, days) => { const { y, m, s } = parts(k); return new Date(y, m - 1, Math.min(days[s - 1], new Date(y, m, 0).getDate())); };
  const yearKeys = (y) => { const out = []; for (let m = 1; m <= 12; m++) out.push(key(y, m, 1), key(y, m, 2)); return out; };
  const dayOnly = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // The cutoff that has most recently arrived.
  const current = (days, now) => {
    const t = dayOnly(now); let k = key(t.getFullYear(), t.getMonth() + 1, 2);
    while (date(k, days) > t) k = prev(k);
    return k;
  };
  const cents = (n) => Math.round(n * 100) / 100;
  const sum = (list) => cents(list.reduce((a, b) => a + b, 0));

  const value = (item, k, p) => {
    const typed = item.a && item.a['k' + k + p];
    if (typed != null) return typed;
    const r = item.r && item.r[p];
    if (r && k >= r.from && (!r.to || k <= r.to) && (r.when === 'all' || r.when === k[6])) return r.amt;
    return 0;
  };
  const both = (item, k) => value(item, k, 'o') + value(item, k, 'n');
  const paid = (item, k, p) => !!(item.p && item.p['k' + k + p]);

  const total = (items, k, p, kindOf, kind) => sum(items.filter((i) => kindOf(i) === kind).map((i) => value(i, k, p)));
  const summary = (items, k, p, kindOf) => {
    const t = (kind) => total(items, k, p, kindOf, kind);
    const income = t('income'), savings = t('savings'), expense = t('expense'), fund = t('fund');
    const planned = cents(savings + expense + fund);
    const done = sum(items.filter((i) => kindOf(i) !== 'income' && paid(i, k, p)).map((i) => value(i, k, p)));
    return { income, savings, expense, fund, planned, left: cents(income - planned), paid: done, toPay: cents(planned - done) };
  };

  // Changes for "just this cutoff".
  const setOnce = (k, amounts) => { const c = {}; for (const p of P) if (amounts[p] != null) c['a.k' + k + p] = amounts[p]; return c; };
  // Changes for "this and later cutoffs". Earlier repeating amounts are written
  // down first, so history never changes when a future amount does.
  const setRepeat = (item, k, amounts, when, to) => {
    const c = {};
    for (const p of P) {
      if (amounts[p] == null) continue;
      const old = item.r && item.r[p];
      if (old && old.from < k) {
        const last = old.to && old.to < k ? next(old.to) : k;
        for (let q = old.from; q < last; q = next(q)) {
          const id = 'k' + q + p;
          if (item.a && item.a[id] != null) continue;
          if (old.when === 'all' || old.when === q[6]) c['a.' + id] = old.amt;
        }
      }
      for (const id of Object.keys(item.a || {})) if (id.endsWith(p) && id.slice(1, 8) >= k) c['a.' + id] = undefined;
      c['r.' + p] = amounts[p] > 0 ? { amt: amounts[p], when, from: k, to: to || null } : undefined;
    }
    return c;
  };

  // Installments. Months are "yyyy-mm".
  const ym = (y, m) => `${y}-${pad(m)}`;
  const addMonths = (s, n) => { const [y, m] = s.split('-').map(Number), t = y * 12 + m - 1 + n; return ym(Math.floor(t / 12), t % 12 + 1); };
  const monthsBetween = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1 + 1; };
  const monthText = (s, short) => { const [y, m] = s.split('-').map(Number); return (short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1]) + ' ' + y; };
  // First month still to be paid: this month until its second cutoff has passed.
  const openMonth = (days, now) => {
    const t = dayOnly(now), y = t.getFullYear(), m = t.getMonth() + 1;
    return t > date(key(y, m, 2), days) ? addMonths(ym(y, m), 1) : ym(y, m);
  };
  const monthsLeft = (inst, from) => !inst.end ? null : Math.max(0, monthsBetween(inst.start > from ? inst.start : from, inst.end));
  const owed = (inst, from) => inst.end ? cents(inst.monthly * monthsLeft(inst, from)) : 0;
  const dueIn = (inst, month) => inst.end && month >= inst.start && month <= inst.end ? inst.monthly : 0;
  // Two cutoffs a month, rounded up to a whole peso as in the workbook.
  const perCutoff = (monthly, who) => { const half = Math.ceil(cents(monthly / 2) - 1e-9), q = Math.ceil(cents(monthly / 4) - 1e-9); return who === 'both' ? { o: q, n: q } : who === 'o' ? { o: half, n: 0 } : { o: 0, n: half }; };

  // Money set aside: everything planned up to today, plus any correction.
  const saved = (item, upTo) => {
    let t = item.adj || 0;
    for (const [id, v] of Object.entries(item.a || {})) if (id.slice(1, 8) <= upTo) t += v;
    for (const p of P) {
      const r = item.r && item.r[p]; if (!r) continue;
      for (let q = r.from; q <= upTo && (!r.to || q <= r.to); q = next(q)) if ((r.when === 'all' || r.when === q[6]) && !(item.a && item.a['k' + q + p] != null)) t += r.amt;
    }
    return cents(t);
  };

  const parseAmount = (s) => {
    const t = String(s == null ? '' : s).replace(/[₱,\s]/g, '');
    if (t === '') return 0;
    return /^\d+(\.\d+)?$|^\.\d+$/.test(t) && +t < 1e9 ? cents(+t) : null;
  };
  const peso = (n) => (n < 0 ? '-' : '') + '₱' + Math.abs(cents(n)).toLocaleString('en-US', Math.abs(cents(n)) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});
  const peso0 = (n) => (n < 0 ? '-' : '') + '₱' + Math.abs(Math.round(n)).toLocaleString('en-US');

  const Core = { MONTHS, P, key, parts, validKey, next, prev, date, yearKeys, current, cents, sum, value, both, paid, total, summary, setOnce, setRepeat, ym, addMonths, monthsBetween, monthText, openMonth, monthsLeft, owed, dueIn, perCutoff, saved, parseAmount, peso, peso0 };
  if (typeof module !== 'undefined') module.exports = Core; else root.Core = Core;
})(this);
