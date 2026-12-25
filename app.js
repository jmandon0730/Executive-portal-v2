/* Executive Portal – application script (enhances the static shell). */
(function () {
'use strict';
var VERSION = '1.3.0';
var NM = 'NM';
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var store = { get: function (k, d) { try { var v = localStorage.getItem('ep_' + k); return v === null ? d : v; } catch (e) { return d; } },
              set: function (k, v) { try { localStorage.setItem('ep_' + k, v); } catch (e) {} } };
var S = { d: null, route: 'home', ent: store.get('ent', 'GRP'), year: null, fpTab: 'overview', acc: store.get('acc', 'A1'), role: store.get('role', 'exec'),
          txType: 'all', txYear: 'all', txShow: 8, charts: {} };
var SCREENS = {
  home: { title: 'Executive Overview', color: '#071d2b', tab: '#1e6be3' },
  performance: { title: 'Business Performance', color: '#1e6be3' },
  cash: { title: 'Cash Position', color: '#139067' },
  dividends: { title: 'Retained Earnings & Dividends', color: '#e07a10' },
  financials: { title: 'Financial Position', color: '#6d4fd2' },
  account: { title: 'My Corporate Shareholder Account', color: '#0d2d50', tab: '#1e6be3' }
};
var SYM = { GBP: '£', AED: 'AED\u00a0', EGP: 'EGP\u00a0', USD: '$', CAD: 'C$' };
var C = { blue: '#1e6be3', green: '#139067', orange: '#e07a10', purple: '#6d4fd2', red: '#d1434f', navy: '#0d2d50', teal: '#0ea5a4', gold: '#e9b824', grey: '#94a3ab', indigo: '#0b9b93' };

/* ---------------- data access ---------------- */
function years() { return S.d.meta.years; }
function ent(id) { return S.d.entities.filter(function (e) { return e.id === id; })[0] || S.d.entities[0]; }
function ccy(id) { return ent(id).ccy; }
function F(e, y) { var x = S.d.fin[e]; return x ? x[String(y)] : null; }
function isNum(v) { return typeof v === 'number' && isFinite(v); }
function add() { var s = 0; for (var i = 0; i < arguments.length; i++) { var a = arguments[i]; if (a === NM) return NM; if (!isNum(a)) return null; s += a; } return s; }
function sub(a, b) { if (a === NM || b === NM) return NM; return isNum(a) && isNum(b) ? a - b : null; }
function avg(a, b) { return isNum(a) && isNum(b) ? (a + b) / 2 : null; }
function ratio(n, d) { if (!isNum(n) || !isNum(d)) return null; if (d <= 0) return NM; return n / d; }
function dayCalc(bal, flow, pd) { if (!isNum(bal) || !isNum(flow)) return null; if (flow <= 0) return NM; return bal / flow * pd; }

function K(e, y) {
  var c = F(e, y), p = F(e, y - 1);
  if (!c) return null;
  var k = {};
  k.rev = c.revenue; k.dc = c.directCosts; k.gp = c.grossProfit; k.np = c.pat;
  k.gpm = ratio(k.gp, k.rev); k.npm = ratio(k.np, k.rev);
  k.cash = add(c.cce, c.deposits); k.cce = c.cce; k.dep = c.deposits;
  var pc = p ? add(p.cce, p.deposits) : null;
  k.cashMove = p ? sub(k.cash, pc) : null;
  k.cashYoY = p ? (isNum(pc) && pc > 0 && isNum(k.cash) ? k.cash / pc - 1 : (isNum(pc) ? NM : null)) : null;
  k.op = c.opCF; k.inv = c.invCF; k.fin = c.finCF;
  k.re = c.closingRE; k.reOpen = c.openingRE; k.reMove = sub(c.closingRE, c.openingRE);
  k.profit = c.patOwners; k.div = c.dividendsDeclared; k.reOther = add(c.reserveTransfer, c.otherREMovements);
  var cum = 0; years().forEach(function (yy) { if (yy <= y) { var r = F(e, yy); cum = add(cum, r ? r.dividendsDeclared : null); } });
  k.cumDiv = cum;
  k.payout = !isNum(k.div) || !isNum(k.profit) ? null : (k.profit <= 0 ? NM : k.div / k.profit);
  k.divInc = c.dividendIncome;
  k.ta = c.totalAssets; k.tl = c.totalLiabilities; k.te = c.totalEquity;
  k.l2e = ratio(k.tl, k.te); k.eqr = ratio(k.te, k.ta); k.cr = ratio(c.currentAssets, c.currentLiabilities); k.nwc = sub(c.currentAssets, c.currentLiabilities);
  k.roa = p ? ratio(k.np, avg(p.totalAssets, c.totalAssets)) : null;
  k.roe = p ? ratio(k.profit, avg(p.ownersEquity, c.ownersEquity)) : null;
  var pd = c.periodDays;
  var nw = sub(c.contractAssetsExRetention, c.billingsInExcess), nwp = p ? sub(p.contractAssetsExRetention, p.billingsInExcess) : null;
  k.wip = p ? dayCalc(avg(nwp, nw), k.rev, pd) : null;
  k.ar = p ? dayCalc(avg(add(p.tradeReceivables, p.retentionReceivables), add(c.tradeReceivables, c.retentionReceivables)), k.rev, pd) : null;
  k.dso = add(k.wip, k.ar);
  k.dio = p ? dayCalc(avg(p.inventory, c.inventory), c.inventoryCosts, pd) : null;
  k.dpo = p ? dayCalc(avg(p.operatingPayables, c.operatingPayables), c.adjOperatingCosts, pd) : null;
  k.ccc = add(k.dso, k.dio, k.dpo === NM ? NM : (isNum(k.dpo) ? -k.dpo : null));
  return k;
}
function series(e, f) { return years().map(function (y) { var k = K(e, y); return k ? k[f] : null; }); }

/* ---------------- formatting ---------------- */
function na(v) { return v === NM ? 'N/M' : 'N/A'; }
function money(v, cur, full) {
  if (!isNum(v)) return na(v);
  var a = Math.abs(v) * 1000, s = v < 0 ? '\u2212' : '', o;
  if (a === 0) o = '0';
  else if (full) o = Math.round(a / 1000).toLocaleString('en-GB');
  else if (a >= 1e9) o = (a / 1e9).toFixed(2) + 'bn';
  else if (a >= 1e6) o = (a / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'm';
  else o = Math.round(a / 1e3).toLocaleString('en-GB') + 'k';
  return s + (SYM[cur] || cur + ' ') + o;
}
function unitsMoney(v, cur) { /* shareholder ledger values are in units */
  if (!isNum(v)) return na(v); return money(v / 1000, cur);
}
function fullUnits(v, cur) { if (!isNum(v)) return na(v); var s = (SYM[cur] || cur + ' ') + Math.abs(Math.round(v)).toLocaleString('en-GB'); return v < 0 ? '(' + s + ')' : s; }
function pct(v, dp) { return isNum(v) ? (v * 100).toFixed(dp == null ? 1 : dp) + '%' : na(v); }
function xx(v) { return isNum(v) ? v.toFixed(2) + 'x' : na(v); }
function dd(v) { return isNum(v) ? Math.round(v) + ' days' : na(v); }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function unitFor(vals) { var m = 0; vals.forEach(function (v) { if (isNum(v)) m = Math.max(m, Math.abs(v)); }); return m >= 1e7 ? { div: 1e6, u: 'bn', dp: 1 } : m < 1e4 ? { div: 1e3, u: 'm', dp: 1 } : { div: 1e3, u: 'm', dp: 0 }; }
function unitLabel(cur, u) { return (cur === 'GBP' ? '£' : cur + ' ') + u.u; }
function axisNum(v, u) { var n = v / u.div; return n.toLocaleString('en-GB', { maximumFractionDigits: 2 }); }
function lblNum(v, u) { var n = v / u.div; return n.toLocaleString('en-GB', { minimumFractionDigits: u.dp, maximumFractionDigits: u.dp }); }
function fy(y) { return 'FY' + y; }
/* shareholder account direction: positive = company owes shareholder */
function dirShort(v) { return !isNum(v) ? '' : v > 0 ? 'due to you' : v < 0 ? 'due from you' : 'nil'; }
function dirBadge(v) { return !isNum(v) ? '' : v > 0 ? '<span class="owe to">Company owes you</span>' : v < 0 ? '<span class="owe from">You owe the company</span>' : '<span class="owe nil">Nil balance</span>'; }

/* delta text for KPI cards */
function delta(cur, prev, kind, y) {
  if (!isNum(cur) || !isNum(prev)) return { t: F(S._e, y - 1) ? 'No comparative' : 'First year in series', c: '' };
  if (kind === 'ratio' || kind === 'x' || kind === 'days') {
    var d = cur - prev, up = d >= 0;
    var txt = kind === 'ratio' ? Math.abs(d * 100).toFixed(1) + ' pp' : kind === 'x' ? Math.abs(d).toFixed(2) + 'x' : Math.abs(Math.round(d)) + ' days';
    return { t: (up ? '\u25b2 ' : '\u25bc ') + txt + ' vs ' + fy(y - 1), c: up ? 'up' : 'dn' };
  }
  if (prev <= 0) { var dm = cur - prev; return { t: (dm >= 0 ? '\u25b2 ' : '\u25bc ') + money(Math.abs(dm), S._cur) + ' vs ' + fy(y - 1), c: dm >= 0 ? 'up' : 'dn' }; }
  var g = cur / prev - 1;
  return { t: (g >= 0 ? '\u25b2 ' : '\u25bc ') + Math.abs(g * 100).toFixed(1) + '% vs ' + fy(y - 1), c: g >= 0 ? 'up' : 'dn' };
}

/* ---------------- chart primitives (SVG at exact pixel width) ---------------- */
function nice(min, max, n) {
  if (min === max) { max = min + 1; }
  var span = max - min, raw = span / (n || 4), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  var step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  return { lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step, step: step };
}
function svgOpen(W, H, label) { return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">'; }
function txt(x, y, s, o) { o = o || {}; return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + (o.fs || 11) + '" fill="' + (o.fill || '#5f727b') + '" text-anchor="' + (o.anc || 'middle') + '"' + (o.fw ? ' font-weight="' + o.fw + '"' : '') + (o.halo ? ' stroke="#fff" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round"' : '') + '>' + esc(s) + '</text>'; }
function yAxis(sc, W, pl, pr, Y, fmt, right) {
  var g = '';
  for (var v = sc.lo; v <= sc.hi + sc.step / 2; v += sc.step) {
    var y = Y(v);
    if (!right) g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + (Math.abs(v) < sc.step / 1e6 ? '#9fb0b7' : '#edf1f3') + '"/>';
    g += txt(right ? W - pr + 6 : pl - 6, y + 4, fmt(v), { anc: right ? 'start' : 'end', fs: 10.5 });
  }
  return g;
}
function xLabels(yrs, X, y, slot) { var fs = slot < 50 ? 9.8 : 11; return yrs.map(function (yy, i) { return txt(X(i), y, fy(yy), { fs: fs, fw: 600, fill: '#4c5f68' }); }).join(''); }
function hit(x, y, w, h, tip) { return '<rect class="hit" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="transparent" data-tip="' + esc(tip) + '"/>'; }

/* grouped bar chart; o: {series:[{name,color,vals}], fmtAxis, fmtVal, fmtTip, labels} */
function barChart(W, o) {
  var yrs = years(), n = yrs.length, H = o.h || 220, pl = 44, pr = 10, pt = 22, pb = 30;
  var all = []; o.series.forEach(function (s) { s.vals.forEach(function (v) { if (isNum(v)) all.push(v); }); });
  if (!all.length) return null;
  var lo0 = Math.min(0, Math.min.apply(null, all)), hi0 = Math.max(0, Math.max.apply(null, all)); var sc = nice(lo0 < 0 ? lo0 - (hi0 - lo0) * .12 : 0, hi0 * 1.08, 4);
  var iw = W - pl - pr, ih = H - pt - pb, slot = iw / n, ns = o.series.length;
  var bw = Math.min(ns === 1 ? 34 : 20, (slot * 0.72) / ns);
  var Y = function (v) { return pt + ih - (v - sc.lo) / (sc.hi - sc.lo) * ih; }, X = function (i) { return pl + slot * (i + 0.5); };
  var showLbl = o.labels !== false && (ns === 1 || bw >= 22);
  var g = svgOpen(W, H, o.aria || 'bar chart') + yAxis(sc, W, pl, pr, Y, o.fmtAxis);
  yrs.forEach(function (yy, i) {
    var x0 = X(i) - (bw * ns + 3 * (ns - 1)) / 2;
    o.series.forEach(function (s, j) {
      var v = s.vals[i], x = x0 + j * (bw + 3);
      if (!isNum(v)) { g += txt(x + bw / 2, Y(0) - 5, 'N/A', { fs: 9.5 }); return; }
      var y1 = Y(Math.max(v, 0)), y0 = Y(Math.min(v, 0)), h = Math.max(1.5, y0 - y1);
      g += '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + (s.negColor && v < 0 ? s.negColor : (o.hl && yy === S.year ? s.hlColor || s.color : s.color)) + '" opacity="' + (o.hl && yy !== S.year ? .55 : 1) + '"/>';
      if (showLbl) g += txt(x + bw / 2, v >= 0 ? y1 - 6 : y0 + 13, o.fmtVal(v), { fs: 10.5, fw: 700, fill: '#10232f' });
    });
  });
  g += xLabels(yrs, X, H - 9, slot);
  yrs.forEach(function (yy, i) { g += hit(X(i) - slot / 2, pt - 16, slot, ih + 16, fy(yy) + '\n' + o.series.map(function (s) { return s.name + ': ' + o.fmtTip(s.vals[i]); }).join('\n')); });
  return g + '</svg>';
}
/* line chart; o: {series:[{name,color,vals,dash}], fmtAxis, fmtVal, fmtTip, zeroBase} */
function lineChart(W, o) {
  var yrs = years(), n = yrs.length, H = o.h || 210, pl = 46, pr = 14, pt = 22, pb = 30;
  var all = []; o.series.forEach(function (s) { s.vals.forEach(function (v) { if (isNum(v)) all.push(v); }); });
  if (!all.length) return null;
  var mn = Math.min.apply(null, all), mx = Math.max.apply(null, all);
  var sc = nice(o.zeroBase === false ? mn - (mx - mn) * .15 : Math.min(0, mn), mx + (mx - Math.min(0, mn)) * .12 + (mx === mn ? Math.abs(mx) * .1 + .01 : 0), 4);
  var iw = W - pl - pr, ih = H - pt - pb, slot = iw / n;
  var Y = function (v) { return pt + ih - (v - sc.lo) / (sc.hi - sc.lo) * ih; }, X = function (i) { return pl + slot * (i + 0.5); };
  var g = svgOpen(W, H, o.aria || 'line chart') + yAxis(sc, W, pl, pr, Y, o.fmtAxis);
  var naDone = {}; o.series.forEach(function (s) {
    var d = '', pen = false;
    s.vals.forEach(function (v, i) { if (isNum(v)) { d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1); pen = true; } else pen = false; });
    g += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"' + (s.dash ? ' stroke-dasharray="6 5"' : '') + '/>';
    s.vals.forEach(function (v, i) { if (isNum(v)) g += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="4.2" fill="#fff" stroke="' + s.color + '" stroke-width="2.4"/>'; else if (!naDone[i] && (naDone[i] = 1)) g += txt(X(i), Y(sc.lo < 0 && sc.hi > 0 ? 0 : sc.lo) - 6, 'N/A', { fs: 9.5 }); });
  });
  if (o.series.length === 1 && o.labels !== false) {
    var s0 = o.series[0];
    s0.vals.forEach(function (v, i) { if (isNum(v)) g += txt(X(i), Y(v) - 10, o.fmtVal(v), { fs: 10.5, fw: 700, fill: '#10232f', halo: true }); });
  }
  g += xLabels(yrs, X, H - 9, slot);
  yrs.forEach(function (yy, i) { g += hit(X(i) - slot / 2, pt - 16, slot, ih + 16, fy(yy) + '\n' + o.series.map(function (s) { return s.name + ': ' + o.fmtTip(s.vals[i]); }).join('\n')); });
  return g + '</svg>';
}
/* bars (left axis) + lines (right axis) */
function comboChart(W, o) {
  var yrs = years(), n = yrs.length, H = o.h || 240, pl = 44, pr = 44, pt = 24, pb = 30;
  var bv = o.bar.vals.filter(isNum), lv = []; o.lines.forEach(function (l) { l.vals.forEach(function (v) { if (isNum(v)) lv.push(v); }); });
  if (!bv.length) return null;
  var sl = nice(Math.min(0, Math.min.apply(null, bv)), Math.max.apply(null, bv) * 1.12, 4);
  var lmx = lv.length ? Math.max.apply(null, lv) : 1, lmn = lv.length ? Math.min(0, Math.min.apply(null, lv)) : 0;
  var sr = nice(lmn, lmx / 0.62, 4);
  var iw = W - pl - pr, ih = H - pt - pb, slot = iw / n, bw = Math.min(36, slot * .5);
  var YL = function (v) { return pt + ih - (v - sl.lo) / (sl.hi - sl.lo) * ih; }, YR = function (v) { return pt + ih - (v - sr.lo) / (sr.hi - sr.lo) * ih; }, X = function (i) { return pl + slot * (i + .5); };
  var g = svgOpen(W, H, o.aria || 'chart') + yAxis(sl, W, pl, pr, YL, o.fmtAxisL) + yAxis(sr, W, pl, pr, YR, o.fmtAxisR, true);
  o.bar.vals.forEach(function (v, i) {
    if (!isNum(v)) { g += txt(X(i), YL(0) - 5, 'N/A', { fs: 9.5 }); return; }
    var y1 = YL(Math.max(v, 0)), y0 = YL(Math.min(v, 0));
    g += '<rect x="' + (X(i) - bw / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1.5, y0 - y1).toFixed(1) + '" rx="4" fill="' + o.bar.color + '" opacity="' + (yrs[i] === S.year ? 1 : .78) + '"/>';
    g += txt(X(i), y1 - 7, o.fmtValL(v), { fs: 10.5, fw: 700, fill: '#10232f' });
  });
  o.lines.forEach(function (l) {
    var d = '', pen = false;
    l.vals.forEach(function (v, i) { if (isNum(v)) { d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ',' + YR(v).toFixed(1); pen = true; } else pen = false; });
    g += '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="' + d + '" fill="none" stroke="' + l.color + '" stroke-width="2.8" stroke-linejoin="round"' + (l.dash ? ' stroke-dasharray="6 4"' : '') + '/>';
    l.vals.forEach(function (v, i) { if (isNum(v)) g += '<circle cx="' + X(i).toFixed(1) + '" cy="' + YR(v).toFixed(1) + '" r="4.4" fill="#fff" stroke="' + l.color + '" stroke-width="2.6"/>'; });
  });
  g += xLabels(yrs, X, H - 9, slot);
  yrs.forEach(function (yy, i) {
    g += hit(X(i) - slot / 2, pt - 18, slot, ih + 18, fy(yy) + '\n' + o.bar.name + ': ' + o.fmtTip(o.bar.vals[i]) + '\n' + o.lines.map(function (l) { return l.name + ': ' + o.fmtTip(l.vals[i]); }).join('\n'));
  });
  return g + '</svg>';
}
/* horizontal waterfall – designed for narrow screens */
function shortAmt(v) { if (!isNum(v)) return na(v); var a = Math.abs(v) * 1000, o = a === 0 ? '0' : a >= 1e9 ? (a / 1e9).toFixed(1) + 'bn' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'm' : Math.round(a / 1e3) + 'k'; return (v < 0 ? '\u2212' : '') + o; }
function hWaterfall(W, o) { /* upright column waterfall (name kept for call sites) */
  var items = o.items; if (items.some(function (it) { return !isNum(it.v); })) return null;
  var n = items.length, pl = 6, pr = 6, pt = 22, pb = 36, H = o.h || 250, iw = W - pl - pr, slot = iw / n, bw = Math.min(54, slot * .66);
  var run = 0, bars = items.map(function (it) { var a, b; if (it.k === 't') { a = 0; b = it.v; run = it.v; } else { a = run; b = run + it.v; run = b; } return { it: it, lo: Math.min(a, b), hi: Math.max(a, b), end: b }; });
  var mn = Math.min(0, Math.min.apply(null, bars.map(function (b) { return b.lo; }))), mx = Math.max(0, Math.max.apply(null, bars.map(function (b) { return b.hi; })));
  if (mx <= mn) mx = mn + 1;
  var negPad = mn < 0 ? 16 : 0, ih = H - pt - pb - negPad;
  var Y = function (v) { return pt + (mx - v) / (mx - mn) * ih; }, X = function (i) { return pl + slot * (i + .5); };
  var short = o.short || o.fmt;
  var words = 1; items.forEach(function (it) { (it.ln || it.l.split(' ')).forEach(function (w) { words = Math.max(words, w.length); }); });
  var fs = Math.max(8.4, Math.min(11, (slot - 3) / (words * .56))), vfs = Math.max(8.4, Math.min(11, (slot - 2) / (6 * .58)));
  var g = svgOpen(W, H, o.aria || 'waterfall') + '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '" stroke="#9fb0b7"/>';
  bars.forEach(function (b, i) {
    var it = b.it, x = X(i), col = it.k === 't' ? (it.c || C.navy) : (it.c || (it.v >= 0 ? C.green : C.red));
    var y1 = Y(b.hi), y0 = Y(b.lo), h = Math.max(2, y0 - y1);
    g += '<rect x="' + (x - bw / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + col + '"/>';
    if (i < n - 1) { var ly = Y(b.end); g += '<line x1="' + (x + bw / 2).toFixed(1) + '" x2="' + (X(i + 1) - bw / 2).toFixed(1) + '" y1="' + ly.toFixed(1) + '" y2="' + ly.toFixed(1) + '" stroke="#9fb0b7" stroke-dasharray="2 2"/>'; }
    var below = it.k === 't' ? it.v < 0 : false, lbl = (it.k === 'd' && it.v > 0 ? '+' : '') + short(it.v);
    g += txt(x, below ? y0 + vfs + 3 : y1 - 5, lbl, { fs: vfs, fw: 700, fill: it.k === 'd' ? (it.v >= 0 ? C.green : C.red) : '#10232f' });
    var lines = it.ln || (function (l) { var p = l.split(' '); if (p.length < 2) return [l]; var best = 1, bd = 1e9; for (var k = 1; k < p.length; k++) { var d = Math.abs(p.slice(0, k).join(' ').length - p.slice(k).join(' ').length); if (d < bd) { bd = d; best = k; } } return [p.slice(0, best).join(' '), p.slice(best).join(' ')]; })(it.l);
    if (lines.length === 2 && (lines[0] + ' ' + lines[1]).length * fs * .56 < slot - 4) lines = [lines[0] + ' ' + lines[1]];
    lines.forEach(function (ln, j) { g += txt(x, H - pb + 14 + j * (fs + 2), ln, { fs: fs, fw: it.k === 't' ? 700 : 600, fill: '#33464f' }); });
    g += hit(x - slot / 2, 0, slot, H, it.l + ': ' + (it.k === 'd' && it.v > 0 ? '+' : '') + o.fmt(it.v));
  });
  return g + '</svg>';
}
function donut(size, segs, center, sub) {
  var r = size / 2 - 14, c = size / 2, tot = segs.reduce(function (a, s) { return a + Math.max(0, s.v); }, 0), acc = 0;
  var g = svgOpen(size, size, 'composition');
  segs.forEach(function (s) {
    var len = Math.max(0, s.v) / tot * 100;
    g += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + s.c + '" stroke-width="22" pathLength="100" stroke-dasharray="' + Math.max(0, len - .5).toFixed(2) + ' ' + (100 - len + .5).toFixed(2) + '" stroke-dashoffset="' + (-acc).toFixed(2) + '" transform="rotate(-90 ' + c + ' ' + c + ')" data-tip="' + esc(s.n + ': ' + s.t) + '"/>';
    acc += len;
  });
  return g + txt(c, c + 3, center, { fs: Math.round(size * .115), fw: 800, fill: '#10232f' }) + txt(c, c + 19, sub, { fs: 10.5 }) + '</svg>';
}
/* assets vs liabilities+equity per year */
function bsChart(W, o) {
  var yrs = years(), n = yrs.length, H = 240, pl = 44, pr = 10, pt = 16, pb = 30;
  var mx = Math.max.apply(null, o.ta.filter(isNum).concat([1])); var sc = nice(0, mx * 1.05, 4);
  var iw = W - pl - pr, ih = H - pt - pb, slot = iw / n, bw = Math.min(24, slot * .34);
  var Y = function (v) { return pt + ih - (v - sc.lo) / (sc.hi - sc.lo) * ih; }, X = function (i) { return pl + slot * (i + .5); };
  var g = svgOpen(W, H, 'assets liabilities and equity') + yAxis(sc, W, pl, pr, Y, o.fmtAxis);
  yrs.forEach(function (yy, i) {
    var a = o.ta[i], l = o.tl[i], e = o.te[i];
    if (!isNum(a) || !isNum(l) || !isNum(e)) { g += txt(X(i), Y(0) - 5, 'N/A', { fs: 9.5 }); return; }
    var x1 = X(i) - bw - 2, x2 = X(i) + 2;
    g += '<rect x="' + x1.toFixed(1) + '" y="' + Y(a).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (Y(0) - Y(a)).toFixed(1) + '" rx="3" fill="' + C.blue + '"/>';
    g += '<rect x="' + x2.toFixed(1) + '" y="' + Y(l).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (Y(0) - Y(l)).toFixed(1) + '" fill="' + C.purple + '"/>';
    g += '<rect x="' + x2.toFixed(1) + '" y="' + Y(l + e).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, Y(l) - Y(l + e)).toFixed(1) + '" rx="3" fill="' + C.indigo + '"/>';
  });
  g += xLabels(yrs, X, H - 9, slot);
  yrs.forEach(function (yy, i) { g += hit(X(i) - slot / 2, pt, slot, ih, fy(yy) + '\nTotal assets: ' + o.fmt(o.ta[i]) + '\nTotal liabilities: ' + o.fmt(o.tl[i]) + '\nTotal equity: ' + o.fmt(o.te[i])); });
  return g + '</svg>';
}

/* ---------------- UI helpers ---------------- */
function icon(id, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }
function pill(key, label, value, opts) {
  return '<label class="pill"><div class="pk">' + esc(label) + '</div><div class="pv">' + esc(value) + '</div>' + icon('down') +
    '<select data-f="' + key + '" aria-label="' + esc(label) + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[2] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
}
var ENT_ALL = [];
function span() { var y = years(); return fy(y[0]) + '\u2013' + fy(y[y.length - 1]); }
function entLabel(id, reView) { return id === 'GRP' ? (reView ? 'Group & ' + ent('HOLD').name : 'Group') : ent(id).name; }
function entityPill(label, reView) { return pill('ent', label || 'Entity', entLabel(S.ent, reView), ENT_ALL.map(function (id) { return [id, entLabel(id, reView), id === S.ent]; })); }
function yearPill(label) { return pill('year', label || 'Period', fy(S.year), years().slice().reverse().map(function (y) { return [String(y), fy(y), y === S.year]; })); }
function card(title, subt, unit, body, cls) { return '<section class="card ' + (cls || '') + '"><div class="ch"><div style="min-width:0"><div class="ct">' + esc(title) + '</div>' + (subt ? '<div class="cs">' + esc(subt) + '</div>' : '') + '</div>' + (unit ? '<span class="unit">' + esc(unit) + '</span>' : '') + '</div>' + body + '</section>'; }
function chart(key, fn) { S.charts[key] = fn; return '<div class="chart" data-chart="' + key + '"></div>'; }
function legend(items) { return '<div class="legend">' + items.map(function (it) { return '<span class="lg"><i class="' + (it.line ? 'ln' : '') + '" style="background:' + it.c + '"></i>' + esc(it.n) + '</span>'; }).join('') + '</div>'; }
function kpi(label, value, d, color, cls) {
  return '<div class="kpi ' + (cls || '') + '" data-def="' + esc(label) + '" role="button" tabindex="0" style="--kc:' + color + '"><div class="kl">' + esc(label) + icon('info', 'kinfo') + '</div><div class="kv fit">' + esc(value) + '</div><div class="kd ' + (d && d.c || '') + '">' + esc(d ? d.t : '\u00a0') + '</div></div>';
}
function tile(ic, label, value, color, bg) { return '<div class="tile" data-def="' + esc(label) + '" style="background:' + bg + '"><span class="tic" style="background:' + color + '">' + icon(ic) + '</span><div class="lab">' + esc(label) + '</div><div class="num fit">' + esc(value) + '</div></div>'; }
function prevK(e, y) { return F(e, y - 1) ? K(e, y - 1) : null; }
function kd(e, f, kind) { var k = K(e, S.year), p = prevK(e, S.year); S._e = e; S._cur = ccy(e); return delta(k[f], p ? p[f] : null, kind, S.year); }
function moneyFmts(cur, vals) {
  var u = unitFor(vals);
  return { u: u, axis: function (v) { return axisNum(v, u); }, val: function (v) { return lblNum(v, u); }, tip: function (v) { return money(v, cur); }, label: unitLabel(cur, u) };
}

/* ---------------- screens ---------------- */
var V = {};
V.home = function () {
  var e = S.ent, y = S.year, k = K(e, y), p = prevK(e, y), cur = ccy(e), h = new Date().getHours();
  var hi = h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
  var chip = function (f) { S._e = e; S._cur = cur; var d = delta(k[f], p ? p[f] : null, 'money', y); if (!d.c) return '<span class="chip na">' + esc(d.t) + '</span>'; return '<span class="chip ' + d.c + '">' + icon(d.c === 'up' ? 'up' : 'down') + esc(d.t.replace(/^[\u25b2\u25bc] /, '')) + '</span>'; };
  var rev = series(e, 'rev'), np = series(e, 'np'), mf = moneyFmts(cur, rev.concat(np));
  var main = isNum(rev.filter(isNum)[0]) ?
    chart('homeTrend', function (W) { return comboChart(W, { bar: { name: 'Revenue', color: C.blue, vals: rev }, lines: [{ name: 'Net profit', color: C.purple, vals: np }], fmtAxisL: mf.axis, fmtAxisR: mf.axis, fmtValL: mf.val, fmtTip: mf.tip, aria: 'Revenue and net profit ' + span() + '' }); }) + legend([{ n: 'Revenue (left axis)', c: C.blue }, { n: 'Net profit (right axis)', c: C.purple, line: true }])
    : chart('homeTrend', function (W) { return barChart(W, { series: [{ name: 'Net profit', color: C.purple, vals: np }], fmtAxis: mf.axis, fmtVal: mf.val, fmtTip: mf.tip }); });
  return '<div class="hero"><div class="htop"><div class="brand"><img src="./icons/mark-96.png" alt="" width="34" height="34"><div><div class="bw">EXECUTIVE</div><div class="bs">PORTAL</div></div></div>' +
    '<div class="hact"><button class="hbtn" type="button" data-act="filters" aria-label="Filters">' + icon('filter') + '</button></div></div>' +
    '<div class="hello">' + hi + ',<br>Welcome back!</div><div class="asat">Annual accounts \u00b7 ' + fy(y) + ' \u00b7 ' + esc(entLabel(e)) + '</div>' +
    '<div class="filters">' + entityPill('View') + yearPill('Period') + '</div></div>' +
    '<section class="card hl"><div class="ch"><div class="ct" style="text-transform:uppercase;letter-spacing:.06em;font-size:12.5px">Key Highlights \u00b7 ' + esc(entLabel(e)) + '</div><span class="unit" style="background:#e8f0ff;color:#1e5ccf">Currency: ' + cur + '</span></div>' +
    '<div class="hk"><div class="big"><div class="lab">Revenue</div><div class="num fit">' + money(k.rev, cur) + '</div>' + chip('rev') + '</div>' +
    '<div class="big"><div class="lab">Net profit</div><div class="num fit">' + money(k.np, cur) + '</div>' + chip('np') + '</div></div>' +
    '<div class="tiles">' + tile('cash', 'Total cash', money(k.cash, cur), C.green, '#e3f5ee') + tile('layers', 'Total equity', money(k.te, cur), C.purple, '#efeaff') + tile('performance', 'Net margin', pct(k.npm), C.blue, '#e8f0ff') + '</div></section>' +
    '<div style="margin-top:var(--gap)">' + card('Revenue and Net Profit', 'Historical trend ' + span() + '', mf.label, main) + '</div>' ;
};
function buCard(y) {
  var g = F('GRP', y); if (!g) return '';
  var items = [], sum = 0;
  (S.d.featuredUnits || []).forEach(function (u) {
    var r = F(u, y), fx = S.d.fxRates && S.d.fxRates[ccy(u)] && S.d.fxRates[ccy(u)][String(y)];
    if (!r || !isNum(r.pat) || !fx) return;
    var v = Math.round(r.pat / fx.avg); sum += v; items.push({ l: ent(u).name, v: v, k: 'd' });
  });
  items.push({ l: 'Others', v: g.pat - sum, k: 'd' });
  items.push({ l: 'Group net profit', ln: ['Group', 'net profit'], v: g.pat, k: 't', c: C.purple });
  return card('Net Profit by Business Unit', fy(y) + ' \u00b7 GBP at average rates \u00b7 Others balances to Group', '\u00a3', chart('pBu', function (W) { return hWaterfall(W, { fmt: function (v) { return money(v, 'GBP'); }, short: shortAmt, aria: 'Net profit by business unit', items: items }); }), 'full');
}
V.performance = function () {
  var e = S.ent, y = S.year, k = K(e, y), cur = ccy(e), c = F(e, y);
  var rev = series(e, 'rev'), gp = series(e, 'gp'), np = series(e, 'np'), mf = moneyFmts(cur, rev.concat(gp, np));
  var hasRev = rev.some(isNum);
  var trend = hasRev ? chart('pTrend', function (W) { return comboChart(W, { bar: { name: 'Revenue', color: C.blue, vals: rev }, lines: [{ name: 'Gross profit', color: C.teal, vals: gp }, { name: 'Net profit', color: C.purple, vals: np }], fmtAxisL: mf.axis, fmtAxisR: mf.axis, fmtValL: mf.val, fmtTip: mf.tip, aria: 'Revenue and profit ' + span() + '' }); }) +
      legend([{ n: 'Revenue (left axis)', c: C.blue }, { n: 'Gross profit (right)', c: C.teal, line: true }, { n: 'Net profit (right)', c: C.purple, line: true }])
    : chart('pTrend', function (W) { return barChart(W, { series: [{ name: 'Net profit', color: C.purple, vals: np }], fmtAxis: mf.axis, fmtVal: mf.val, fmtTip: mf.tip }); }) + legend([{ n: 'Net profit', c: C.purple }]);
  var gpm = series(e, 'gpm'), npm = series(e, 'npm');
  var margins = chart('pMargin', function (W) { return lineChart(W, { series: [{ name: 'Gross profit margin', color: C.teal, vals: gpm }, { name: 'Net profit margin', color: C.purple, vals: npm }], fmtAxis: function (v) { return (v * 100).toFixed(0) + '%'; }, fmtTip: function (v) { return pct(v); }, aria: 'Margin trends' }); }) + legend([{ n: 'Gross profit margin', c: C.teal, line: true }, { n: 'Net profit margin', c: C.purple, line: true }]);
  var wf = chart('pWf', function (W) {
    return hWaterfall(W, { fmt: function (v) { return money(v, cur); }, short: shortAmt, aria: 'Profitability waterfall', items: [
      { l: 'Revenue', v: c.revenue, k: 't', c: C.blue }, { l: 'Direct costs', v: c.directCosts, k: 'd' }, { l: 'Gross profit', v: c.grossProfit, k: 't', c: C.teal },
      { l: 'Admin & general', ln: ['Admin &', 'general'], v: c.adminExpenses, k: 'd' }, { l: 'Other income', v: c.otherIncome, k: 'd' }, { l: 'Net finance', v: c.financeNet, k: 'd' }, { l: 'Income tax', v: c.tax, k: 'd' }, { l: 'Net profit', v: c.pat, k: 't', c: C.purple }] });
  });
  return '<div class="filters">' + entityPill() + yearPill() + '</div>' +
    '<div class="kpis">' + kpi('Revenue', money(k.rev, cur), kd(e, 'rev', 'money'), C.blue, 'wide') + kpi('Gross profit', money(k.gp, cur), kd(e, 'gp', 'money'), C.teal) + kpi('Net profit', money(k.np, cur), kd(e, 'np', 'money'), C.purple) +
    kpi('Gross profit margin', pct(k.gpm), kd(e, 'gpm', 'ratio'), C.teal) + kpi('Net profit margin', pct(k.npm), kd(e, 'npm', 'ratio'), C.purple) + '</div>' +
    '<div class="dg">' + card('Historical Revenue and Profit', span(), mf.label, trend, 'full') + (e === 'GRP' ? buCard(y) : '') + card('Margin Trends', 'Gross and net profit margin', '%', margins) +
    card('Profitability Waterfall', fy(y) + ' \u00b7 revenue to net profit', cur === 'GBP' ? '£' : cur, wf) + '</div>';
};
V.cash = function () {
  var e = S.ent, y = S.year, k = K(e, y), cur = ccy(e);
  var tc = series(e, 'cash'), mf = moneyFmts(cur, tc);
  var op = series(e, 'op'), iv = series(e, 'inv'), fn = series(e, 'fin'), mf2 = moneyFmts(cur, op.concat(iv, fn));
  var comp, compSub;
  if (e === 'GRP') {
    var parts = S.d.groupCashByUnit[String(y)], cols = { BUA: C.blue, BUB: C.gold, BUC: C.red, BUD: C.teal, OTH: C.grey };
    var segs = parts.map(function (p) { return { n: S.d.unitNames[p.id], v: p.v, c: cols[p.id], t: money(p.v, 'GBP') + ' (' + Math.round(p.v / k.cash * 100) + '%)' }; });
    compSub = 'By business unit \u00b7 ' + fy(y);
    comp = '<div class="donutwrap">' + chart('cDon', function () { return donut(150, segs, money(k.cash, cur), 'Total cash'); }) + '<div class="dl">' + segs.map(function (s) { return '<div class="dli"><i style="background:' + s.c + '"></i><b>' + esc(s.n) + '</b><span>' + esc(s.t) + '</span></div>'; }).join('') + '</div></div>';
  } else {
    var segs2 = [{ n: 'Cash and cash equivalents', v: k.cce, c: C.green }, { n: 'Eligible deposits', v: k.dep, c: C.teal }].map(function (s) { s.t = money(s.v, cur) + (isNum(k.cash) && k.cash > 0 ? ' (' + Math.round(s.v / k.cash * 100) + '%)' : ''); return s; });
    compSub = 'Cash and deposits \u00b7 ' + fy(y);
    comp = '<div class="donutwrap">' + chart('cDon', function () { return donut(150, segs2, money(k.cash, cur), 'Total cash'); }) + '<div class="dl">' + segs2.map(function (s) { return '<div class="dli"><i style="background:' + s.c + '"></i><b>' + esc(s.n) + '</b><span>' + esc(s.t) + '</span></div>'; }).join('') + '</div></div>';
  }
  var flows = chart('cFlow', function (W) { return barChart(W, { series: [{ name: 'Operating', color: C.green, vals: op }, { name: 'Investing', color: C.orange, vals: iv }, { name: 'Financing', color: C.purple, vals: fn }], fmtAxis: mf2.axis, fmtVal: mf2.val, fmtTip: mf2.tip, labels: false, aria: 'Historical cash flows' }); });
  return '<div class="filters">' + entityPill() + yearPill('As at') + '</div>' +
    '<div class="kpis k6">' + kpi('Total cash', money(k.cash, cur), kd(e, 'cash', 'money'), C.green, 'wide') + kpi('YoY cash growth', pct(k.cashYoY), { t: 'Year-end to year-end', c: '' }, C.green) + kpi('Cash movement', money(k.cashMove, cur), { t: 'Change in total cash', c: '' }, C.green) +
    kpi('Operating cash flow', money(k.op, cur), kd(e, 'op', 'money'), C.green) + kpi('Investing cash flow', money(k.inv, cur), kd(e, 'inv', 'money'), C.orange) + kpi('Financing cash flow', money(k.fin, cur), kd(e, 'fin', 'money'), C.purple) + '</div>' +
    '<div class="dg">' + card('Historical Total Cash', 'Year-end balance \u00b7 ' + span() + '', mf.label, chart('cTrend', function (W) { return barChart(W, { series: [{ name: 'Total cash', color: C.green, vals: tc }], fmtAxis: mf.axis, fmtVal: mf.val, fmtTip: mf.tip, hl: true, aria: 'Historical total cash' }); })) +
    card('Cash Composition', compSub, e === 'GRP' ? '£' : cur, comp) +
    card('Historical Cash Flows', 'Operating, investing and financing', mf2.label, flows + legend([{ n: 'Operating', c: C.green }, { n: 'Investing', c: C.orange }, { n: 'Financing', c: C.purple }]), 'full') + '</div>';
};
function reSection(e, title, withFlow) {
  var y = S.year, k = K(e, y), cur = ccy(e), re = series(e, 're'), dv = series(e, 'div'), mf = moneyFmts(cur, re), mfd = moneyFmts(cur, dv);
  var ks = kpi('Closing retained earnings', money(k.re, cur), kd(e, 're', 'money'), C.orange, 'wide') + kpi('Annual RE movement', money(k.reMove, cur), { t: 'Opening to closing', c: '' }, C.orange) + kpi('Annual profit', money(k.profit, cur), { t: 'Attributable to owners', c: '' }, C.purple) +
    kpi('Dividends declared', money(k.div, cur), kd(e, 'div', 'money'), C.orange) + kpi('Cumulative dividends', money(k.cumDiv, cur), { t: 'Since ' + fy(years()[0]), c: '' }, C.orange) + kpi('Dividend payout ratio', pct(k.payout), { t: 'Dividends \u00f7 annual profit', c: '' }, C.purple);
  if (e === 'HOLD') ks += kpi('Dividend income', money(k.divInc, cur), kd(e, 'divInc', 'money'), C.green);
  var c = F(e, y);
  var out = '<div class="sec" style="color:' + C.orange + '">' + esc(title) + '</div><div class="kpis ' + (e === 'HOLD' ? 'k4' : 'k6') + '">' + ks + '</div><div class="dg">' +
    card('Retained Earnings Trend', 'Closing balance \u00b7 ' + span() + '', mf.label, chart('reT' + e, function (W) { return barChart(W, { series: [{ name: 'Retained earnings', color: C.orange, vals: re }], fmtAxis: mf.axis, fmtVal: mf.val, fmtTip: mf.tip, hl: true }); })) +
    card('Retained Earnings Reconciliation', fy(y) + ' \u00b7 opening to closing', cur === 'GBP' ? '£' : cur, chart('reW' + e, function (W) { return hWaterfall(W, { fmt: function (v) { return money(v, cur); }, short: shortAmt, aria: 'Retained earnings reconciliation', items: [
      { l: 'Opening RE', v: c.openingRE, k: 't', c: '#8fa3ab' }, { l: 'Annual profit', v: c.patOwners, k: 'd' }, { l: 'Dividends', v: -c.dividendsDeclared, k: 'd' }, { l: 'Reserves & other', ln: ['Reserves', '& other'], v: add(c.reserveTransfer, c.otherREMovements), k: 'd' }, { l: 'Closing RE', v: c.closingRE, k: 't', c: C.orange }] }); })) +
    card('Annual Dividends Declared', '' + span() + '', mfd.label, chart('reD' + e, function (W) { return barChart(W, { series: [{ name: 'Dividends declared', color: '#f2a54a', vals: dv }], fmtAxis: mfd.axis, fmtVal: mfd.val, fmtTip: mfd.tip, hl: true }); }), withFlow ? '' : 'full');
  if (withFlow) out += flowCard();
  return out + '</div>';
}
function flowCard() {
  var inc = series('HOLD', 'divInc'), dec = series('HOLD', 'div'), mf = moneyFmts('GBP', inc.concat(dec));
  return card(ent('HOLD').name + ' Dividend Flow', 'Dividend income received vs dividends declared', mf.label, chart('reFlow', function (W) { return barChart(W, { series: [{ name: 'Dividend income received', color: C.green, vals: inc }, { name: 'Dividends declared', color: C.orange, vals: dec }], fmtAxis: mf.axis, fmtVal: mf.val, fmtTip: mf.tip, aria: 'Holding company dividend flow' }); }) + legend([{ n: 'Dividend income received', c: C.green }, { n: 'Dividends declared', c: C.orange }]));
}
V.dividends = function () {
  var e = S.ent, h = '<div class="filters">' + entityPill('View', true) + yearPill('As at') + '</div>';
  if (e === 'HOLD') return h + reSection('HOLD', ent('HOLD').name, true);
  if (e !== 'GRP') return h + reSection(e, ent(e).name, false);
  h += reSection(e, 'Group', false);
  var ik = K('HOLD', S.year);
  h += '<div class="sec" style="color:' + C.orange + '">' + esc(ent('HOLD').name) + '</div><div class="kpis k4">' + kpi('Closing retained earnings', money(ik.re, 'GBP'), kd('HOLD', 're', 'money'), C.orange) + kpi('Annual profit', money(ik.profit, 'GBP'), kd('HOLD', 'profit', 'money'), C.purple) +
    kpi('Dividend income', money(ik.divInc, 'GBP'), kd('HOLD', 'divInc', 'money'), C.green) + kpi('Dividends declared', money(ik.div, 'GBP'), kd('HOLD', 'div', 'money'), C.orange) + '</div><div class="dg">' + flowCard().replace('class="card "', 'class="card full"') + '</div>';
  return h;
};
V.financials = function () {
  var e = S.ent, y = S.year, k = K(e, y), cur = ccy(e), t = S.fpTab;
  var tabs = [['overview', 'Overview'], ['liquidity', 'Liquidity & leverage'], ['returns', 'Returns'], ['wc', 'Working capital']];
  var h = '<div class="filters">' + entityPill() + yearPill('As at') + '</div><div class="seg" role="tablist">' + tabs.map(function (x) { return '<button type="button" role="tab" aria-selected="' + (x[0] === t) + '" class="' + (x[0] === t ? 'on' : '') + '" data-tab="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  if (t === 'overview') {
    var ta = series(e, 'ta'), tl = series(e, 'tl'), te = series(e, 'te'), mf = moneyFmts(cur, ta);
    var l = isNum(k.tl) && isNum(k.ta) ? k.tl / k.ta : null;
    var cap = isNum(l) ? '<div class="cap"><div style="width:' + (l * 100).toFixed(1) + '%;background:' + C.purple + '">' + (l > .14 ? Math.round(l * 100) + '%' : '') + '</div><div style="width:' + ((1 - l) * 100).toFixed(1) + '%;background:' + C.indigo + '">' + (1 - l > .14 ? Math.round((1 - l) * 100) + '%' : '') + '</div></div>' +
      '<div class="dl" style="margin-top:12px"><div class="dli"><i style="background:' + C.purple + '"></i><b>Total liabilities</b><span>' + money(k.tl, cur) + '</span></div><div class="dli"><i style="background:' + C.indigo + '"></i><b>Total equity</b><span>' + money(k.te, cur) + '</span></div><div class="dli"><i style="background:' + C.blue + '"></i><b>Total assets</b><span>' + money(k.ta, cur) + '</span></div></div>' : '<div class="empty">Not available</div>';
    return h + '<div class="kpis k4">' + kpi('Total assets', money(k.ta, cur), kd(e, 'ta', 'money'), C.blue, 'wide') + kpi('Total liabilities', money(k.tl, cur), kd(e, 'tl', 'money'), C.purple) + kpi('Total equity', money(k.te, cur), kd(e, 'te', 'money'), C.indigo) + kpi('Equity ratio', pct(k.eqr), kd(e, 'eqr', 'ratio'), C.indigo, '') + '</div>' +
      '<div class="dg">' + card('Assets, Liabilities and Equity', '' + span() + '', mf.label, chart('fBs', function (W) { return bsChart(W, { ta: ta, tl: tl, te: te, fmtAxis: mf.axis, fmt: mf.tip }); }) + legend([{ n: 'Total assets', c: C.blue }, { n: 'Total liabilities', c: C.purple }, { n: 'Total equity', c: C.indigo }])) +
      card('Capital Structure', fy(y) + ' \u00b7 share of total assets', '%', cap) + '</div>';
  }
  if (t === 'liquidity') {
    var crs = series(e, 'cr'), les = series(e, 'l2e'), nwc = series(e, 'nwc'), mfn = moneyFmts(cur, nwc);
    var xf = function (v) { return v.toFixed(1) + 'x'; };
    return h + '<div class="kpis k4">' + kpi('Liabilities-to-equity', xx(k.l2e), kd(e, 'l2e', 'x'), C.purple) + kpi('Equity ratio', pct(k.eqr), kd(e, 'eqr', 'ratio'), C.indigo) + kpi('Current ratio', xx(k.cr), kd(e, 'cr', 'x'), C.green) + kpi('Net working capital', money(k.nwc, cur), kd(e, 'nwc', 'money'), C.blue) + '</div>' +
      '<div class="dg">' + card('Liquidity Trend', 'Current ratio \u00b7 ' + span() + '', 'x', chart('fCr', function (W) { return lineChart(W, { series: [{ name: 'Current ratio', color: C.green, vals: crs }], fmtAxis: xf, fmtVal: function (v) { return v.toFixed(2) + 'x'; }, fmtTip: xx, h: 190 }); })) +
      card('Leverage Trend', 'Liabilities-to-equity \u00b7 ' + span() + '', 'x', chart('fLe', function (W) { return lineChart(W, { series: [{ name: 'Liabilities-to-equity', color: C.purple, vals: les }], fmtAxis: xf, fmtVal: function (v) { return v.toFixed(2) + 'x'; }, fmtTip: xx, h: 190 }); })) +
      card('Net Working Capital', 'Current assets less current liabilities', mfn.label, chart('fNwc', function (W) { return barChart(W, { series: [{ name: 'Net working capital', color: C.blue, vals: nwc }], fmtAxis: mfn.axis, fmtVal: mfn.val, fmtTip: mfn.tip, hl: true }); }), 'full') + '</div>';
  }
  if (t === 'returns') {
    var roa = series(e, 'roa'), roe = series(e, 'roe');
    return h + '<div class="kpis k4">' + kpi('Return on assets (ROA)', pct(k.roa), kd(e, 'roa', 'ratio'), C.blue) + kpi('Return on equity (ROE)', pct(k.roe), kd(e, 'roe', 'ratio'), C.purple) + '</div>' +
      '<div class="dg">' + card('ROA and ROE Trends', '' + span() + '', '%', chart('fRet', function (W) { return lineChart(W, { series: [{ name: 'ROA', color: C.blue, vals: roa }, { name: 'ROE', color: C.purple, vals: roe }], fmtAxis: function (v) { return (v * 100).toFixed(0) + '%'; }, fmtTip: function (v) { return pct(v); }, aria: 'ROA and ROE' }); }) + legend([{ n: 'ROA', c: C.blue, line: true }, { n: 'ROE', c: C.purple, line: true }]), 'full') + '</div>';
  }
  var ser = { wip: series(e, 'wip'), ar: series(e, 'ar'), dso: series(e, 'dso'), dio: series(e, 'dio'), dpo: series(e, 'dpo'), ccc: series(e, 'ccc') };
  var df = function (v) { return Math.round(v) + 'd'; };
  var bd = (isNum(k.dso) && isNum(k.dio) && isNum(k.dpo)) ? chart('fCcc', function (W) { return hWaterfall(W, { fmt: function (v) { return Math.round(v) + ' days'; }, short: function (v) { return Math.round(v) + 'd'; }, h: 220, aria: 'Cash conversion cycle', items: [{ l: 'DSO', v: k.dso, k: 'd' }, { l: 'DIO', v: k.dio, k: 'd' }, { l: 'DPO', v: -k.dpo, k: 'd' }, { l: 'CCC', v: k.ccc, k: 't', c: C.purple }] }); })
    : '<div class="empty">Not available for ' + fy(y) + '</div>';
  return h + '<div class="kpis k6">' + kpi('WIP days', dd(k.wip), kd(e, 'wip', 'days'), C.blue) + kpi('AR days', dd(k.ar), kd(e, 'ar', 'days'), C.blue) + kpi('DSO', dd(k.dso), kd(e, 'dso', 'days'), C.purple) +
    kpi('DIO', dd(k.dio), kd(e, 'dio', 'days'), C.orange) + kpi('DPO', dd(k.dpo), kd(e, 'dpo', 'days'), C.green) + kpi('Cash conversion cycle', dd(k.ccc), kd(e, 'ccc', 'days'), C.purple) + '</div>' +
    '<div class="dg">' + card('Working-Capital Trends', 'Days \u00b7 ' + span() + '', 'days', chart('fWc', function (W) { return lineChart(W, { series: [{ name: 'DSO', color: C.purple, vals: ser.dso }, { name: 'DIO', color: C.orange, vals: ser.dio }, { name: 'DPO', color: C.green, vals: ser.dpo }, { name: 'CCC', color: C.navy, vals: ser.ccc, dash: true }], fmtAxis: df, fmtTip: dd, aria: 'Working capital days' }); }) + legend([{ n: 'DSO', c: C.purple, line: true }, { n: 'DIO', c: C.orange, line: true }, { n: 'DPO', c: C.green, line: true }, { n: 'CCC', c: C.navy, line: true }])) +
    card('Cash Conversion Cycle', fy(y) + ' \u00b7 DSO + DIO \u2212 DPO', 'days', bd) +
    card('Receivable Days', 'WIP days and AR days', 'days', chart('fRd', function (W) { return lineChart(W, { series: [{ name: 'WIP days', color: C.teal, vals: ser.wip }, { name: 'AR days', color: C.blue, vals: ser.ar }], fmtAxis: df, fmtTip: dd }); }) + legend([{ n: 'WIP days', c: C.teal, line: true }, { n: 'AR days', c: C.blue, line: true }]), 'full') + '</div>';
};
V.account = function () {
  var a = S.d.accounts.filter(function (x) { return x.id === S.acc; })[0] || S.d.accounts[0], y = S.year, r = a.years[String(y)], cur = a.ccy;
  var cum = 0; years().forEach(function (yy) { if (yy <= y) cum += a.years[String(yy)].dividends; });
  var bal = years().map(function (yy) { return a.years[String(yy)].closing / 1000; }), mf = moneyFmts(cur, bal);
  var types = { all: 'All', div: 'Dividends', pay: 'Payments', con: 'Contributions', oth: 'Other' };
  var tnames = { div: 'Dividend credited', pay: 'Payment received', con: 'Contribution received', oth: 'Other movement' };
  var tx = a.transactions.filter(function (t) { return (S.txType === 'all' || t.type === S.txType) && (S.txYear === 'all' || t.date.slice(0, 4) === S.txYear); });
  var NY = String(S.d.meta.latestYear + 1), ylist = years().map(String).concat([NY]);
  var rows = tx.slice(0, S.txShow).map(function (t) { return '<div class="tx"><div><div class="d">' + esc(dateFmt(t.date)) + '</div><div class="t">' + esc(tnames[t.type]) + '</div></div><div class="a ' + (t.amount >= 0 ? 'pos' : 'neg') + '">' + esc(fullUnits(t.amount, cur)) + '</div><div class="b">Balance ' + esc(fullUnits(Math.abs(t.balance), cur)) + ' ' + dirShort(t.balance) + '</div></div>'; }).join('') || '<div class="empty">No transactions for this selection</div>';
  var acctPill = pill('acc', 'Account', a.name, S.d.accounts.filter(function (x) { return x.id === a.id; }).map(function (x) { return [x.id, x.name, true]; }));
  var M = function (v) { return unitsMoney(v, cur); }, MA = function (v) { return isNum(v) ? unitsMoney(Math.abs(v), cur) : na(v); };
  var balTip = function (v) { return isNum(v) ? money(Math.abs(v), cur) + ' ' + dirShort(v) : na(v); };
  var vb = a.verifiedBalance;
  var head = '<div class="kpi wide" data-def="Current account balance" style="--kc:' + C.navy + '"><div class="kl">Current account balance' + icon('info', 'kinfo') + '</div><div class="kv fit">' + esc(MA(vb)) + '</div><div class="kbadge">' + dirBadge(vb) + '<span class="kd">Latest verified \u00b7 ' + esc(dateFmt(a.verifiedDate)) + '</span></div></div>';
  return '<div class="filters">' + acctPill + yearPill('Period') + '</div>' +
    '<div class="kpis k8">' + head +
    kpi('Opening balance', MA(r.opening), { t: (r.opening ? (r.opening > 0 ? 'Due to you' : 'Due from you') + ' \u00b7 ' : '') + '1 Jan ' + y, c: r.opening < 0 ? 'owe-from' : '' }, '#8fa3ab') + kpi('Dividends credited', M(r.dividends), { t: fy(y), c: '' }, C.orange) + kpi('Payments received', M(r.payments), { t: fy(y), c: '' }, C.red) +
    kpi('Contributions received', M(r.contributions), { t: fy(y), c: '' }, C.green) + kpi('Other net movements', M(r.other), { t: fy(y), c: '' }, C.grey) + kpi('Closing balance', MA(r.closing), { t: (r.closing ? (r.closing > 0 ? 'Due to you' : 'Due from you') + ' \u00b7 ' : '') + '31 Dec ' + y, c: r.closing < 0 ? 'owe-from' : '' }, C.navy) + kpi('Cumulative dividends', M(cum), { t: 'Since ' + fy(years()[0]), c: '' }, C.orange) + '</div>' +
    '<div class="dg">' + card('Account Balance Trend', 'Year-end balance \u00b7 ' + span() + '', mf.label, chart('aBal', function (W) { return barChart(W, { series: [{ name: 'Closing balance', color: C.navy, hlColor: C.blue, negColor: '#b26a00', vals: bal }], fmtAxis: mf.axis, fmtVal: mf.val, fmtTip: balTip, hl: true }); }) + legend([{ n: 'Due to you (above zero)', c: C.navy }, { n: 'Due from you (below zero)', c: '#b26a00' }])) +
    card('Account Reconciliation', fy(y) + ' \u00b7 + due to you, \u2212 due from you', cur === 'GBP' ? '£' : cur, chart('aWf', function (W) { return hWaterfall(W, { fmt: M, short: function (v) { return shortAmt(v / 1000); }, aria: 'Account reconciliation', items: [{ l: 'Opening balance', v: r.opening, k: 't', c: '#8fa3ab' }, { l: 'Dividends credited', v: r.dividends, k: 'd' }, { l: 'Payments received', v: r.payments, k: 'd' }, { l: 'Contributions', ln: ['Contri-', 'butions'], v: r.contributions, k: 'd' }, { l: 'Other movements', v: r.other, k: 'd' }, { l: 'Closing balance', v: r.closing, k: 't', c: C.navy }] }); })) +
    '<section class="card full"><div class="ch"><div><div class="ct">Transaction History</div><div class="cs">' + tx.length + ' transaction' + (tx.length === 1 ? '' : 's') + '</div></div><button type="button" class="btn ghost" data-act="statement">' + icon('download') + 'Statement</button></div>' +
    '<div class="chips" role="group" aria-label="Transaction type">' + Object.keys(types).map(function (k2) { return '<button type="button" data-tx="' + k2 + '" class="' + (S.txType === k2 ? 'on' : '') + '">' + types[k2] + '</button>'; }).join('') + '</div>' +
    '<div class="filters" style="grid-template-columns:minmax(0,1fr)">' + pill('txy', 'Transaction period', S.txYear === 'all' ? 'All periods' : (S.txYear === NY ? NY + ' to date' : fy(S.txYear)), [['all', 'All periods', S.txYear === 'all']].concat(ylist.slice().reverse().map(function (yy) { return [yy, yy === NY ? NY + ' to date' : fy(yy), yy === S.txYear]; }))) + '</div>' +
    '<div class="txs">' + rows + '</div>' + (tx.length > S.txShow ? '<button type="button" class="btn ghost more" data-act="moretx">Show more</button>' : '') + '</section></div>';
};

/* ---------------- shell / routing ---------------- */
function dateFmt(s) { var p = s.split('-'); return +p[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1] + ' ' + p[0]; }
function ts(s) { var d = new Date(s); if (isNaN(d)) return ''; return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear() + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function footer() {
  var m = S.d.meta, src = S.route === 'account' ? 'Source: shareholder account records \u00b7 balance verified to ' + dateFmt((curAcc() || {}).verifiedDate || '') : 'Source: ' + (m.source || 'Issued annual accounts') + ' ' + span();
  return '<div class="foot"><span>' + esc(src) + ' \u00b7 Refreshed ' + esc(ts(m.refreshedAt)) + '</span><button type="button" class="syn" data-act="filters" title="Change preview">Test build \u00b7 viewing as ' + esc(roleName(S.role)) + '</button></div>';
}
function roleName(r) { if (r === 'exec') return 'Executive'; var a = S.d.accounts.filter(function (x) { return x.id === r; })[0]; return a ? a.name : 'Executive'; }
function curAcc() { return S.d.accounts.filter(function (x) { return x.id === S.acc; })[0]; }
function chrome() {
  var sc = SCREENS[S.route];
  document.body.className = 'r-' + S.route + ' role-' + (S.role === 'exec' ? 'exec' : 'sh');
  document.documentElement.style.setProperty('--accent', sc.color);
  var tm = $('meta[name=theme-color]'); if (tm) tm.setAttribute('content', sc.color);
  $('#title').textContent = sc.title;
  document.title = sc.title + ' \u00b7 Executive Portal';
  $$('[data-route]').forEach(function (a) {
    var r = a.getAttribute('data-route'), on = r === S.route, c = SCREENS[r];
    a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    a.style.setProperty('--tabc', c.tab || c.color); a.style.setProperty('--snc', c.tab || c.color);
  });
}
function render() {
  S.charts = {}; hideTip();
  chrome();
  var v = $('#view'), html;
  try { html = V[S.route](); }
  catch (err) { console.warn(err); html = '<div class="fail"><h2>This view could not be displayed</h2><p>Please choose another selection or reload.</p><a class="btn" href="#home">Go to Home</a></div>'; }
  html += footer(); v.innerHTML = html; v.classList.remove('fade'); void v.offsetWidth; v.classList.add('fade');
  draw();
}
function draw() {
  $$('[data-chart]').forEach(function (el) {
    var fn = S.charts[el.getAttribute('data-chart')]; if (!fn) return;
    try { var w = Math.max(220, Math.floor(el.getBoundingClientRect().width)); var s = fn(w); el.innerHTML = s || '<div class="empty">Not available for this entity</div>'; }
    catch (err) { console.warn(err); el.innerHTML = '<div class="card-err">Chart unavailable</div>'; }
  });
  fit();
}
function fit() {
  $$('.fit').forEach(function (el) { el.style.fontSize = ''; var fs = parseFloat(getComputedStyle(el).fontSize), g = 0; while (el.scrollWidth > el.clientWidth + .5 && fs > 12 && g++ < 20) { fs -= 1; el.style.fontSize = fs + 'px'; } });
}
function route() { var h = (location.hash || '').replace('#', ''); return SCREENS[h] ? h : 'home'; }
function go() { S.route = route(); if (S.route === 'account' && S.role === 'exec') { location.replace('#home'); return; } render(); window.scrollTo(0, 0); }
function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(function () { el.classList.remove('show'); }, 2400); }
function openSheet(html) { var s = $('#sheet'); s.innerHTML = '<div class="grab"></div>' + html; s.hidden = false; $('#sheetBg').hidden = false; var b = s.querySelector('button'); if (b) b.focus(); }
function closeSheet() { $('#sheet').hidden = true; $('#sheetBg').hidden = true; }
var DEF = {
  'Revenue': 'Revenue recognised in the issued accounts for the financial year.',
  'Gross profit': 'Revenue less direct costs.',
  'Net profit': 'Profit after tax for the year (consolidated for Group).',
  'Gross profit margin': 'Gross profit \u00f7 revenue.',
  'Net profit margin': 'Net profit \u00f7 revenue.',
  'Net margin': 'Net profit \u00f7 revenue.',
  'Total cash': 'Cash and cash equivalents plus eligible deposits at year end.',
  'Total equity': 'Total equity at year end, including non-controlling interests where applicable.',
  'YoY cash growth': 'Year-end total cash \u00f7 prior year-end total cash, less 1.',
  'Cash movement': 'Change in total cash from prior year end to current year end.',
  'Operating cash flow': 'Net cash from operating activities per the cash flow statement.',
  'Investing cash flow': 'Net cash used in or from investing activities per the cash flow statement.',
  'Financing cash flow': 'Net cash used in or from financing activities per the cash flow statement.',
  'Closing retained earnings': 'Retained earnings at year end. Group retained earnings are not the same as distributable reserves.',
  'Annual RE movement': 'Closing less opening retained earnings for the year.',
  'Annual profit': 'Profit for the year attributable to owners of the company.',
  'Dividends declared': 'Dividends declared to shareholders during the year.',
  'Cumulative dividends': 'Total dividends from the first reporting year to the selected year.',
  'Dividend payout ratio': 'Dividends declared \u00f7 profit attributable to owners.',
  'Dividend income': 'Dividends received by the holding company from its subsidiaries.',
  'Total assets': 'Total assets at year end.',
  'Total liabilities': 'Total liabilities at year end.',
  'Equity ratio': 'Total equity \u00f7 total assets.',
  'Liabilities-to-equity': 'Total liabilities \u00f7 total equity.',
  'Current ratio': 'Current assets \u00f7 current liabilities.',
  'Net working capital': 'Current assets less current liabilities.',
  'Return on assets (ROA)': 'Net profit \u00f7 average total assets (opening and closing).',
  'Return on equity (ROE)': 'Profit attributable to owners \u00f7 average owners\u2019 equity (opening and closing).',
  'WIP days': 'Average net work in progress (contract assets excluding retentions, less billings in excess) \u00f7 revenue \u00d7 days in the period.',
  'AR days': 'Average trade and retention receivables \u00f7 revenue \u00d7 days in the period.',
  'DSO': 'Days sales outstanding = WIP days + AR days. Customer advances are not deducted.',
  'DIO': 'Average inventory \u00f7 inventory-related costs \u00d7 days in the period.',
  'DPO': 'Average operating payables \u00f7 operating costs \u00d7 days in the period.',
  'Cash conversion cycle': 'DSO + DIO \u2212 DPO.',
  'acc:Current account balance': 'Latest verified balance on your shareholder current account, and which way it is owed.',
  'acc:Opening balance': 'Balance at the start of the selected year.',
  'acc:Dividends credited': 'Dividends credited to your account in the year. These increase the amount owed to you.',
  'acc:Payments received': 'Payments made to you from the account in the year. These reduce the amount owed to you.',
  'acc:Contributions received': 'Amounts you contributed to the company in the year. These increase the amount owed to you.',
  'acc:Other net movements': 'Other adjustments to the account in the year.',
  'acc:Closing balance': 'Balance at the end of the selected year.',
  'acc:Cumulative dividends': 'Total dividends credited from the first reporting year to the selected year.'
};
function defSheet(label) {
  var d = (S.route === 'account' && DEF['acc:' + label]) || DEF[label];
  if (!d) return;
  openSheet('<h2 id="sheetTitle">' + esc(label) + '<button type="button" class="x" data-act="close" aria-label="Close">' + icon('close') + '</button></h2><p class="defp">' + esc(d) + '</p>' +
    '<div class="defn"><p><b>N/A \u2013 not available.</b> The figure does not exist or is not disclosed, e.g. no prior year to compare with.</p><p><b>N/M \u2013 not meaningful.</b> The figure can be calculated but would mislead, e.g. a payout ratio when there is a loss.</p></div>');
}
function filterSheet() {
  var isAcc = S.route === 'account', reView = S.route === 'dividends';
  var first = isAcc ? '<h3>Account</h3><div class="opts">' + S.d.accounts.filter(function (a) { return a.id === S.acc; }).map(function (a) { return '<button type="button" class="opt ' + (a.id === S.acc ? 'on' : '') + '" data-set="acc" data-v="' + a.id + '">' + esc(a.name) + '</button>'; }).join('') + '</div>'
    : '<h3>' + (reView || S.route === 'home' ? 'View' : 'Entity') + '</h3><div class="opts">' + ENT_ALL.map(function (id) { return '<button type="button" class="opt ' + (id === S.ent ? 'on' : '') + '" data-set="ent" data-v="' + id + '">' + esc(entLabel(id, reView)) + ' <small style="color:#62747d">' + ccy(id) + '</small></button>'; }).join('') + '</div>';
  openSheet('<h2 id="sheetTitle">Filters<button type="button" class="x" data-act="close" aria-label="Close">' + icon('close') + '</button></h2>' + first +
    '<h3>Financial year</h3><div class="opts">' + years().slice().reverse().map(function (y) { return '<button type="button" class="opt ' + (y === S.year ? 'on' : '') + '" data-set="year" data-v="' + y + '">' + fy(y) + '</button>'; }).join('') + '</div>' +
    '<button type="button" class="btn" style="width:100%;margin-top:16px" data-act="reset">Reset to Group \u00b7 ' + fy(S.d.meta.latestYear) + '</button>' +
    '<h3>Preview as (test build only)</h3><div class="opts">' + ['exec'].concat(S.d.accounts.map(function (a) { return a.id; })).map(function (r) { return '<button type="button" class="opt ' + (r === S.role ? 'on' : '') + '" data-set="role" data-v="' + r + '">' + esc(roleName(r)) + '</button>'; }).join('') + '</div>' +
    '<p class="note">Executives see five screens. Each shareholder also sees their own account only. In production this is set by sign-in, not by this switch.</p>');
}
function notifySheet() {
  var m = S.d.meta;
  openSheet('<h2 id="sheetTitle">Notifications<button type="button" class="x" data-act="close" aria-label="Close">' + icon('close') + '</button></h2>' +
    '<div class="nt">' + icon('layers') + '<div><b>' + fy(m.latestYear) + ' annual accounts available</b><span>' + esc(S.d.entities.map(function (x) { return x.name; }).join(', ')) + '</span></div></div>' +
    '<div class="nt">' + icon('refresh') + '<div><b>Data refreshed</b><span>' + esc(ts(m.refreshedAt)) + '</span></div></div>' +
    '<div class="nt">' + icon('info') + '<div><b>Synthetic test data</b><span>All figures and accounts in this build are fictional. App version ' + VERSION + '.</span></div></div>');
}
function printStatement() {
  var a = S.d.accounts.filter(function (x) { return x.id === S.acc; })[0], y = String(S.year), r = a.years[y];
  var tx = a.transactions.filter(function (t) { return t.date.slice(0, 4) === y; }).slice().reverse();
  $('#print').innerHTML = '<h1 style="font-size:16pt;margin:0">Shareholder Account Statement</h1><p>' + esc(a.name) + ' \u00b7 ' + fy(y) + ' \u00b7 Currency ' + a.ccy + '</p><p>Balances are shown as due to you (owed by the company) or due from you (owed to the company).</p><p><b>Synthetic test data</b></p>' +
    '<table><tr><th>Opening balance</th><td class="n">' + fullUnits(Math.abs(r.opening), a.ccy) + ' ' + dirShort(r.opening) + '</td></tr><tr><th>Dividends credited</th><td class="n">' + fullUnits(r.dividends, a.ccy) + '</td></tr><tr><th>Payments received</th><td class="n">' + fullUnits(r.payments, a.ccy) + '</td></tr><tr><th>Contributions received</th><td class="n">' + fullUnits(r.contributions, a.ccy) + '</td></tr><tr><th>Other net movements</th><td class="n">' + fullUnits(r.other, a.ccy) + '</td></tr><tr><th>Closing balance</th><td class="n"><b>' + fullUnits(Math.abs(r.closing), a.ccy) + ' ' + dirShort(r.closing) + '</b></td></tr></table>' +
    '<table><tr><th>Date</th><th>Type</th><th class="n">Amount</th><th class="n">Balance</th></tr>' + tx.map(function (t) { return '<tr><td>' + dateFmt(t.date) + '</td><td>' + ({ div: 'Dividend credited', pay: 'Payment received', con: 'Contribution received', oth: 'Other movement' })[t.type] + '</td><td class="n">' + fullUnits(t.amount, a.ccy) + '</td><td class="n">' + fullUnits(Math.abs(t.balance), a.ccy) + ' ' + dirShort(t.balance) + '</td></tr>'; }).join('') + '</table>';
  window.print();
}
/* tooltip */
var tipEl;
function showTip(target, x, y) { tipEl = tipEl || $('#tip'); tipEl.textContent = target.getAttribute('data-tip'); tipEl.hidden = false; var r = tipEl.getBoundingClientRect(), vw = window.innerWidth; var left = Math.min(Math.max(8, x + 12), vw - r.width - 8), top = y - r.height - 12; if (top < 8) top = y + 16; tipEl.style.left = left + 'px'; tipEl.style.top = top + 'px'; }
function hideTip() { var t = $('#tip'); if (t) t.hidden = true; }

/* ---------------- events ---------------- */
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act],[data-set],[data-tab],[data-tx],[data-def]');
  if (!t) { if (!ev.target.closest('[data-tip]')) hideTip(); return; }
  if (t.hasAttribute('data-set')) { var k = t.getAttribute('data-set'), v = t.getAttribute('data-v'); if (k === 'year') S.year = +v; else if (k === 'ent') { S.ent = v; store.set('ent', v); } else if (k === 'acc') { S.acc = v; store.set('acc', v); S.txShow = 8; } else if (k === 'role') { S.role = v; store.set('role', v); if (v !== 'exec') { S.acc = v; store.set('acc', v); } S.txShow = 8; closeSheet(); if (v === 'exec' && S.route === 'account') { location.replace('#home'); return; } render(); toast('Viewing as ' + roleName(v)); return; } closeSheet(); render(); return; }
  if (t.hasAttribute('data-def')) { defSheet(t.getAttribute('data-def')); return; }
  if (t.hasAttribute('data-tab')) { S.fpTab = t.getAttribute('data-tab'); render(); return; }
  if (t.hasAttribute('data-tx')) { S.txType = t.getAttribute('data-tx'); S.txShow = 8; render(); return; }
  var a = t.getAttribute('data-act');
  if (a === 'filters') filterSheet();
  else if (a === 'notify') notifySheet();
  else if (a === 'close') closeSheet();
  else if (a === 'reset') { S.ent = 'GRP'; S.year = S.d.meta.latestYear; store.set('ent', 'GRP'); closeSheet(); render(); toast('Filters reset'); }
  else if (a === 'moretx') { S.txShow += 10; render(); }
  else if (a === 'statement') printStatement();
});
document.addEventListener('change', function (ev) {
  var f = ev.target.getAttribute && ev.target.getAttribute('data-f'); if (!f) return;
  var v = ev.target.value;
  if (f === 'year') S.year = +v; else if (f === 'ent') { S.ent = v; store.set('ent', v); } else if (f === 'acc') { S.acc = v; store.set('acc', v); S.txShow = 8; } else if (f === 'txy') { S.txYear = v; S.txShow = 8; }
  render();
});
document.addEventListener('pointerover', function (ev) { var t = ev.target.closest && ev.target.closest('[data-tip]'); if (t && ev.pointerType === 'mouse') showTip(t, ev.clientX, ev.clientY); });
document.addEventListener('pointermove', function (ev) { var t = ev.target.closest && ev.target.closest('[data-tip]'); if (t && ev.pointerType === 'mouse') showTip(t, ev.clientX, ev.clientY); else if (ev.pointerType === 'mouse') hideTip(); });
document.addEventListener('pointerdown', function (ev) { var t = ev.target.closest && ev.target.closest('[data-tip]'); if (t && ev.pointerType !== 'mouse') showTip(t, ev.clientX, ev.clientY); });
window.addEventListener('scroll', hideTip, { passive: true });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); hideTip(); } });
$('#sheetBg').addEventListener('click', closeSheet);
window.addEventListener('hashchange', go);
var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(draw, 120); });

/* ---------------- boot ---------------- */
function boot(data) {
  S.d = data;
  if (!S.d.fin[S.ent]) S.ent = 'GRP';
  ENT_ALL = S.d.entities.map(function (x) { return x.id; });
  if (S.role !== 'exec' && !S.d.accounts.some(function (a) { return a.id === S.role; })) S.role = 'exec';
  if (S.role !== 'exec') S.acc = S.role;
  if (!S.d.accounts.some(function (a) { return a.id === S.acc; })) S.acc = S.d.accounts[0].id;
  S.year = S.d.meta.latestYear;
  window.__EP_READY = true;
  go();
}
fetch('./data.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
  .then(boot).catch(function (err) { console.warn('Data load failed', err); if (window.__EP_FAIL) window.__EP_FAIL(); });
if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('./service-worker.js', { scope: './' }).catch(function () {}); }); }
window.__EP = { S: S, K: K, render: render };
})();
