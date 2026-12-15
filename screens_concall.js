/* /screens/concall/ — Concall Intelligence (src/utils/CONCALL_SCREENS_PLAN.md; build_deploy/DESIGN.md § Concall Intel screen).
 *
 * Three views over `data/screens_concall.json`, written by screens_pages.write_payloads() from
 * build_deploy/concall_public.concall_payload() -- a whitelist, so nothing here can show a field the producer did
 * not mean to publish:
 *   #cc-need  Theme / need of the hour  (parent-theme + status chips, collapsible parent groups, Tier 1 / Tier 2)
 *   #cc-trig  Near-term triggers        (impact / driver type / cluster filters, caution counter-signal)
 *   #cc-mq    Marquee on the call       (person or buy-side house vs every match, cluster filter)
 * A ticker links to /company/ only when it is in `live_syms` (the company page exists); others are plain chips.
 *
 * Pinned file of the `screens` unit (shell_release.RENDERERS): it reaches public/ only with a release.
 */
(function () {
  'use strict';
  var CFG = window.__CONCALL__ || {}, UP = CFG.up || '../../';
  var BASE_CO = UP + 'company/?sym=';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var C = {}, NEED = [], TRIG = [], MQ = [], LIVE = {}, NOCALL = {};
  var qVal = '', needCl = '', needSt = '';

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function day(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (Number(m[3]) + ' ' + MON[Number(m[2]) - 1] + ' ' + m[1]) : String(iso || '');
  }
  function split(s) { return String(s || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean); }
  function uniq(a) { var seen = {}, out = []; a.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } }); return out.sort(); }
  function rankOf(r) { var n = parseInt(r.rank, 10); return isNaN(n) ? 999 : n; }
  function strong(r) { return (r.m || []).some(function (x) { return x.k === 'person' || x.k === 'buy'; }); }

  function symChip(sym, isT2) {
    var s = String(sym || '').trim().toUpperCase();
    if (!s) { return ''; }
    var title = NOCALL[s] ? ' title="Value-chain mapped peer"' : '';
    var cls2 = isT2 ? ' cc-sym-t2' : '';
    if (LIVE[s]) {
      return '<a class="cc-sym-link' + cls2 + '" href="' + BASE_CO + encodeURIComponent(s) + '" target="_blank" rel="noopener"' + title + '>' + esc(s) + '</a>';
    }
    return '<span class="cc-sym-plain' + cls2 + '"' + title + '>' + esc(s) + '</span>';
  }
  function symTitle(tk, co) {
    var s = String(tk || '').trim().toUpperCase();
    var link = LIVE[s]
      ? '<a class="cc-sym-link cc-sym-big" href="' + BASE_CO + encodeURIComponent(s) + '" target="_blank" rel="noopener">' + esc(s) + ' &#8599;</a>'
      : '<span class="cc-sym-plain cc-sym-big">' + esc(s) + '</span>';
    return link + (co ? ' <span class="cc-co">' + esc(co) + '</span>' : '');
  }
  function callBadge(r) {
    return r.cd ? '<span class="cc-badge plain">' + (r.pd ? esc(r.pd) + ' call &middot; ' : 'Call &middot; ') + esc(day(r.cd)) + '</span>' : '';
  }

  // ── Theme / need of the hour ────────────────────────────────────────────────────────────────
  var STATUS_ORDER = ['Sharpest short-term', 'Long-term momentum', 'Runner-up', 'Laggard / slow'];
  var STATUS_META = {
    'Sharpest short-term': { cls: 'st-sharp', badge: 'sharp', lbl: 'bad' },
    'Long-term momentum': { cls: 'st-long', badge: 'long', lbl: 'good' },
    'Runner-up': { cls: 'st-run', badge: 'run', lbl: 'info' },
    'Laggard / slow': { cls: 'st-lag', badge: 'plain', lbl: '' }
  };

  function chip(attr, val, on, label, n) {
    return '<button type="button" class="cc-chip' + (on ? ' on' : '') + '" ' + attr + '="' + esc(val) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      esc(label) + '<span class="n">' + n + '</span></button>';
  }
  function renderNeedBars() {
    var pCnt = {}, sCnt = {};
    NEED.forEach(function (r) {
      var p = r.parent || 'Other', s = String(r.status || '').trim();
      pCnt[p] = (pCnt[p] || 0) + 1;
      if (s) { sCnt[s] = (sCnt[s] || 0) + 1; }
    });
    var pKeys = Object.keys(pCnt).sort(function (a, b) { return pCnt[b] - pCnt[a] || (a < b ? -1 : 1); });
    $('cc-need-clbar').innerHTML = chip('data-cl', '', needCl === '', 'All themes', NEED.length) +
      pKeys.map(function (p) { return chip('data-cl', p, needCl === p, p, pCnt[p]); }).join('');
    var sKeys = STATUS_ORDER.filter(function (k) { return sCnt[k]; })
      .concat(Object.keys(sCnt).filter(function (k) { return STATUS_ORDER.indexOf(k) < 0; }).sort());
    $('cc-need-stbar').innerHTML = chip('data-st', '', needSt === '', 'All labels', NEED.length) +
      sKeys.map(function (s) { return chip('data-st', s, needSt === s, s, sCnt[s]); }).join('');
  }
  function needCard(r) {
    var meta = STATUS_META[r.status] || { cls: '', badge: 'plain' };
    var t1 = split(r.names).map(function (s) { return symChip(s, false); }).join('');
    var t2 = split(r.t2).map(function (s) { return symChip(s, true); }).join('');
    return '<article class="cc-card ' + meta.cls + '">' +
      '<div class="cc-card-h">' +
        (r.rank ? '<span class="cc-rank">#' + esc(r.rank) + '</span>' : '') +
        '<span class="cc-title">' + esc(r.title) + '</span>' +
        (r.tag ? '<span class="cc-badge plain">' + esc(r.tag) + '</span>' : '') +
        (r.status ? '<span class="cc-badge ' + meta.badge + '">' + esc(r.status) + '</span>' : '') +
      '</div>' +
      (r.noh ? '<div class="cc-row"><span class="cc-lbl good">Need of the hour</span><span class="cc-txt">' + esc(r.noh) + '</span></div>' : '') +
      (r.std ? '<div class="cc-row"><span class="cc-lbl info">Short-term driver</span><span class="cc-txt">' + esc(r.std) + '</span></div>' : '') +
      '<div class="cc-row"><span class="cc-lbl">Tier 1</span><span class="cc-txt">' + (t1 || '&mdash;') + '</span></div>' +
      (t2 ? '<div class="cc-row"><span class="cc-lbl">Tier 2</span><span class="cc-txt">' + t2 + '</span></div>' : '') +
    '</article>';
  }
  function renderNeed() {
    renderNeedBars();
    var ql = qVal.trim().toLowerCase();
    var list = NEED.filter(function (r) {
      if (needCl && (r.parent || 'Other') !== needCl) { return false; }
      if (needSt && String(r.status || '').trim() !== needSt) { return false; }
      if (ql && [r.title, r.tag, r.parent, r.noh, r.std, r.names, r.t2].join(' ').toLowerCase().indexOf(ql) === -1) { return false; }
      return true;
    });
    function top(st) {
      var m = NEED.filter(function (r) { return String(r.status || '').trim() === st; });
      return m.length ? m.slice().sort(function (a, b) { return rankOf(a) - rankOf(b); })[0] : null;
    }
    function glanceRow(st) {
      var r = top(st);
      if (!r) { return ''; }
      var chips = split(r.names).slice(0, 4).map(function (s) { return symChip(s, false); }).join('');
      return '<div class="cc-row"><span class="cc-lbl ' + (STATUS_META[st] || {}).lbl + '">' + esc(st) + '</span>' +
        '<span class="cc-txt"><b>' + esc(r.title || '') + '</b>' + (r.noh || r.std ? ' &mdash; ' + esc(r.noh || r.std) : '') + ' ' + chips + '</span></div>';
    }
    var html = (!needCl && !needSt && !ql && NEED.length)
      ? '<div class="cc-glance"><div class="cc-glance-title">At a glance across all ' + NEED.length + ' themes</div>' +
          STATUS_ORDER.map(glanceRow).join('') + '</div>'
      : '';
    if (!list.length) {
      $('cc-need-body').innerHTML = html + '<div class="cc-empty">No themes match the selected filters.</div>';
      return;
    }
    var PG = {};
    list.forEach(function (r) { var p = r.parent || 'Other'; (PG[p] = PG[p] || []).push(r); });
    Object.keys(PG).sort(function (a, b) { return PG[b].length - PG[a].length || (a < b ? -1 : 1); }).forEach(function (p) {
      var rows = PG[p].slice().sort(function (a, b) { return rankOf(a) - rankOf(b); });
      html += '<div class="cc-acc open">' +
        '<button type="button" class="cc-acc-h" aria-expanded="true">' +
          '<span><span class="cc-acc-tw" aria-hidden="true">&#9656;</span>' + esc(p) + '</span>' +
          '<span class="cc-acc-n">' + rows.length + (rows.length === 1 ? ' theme' : ' themes') + '</span>' +
        '</button>' +
        '<div class="cc-acc-b">' + rows.map(needCard).join('') + '</div>' +
      '</div>';
    });
    $('cc-need-body').innerHTML = html;
  }

  // ── Near-term triggers ──────────────────────────────────────────────────────────────────────
  function fillSelect(id, vals) {
    $(id).insertAdjacentHTML('beforeend', vals.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join(''));
  }
  function trigCard(t) {
    var high = t.im === 'High';
    var drivers = (t.dr || []).map(function (d) {
      return '<div class="cc-row"><span class="cc-lbl">' + esc(d.ty) + '</span>' +
        '<span class="cc-txt">' + esc(d.tx) + (d.wh ? ' <span class="cc-badge info">' + esc(d.wh) + '</span>' : '') + '</span></div>';
    }).join('');
    return '<article class="cc-card ' + (high ? 'st-sharp' : 'st-run') + '">' +
      '<div class="cc-card-h">' + symTitle(t.tk, t.co) +
        (t.im ? '<span class="cc-badge ' + (high ? 'high' : 'med') + '">' + esc(t.im) + ' impact</span>' : '') +
        (t.tm ? '<span class="cc-badge info">' + esc(t.tm) + '</span>' : '') +
        callBadge(t) +
        (t.cl ? '<span class="cc-badge plain">' + esc(t.cl) + '</span>' : '') +
      '</div>' +
      (t.hl ? '<div class="cc-row"><span class="cc-lbl info">Headline</span><span class="cc-txt"><b>' + esc(t.hl) + '</b></span></div>' : '') +
      drivers +
      (t.ca ? '<div class="cc-row"><span class="cc-lbl warn">Caution</span><span class="cc-txt">' + esc(t.ca) + '</span></div>' : '') +
    '</article>';
  }
  function renderTrig() {
    var fi = $('cc-trig-im').value, ft = $('cc-trig-ty').value, fc = $('cc-trig-cl').value, ql = qVal.trim().toLowerCase();
    var rows = TRIG.filter(function (t) {
      if (fi && t.im !== fi) { return false; }
      if (ft && !(t.dr || []).some(function (d) { return d.ty === ft; })) { return false; }
      if (fc && t.cl !== fc) { return false; }
      if (ql) {
        var blob = [t.tk, t.co, t.cl, t.hl, t.ca, (t.dr || []).map(function (d) { return d.ty + ' ' + d.tx; }).join(' ')].join(' ').toLowerCase();
        if (blob.indexOf(ql) === -1) { return false; }
      }
      return true;
    });
    $('cc-trig-count').textContent = 'Showing ' + rows.length + ' of ' + TRIG.length + ' companies';
    function group(im, cls) {
      var sub = rows.filter(function (t) { return t.im === im; });
      return sub.length ? '<h3 class="cc-grp-h ' + cls + '">' + esc(im) + ' impact <span class="cc-acc-n">(' + sub.length + ')</span></h3>' +
        '<div class="cc-list">' + sub.map(trigCard).join('') + '</div>' : '';
    }
    var other = rows.filter(function (t) { return t.im !== 'High' && t.im !== 'Medium'; });
    var out = group('High', 'high') + group('Medium', 'med') +
      (other.length ? '<div class="cc-list">' + other.map(trigCard).join('') + '</div>' : '');
    $('cc-trig-body').innerHTML = out || '<div class="cc-empty">No triggers match the selected filters.</div>';
  }

  // ── Marquee on the call ─────────────────────────────────────────────────────────────────────
  function mqCard(r) {
    var chips = (r.m || []).map(function (x) {
      var lbl = x.k === 'person' ? (x.nm || x.f) : (x.f || x.nm);
      var extra = (x.k === 'person' && x.f) ? ' (' + x.f + ')' : '';
      var qTxt = x.q ? ' · ' + x.q + ' q' : '';
      return '<span class="cc-mq ' + esc(x.k) + '">' + esc(lbl + extra + qTxt) + '</span>';
    }).join('');
    return '<article class="cc-card ' + (strong(r) ? 'st-run' : 'st-lag') + '">' +
      '<div class="cc-card-h">' + symTitle(r.tk, r.co) + callBadge(r) +
        (r.cl ? '<span class="cc-badge plain">' + esc(r.cl) + '</span>' : '') +
      '</div>' +
      '<div class="cc-row"><span class="cc-lbl">Q&amp;A matched</span><span class="cc-txt">' + chips + '</span></div>' +
    '</article>';
  }
  function renderMq() {
    var showAll = $('cc-mq-all').value === 'all', fc = $('cc-mq-cl').value, ql = qVal.trim().toLowerCase();
    var rows = MQ.filter(function (r) {
      if (!showAll && !strong(r)) { return false; }
      if (fc && r.cl !== fc) { return false; }
      if (ql) {
        var blob = [r.tk, r.co, r.cl, (r.m || []).map(function (x) { return [x.nm, x.f, x.ow].join(' '); }).join(' ')].join(' ').toLowerCase();
        if (blob.indexOf(ql) === -1) { return false; }
      }
      return true;
    });
    $('cc-mq-count').textContent = 'Showing ' + rows.length + ' of ' + MQ.length + ' calls · newest first';
    $('cc-mq-body').innerHTML = rows.length
      ? '<div class="cc-list">' + rows.map(mqCard).join('') + '</div>'
      : '<div class="cc-empty">No marquee calls match the selected filters.</div>';
  }

  // ── wiring ──────────────────────────────────────────────────────────────────────────────────
  function showTab(id) {
    [].forEach.call(document.querySelectorAll('.cc-tab'), function (b) {
      var on = b.getAttribute('data-sub') === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    [].forEach.call(document.querySelectorAll('.cc-sub'), function (x) { x.classList.toggle('on', x.id === id); });
  }
  function renderAll() { renderNeed(); renderTrig(); renderMq(); }
  function wire() {
    [].forEach.call(document.querySelectorAll('.cc-tab'), function (b) {
      b.addEventListener('click', function () {
        showTab(b.getAttribute('data-sub'));
        if (history.replaceState) { history.replaceState(null, '', '#' + b.getAttribute('data-sub').replace('cc-', '')); }
      });
    });
    $('cc-q').addEventListener('input', function () { qVal = this.value || ''; renderAll(); });
    ['cc-trig-im', 'cc-trig-ty', 'cc-trig-cl'].forEach(function (id) { $(id).addEventListener('change', renderTrig); });
    ['cc-mq-all', 'cc-mq-cl'].forEach(function (id) { $(id).addEventListener('change', renderMq); });
    $('cc-need-clbar').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.cc-chip') : null;
      if (b) { needCl = b.getAttribute('data-cl') || ''; renderNeed(); }
    });
    $('cc-need-stbar').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.cc-chip') : null;
      if (b) { needSt = b.getAttribute('data-st') || ''; renderNeed(); }
    });
    $('cc-need-body').addEventListener('click', function (ev) {
      var h = ev.target.closest ? ev.target.closest('.cc-acc-h') : null;
      if (h && h.parentNode) {
        var open = h.parentNode.classList.toggle('open');
        h.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
    });
    function fromHash() {
      var want = 'cc-' + String(location.hash || '').replace('#', '');
      if (['cc-need', 'cc-trig', 'cc-mq'].indexOf(want) >= 0) { showTab(want); }
    }
    addEventListener('hashchange', fromHash);
    fromHash();
  }
  function failed(msg) {
    ['cc-need-body', 'cc-trig-body', 'cc-mq-body'].forEach(function (id) {
      $(id).innerHTML = '<div class="cc-empty"><b>Concall intelligence data unavailable</b><br>' + esc(msg) + '</div>';
    });
    ['cnt-need', 'cnt-trig', 'cnt-mq'].forEach(function (id) { $(id).textContent = '0'; });
  }
  function render(d) {
    C = d;
    NEED = d.need || []; TRIG = d.trig || []; MQ = d.mq || [];
    LIVE = {}; NOCALL = {};
    (d.live_syms || []).forEach(function (s) { LIVE[String(s).toUpperCase()] = 1; });
    (d.nocall_syms || []).forEach(function (s) { NOCALL[String(s).toUpperCase()] = 1; });
    $('cnt-need').textContent = NEED.length;
    $('cnt-trig').textContent = TRIG.length;
    $('cnt-mq').textContent = MQ.length;
    $('cc-asof').textContent = d.as_of ? 'Latest call in this read: ' + day(d.as_of) : '';
    $('cc-need-intro').innerHTML = 'Cross-concall demand and capex themes synthesised across <b>' +
      Number(C.company_count || 0).toLocaleString('en-IN') + '</b> companies. <b>Tier 1</b> = core pure-plays; ' +
      '<b>Tier 2</b> = diversified peers. A blue ticker opens its company page.';
    $('cc-trig-intro').innerHTML = 'Quantified operating catalysts cited on each company&rsquo;s latest concall (capacity ' +
      'additions, guidance updates, margin shifts, order cover) alongside the call&rsquo;s counter-signal.';
    $('cc-mq-intro').innerHTML = 'Calls where a notable investor or institutional fund house asked questions on the transcript. ' +
      '<span class="cc-mq person">Named person</span> <span class="cc-mq buy">Buy-side house</span> ' +
      '<span class="cc-mq house">Brokerage / firm</span> &middot; ' + MQ.length + ' calls (' +
      MQ.filter(strong).length + ' with a named person or buy-side house).';
    fillSelect('cc-trig-ty', uniq(TRIG.reduce(function (a, t) { return a.concat((t.dr || []).map(function (x) { return x.ty; })); }, [])));
    fillSelect('cc-trig-cl', uniq(TRIG.map(function (t) { return t.cl; })));
    fillSelect('cc-mq-cl', uniq(MQ.map(function (r) { return r.cl; })));
    renderAll();
  }

  wire();
  fetch(UP + 'data/screens_concall.json').then(function (r) {
    if (!r.ok) { throw new Error('HTTP ' + r.status); }
    return r.json();
  }).then(function (d) {
    if (!d || !((d.need || []).length || (d.trig || []).length || (d.mq || []).length)) {
      failed('There is no concall read to show for this session.');
      return;
    }
    render(d);
  }).catch(function () { failed('The data could not load. Please try again.'); });
}());
