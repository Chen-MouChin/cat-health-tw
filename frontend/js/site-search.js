/* 站內搜尋（261224）：首頁搜尋框與 search.html 共用。
   對照表在 js/search-data.js，由 build.py 從 content/references/search-aliases.json 產生；全文索引是 Pagefind。 */
(() => {
  const root = new URL('../', document.currentScript.src).href;
  const input = document.getElementById('q');
  const form = input && input.closest('form');
  if (!form) return;
  const page = document.getElementById('sr');   // 只有 search.html 有
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  /* 常見異體字先統一；「貓癬」會被切成「貓」而列出所有文章，改用「癬」找 */
  const fixTerm = s => s.trim().replace(/臺/g, '台').replace(/便祕/g, '便秘').replace(/貓癬/g, '癬').replace(/^(貓咪?)?口炎$/, '"口炎"');
  const norm = s => fixTerm(s).replace(/"/g, '').toLowerCase().replace(/\s+/g, '');

  /* 對照表用到才載入，不拖慢首頁 */
  let loading;
  const load = () => loading || (loading = new Promise(done => {
    if (window.SEARCH_DATA) return done(window.SEARCH_DATA);
    const s = el('script', { src: root + 'js/search-data.js' });
    s.onload = () => done(window.SEARCH_DATA);
    const fail = () => { loading = null; done({ terms: [], popular: [] }); };
    s.onerror = fail;
    setTimeout(() => { if (!window.SEARCH_DATA) fail(); }, 4000);   // 網路卡住時先用全文搜尋
    document.head.append(s);
  }));

  /* ── 地區帶路：「板橋」「板橋牙科」「信義區 急診」→ 醫院頁，附家數（261224）── */
  const SP_RE = [[/牙|口腔|口炎|齒|口臭/, '牙科'], [/腎|尿|膀胱|結石|ckd/, '腎臟泌尿'], [/心臟|心肌|心雜音|心律|hcm/, '心臟'], [/腫瘤|癌|瘤|腫塊|硬塊|化療/, '腫瘤']];
  const NIGHT = /急診|24小時|24h|夜間|半夜|晚上/, CAT = /貓專科|貓醫院|貓科/;
  const FILL = /動物醫院|獸醫院|獸醫|醫院|診所|門診|附近|哪裡有|哪裡|有沒有|推薦|看|找|的|有|科|病/g;
  function placeHits(data, raw) {
    const q = norm(raw), all = data.places || [];
    if (!all.length || !q) return [];
    const short = d => (d.length > 2 ? d.slice(0, -1) : d);
    let hits = [];
    for (const r of all) {
      const [city, d] = r;
      if (!city) continue;
      const names = d ? [city + d, short(city) + d, short(city) + short(d), d, short(d)] : [city, short(city)];
      const m = names.find(n => q.includes(n));
      if (m) hits.push([m.length, r, q.replace(m, '')]);
    }
    const max = Math.max(0, ...hits.map(h => h[0]));
    hits = hits.filter(h => h[0] === max);
    if (!hits.length && /醫院|獸醫|診所|門診|科$/.test(q)) hits = [[0, all[0], q]];   // 沒寫地區：「牙科」「看牙的醫院」列全台
    const out = [];
    for (const [, r, left] of hits) {
      const [city, d, n, night, cat, ...sps] = r;
      const k = SP_RE.findIndex(([re]) => re.test(left));
      const sp = k >= 0 ? data.sps.indexOf(SP_RE[k][1]) : -1;
      const isNight = NIGHT.test(left), isCat = CAT.test(left);
      // 剩下的字要是看診相關的才算地區：「大肚子」「情緒安定」不算
      const rest = left.replace(FILL, '').replace(/24小時|24h|急診|夜間|半夜|晚上|貓專|貓/g, '').replace(sp >= 0 ? /牙齒|口腔|牙|齒|腎臟|腎|泌尿|膀胱|結石|尿|心臟|心肌|腫瘤|癌症|癌|洗|ckd|hcm/g : /$^/, '');
      if (rest) continue;
      if (!city && sp < 0 && !isNight && !isCat) continue;
      const u = new URLSearchParams();
      if (city) u.set('city', city);
      if (d) u.set('q', d);
      const where = city + d;
      let label = '動物醫院', count = n, note = '';
      if (sp >= 0 && sps[sp]) { u.set('sp', data.sps[sp]); label = `有${data.sps[sp]}門診的動物醫院`; count = sps[sp]; }
      else if (isNight && night) { u.set('only24h', '1'); label = '夜間急診'; count = night; }
      else if (isCat && cat) { u.set('cat', '1'); label = '貓專科醫院'; count = cat; }
      else if (sp >= 0 || isNight || isCat) note = `，名單上還沒有${sp >= 0 ? data.sps[sp] + '門診' : isNight ? '夜間急診' : '貓專科'}`;
      out.push({ url: 'vets.html#?' + u, term: where || '全台', title: `${where || '全台'}${label}`, note: `${count} 家${note}`, n: count });
    }
    return out.sort((a, b) => b.n - a.n).slice(0, 4);
  }

  /* ── 邊打邊出建議 ── */
  const list = el('ul', { className: 'sg', id: 'sgList', hidden: true });
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', '搜尋建議');
  form.append(list);
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': 'sgList', 'aria-expanded': 'false' })) input.setAttribute(k, v);
  let active = -1;

  function suggest(terms, raw) {
    const q = norm(raw);
    if (!q) return [];
    const rank = t => (t === q ? 0 : t.startsWith(q) ? 1 : t.includes(q) ? 2 : q.length > 1 && t.length > 1 && q.includes(t) ? 3 : 9);
    const hits = terms.map((r, i) => [rank(r[0]), rank(r[0]) === 3 ? -r[0].length : 0, i, r]).filter(x => x[0] < 9)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(x => x[3]);
    return hits.filter((h, i) => hits.findIndex(x => x[1] === h[1]) === i).slice(0, 6);   // 一頁只出一個
  }
  function close() {
    list.hidden = true; active = -1;
    input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
  }
  function mark(i) {
    active = i;
    [...list.children].forEach((li, k) => li.setAttribute('aria-selected', String(k === i)));
    i < 0 ? input.removeAttribute('aria-activedescendant') : input.setAttribute('aria-activedescendant', 'sg' + i);
  }
  async function openList() {
    const data = await load();
    if (document.activeElement !== input) return;
    const spots = placeHits(data, input.value).map(p => [p.title, p.url, p.note]);
    const words = suggest(data.terms, input.value);
    const hits = (spots.length && !/vets\.html\?(sp|cat|only24h)=/.test(spots[0][1]) ? [...spots, ...words] : [...words, ...spots]).slice(0, 6);
    if (!hits.length) return close();
    list.replaceChildren(...hits.map(([t, url, title], i) => {
      const li = el('li', { id: 'sg' + i }, el('a', { href: root + url, tabIndex: -1 }, el('b', { textContent: t }), el('span', { textContent: title })));
      li.setAttribute('role', 'option');
      return li;
    }));
    list.hidden = false; mark(-1);
    input.setAttribute('aria-expanded', 'true');
  }
  input.addEventListener('focus', load);
  input.addEventListener('input', e => { if (!e.isComposing) openList(); });   // 注音還沒選字時不動
  input.addEventListener('compositionend', openList);
  input.addEventListener('keydown', e => {
    if (e.isComposing || list.hidden) return;
    const n = list.children.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark(e.key === 'ArrowDown' ? (active + 1) % n : (active <= 0 ? n : active) - 1); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); location.href = list.children[active].firstChild.href; }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  list.addEventListener('mousedown', e => e.preventDefault());   // 點建議時不要先失焦把清單關掉
  input.addEventListener('blur', close);

  if (!page) return;

  /* ── 搜尋頁：對到的頁面 → 文章 → 品種 → 工具 → 醫院 ── */
  const status = document.getElementById('srStatus');
  const GROUPS = [['文章', /^\/articles\//], ['動物醫院', /^\/vets(\/|\.html)/], ['品種', /^\/breeds\//], ['工具', /^\//]];
  const FIRST = 5;
  let engine, turn = 0;
  const getEngine = () => engine || (engine = import(root + 'pagefind/pagefind.js').then(async m => { await m.init(); return m; }).catch(e => { engine = null; throw e; }));

  function best(terms, raw) {
    const q = norm(raw);
    let hits = terms.filter(([t]) => q === t || (t.length > 1 && q.includes(t)));
    const max = Math.max(0, ...hits.map(([t]) => t.length));   // 長的詞先比，「幼貓飼料」不會先對到「幼貓」
    hits = hits.filter(([t]) => t.length === max);
    if (!hits.length && q.length > 1) hits = terms.filter(([t]) => t.startsWith(q));   // 「暹羅」對到「暹羅貓」
    return hits.filter((h, i) => hits.findIndex(x => x[1] === h[1]) === i).slice(0, 2);
  }
  const popular = data => el('div', { className: 'sr-pop' }, el('h2', { textContent: '常搜的' }),
    el('div', { className: 'chips' }, ...data.popular.map(([t, url]) => el('a', { className: 'chip', href: root + (url || 'search.html#?q=' + encodeURIComponent(t)), textContent: t }))));

  /* 每一筆都是同一種列：分類（小字）、標題、摘要，整列可點 */
  function row(url, tag, title, body) {
    return el('li', {}, el('a', { href: url }, ...(tag ? [el('small', { textContent: tag })] : []), el('b', { textContent: title }), ...(body ? [body] : [])));
  }
  function snippet(r) {
    const p = el('p');
    if (r.at < 0) p.textContent = r.text.slice(0, 90);
    else {
      // 從句子開頭起，太遠就從最近的逗號起，不切在詞中間
      const head = r.text.slice(Math.max(0, r.at - 30), r.at);
      const cut = Math.max(...['。', '？', '！', '；'].map(c => head.lastIndexOf(c)));
      const from = r.at <= 30 && cut < 0 ? 0 : (cut >= 0 ? cut : Math.max(head.indexOf('，'), head.indexOf('：'), -1)) + 1;
      p.append(head.slice(from).trimStart(), el('mark', { textContent: r.text.substr(r.at, r.hit) }), r.text.substr(r.at + r.hit, 70));
    }
    return p;
  }
  const card = r => row(r.url, r.tag, r.title, snippet(r));
  function group(name, rows, FIRST) {
    const ul = el('ul', { className: 'sr-list' }, ...rows.slice(0, FIRST).map(card));
    const box = el('section', { className: 'sr-group' }, el('h2', { textContent: name }), ul);
    if (rows.length > FIRST) {
      const more = el('button', { type: 'button', className: 'chip', textContent: `再看 ${rows.length - FIRST} 筆` });
      more.onclick = () => { ul.append(...rows.slice(FIRST).map(card)); more.remove(); ul.children[FIRST].firstChild.focus(); };
      box.append(more);
    }
    return box;
  }
  async function run(raw) {
    const me = ++turn, q = raw.trim(), data = await load();
    if (me !== turn) return;
    if (!q) { status.textContent = ''; page.replaceChildren(popular(data)); return; }
    const path = u => new URL(u, root).pathname.replace(/index\.html$/, '');
    const kind = u => GROUPS.find(([, re]) => re.test(path(u)))[0];
    const tagOf = u => data.cats && data.cats[(path(u).match(/^\/articles\/(.+)\.html$/) || [])[1]] || kind(u);
    const spots = placeHits(data, q);
    const words = best(data.terms, q).filter(([, url]) => !(spots.length && url === 'vets/night-er.html' && spots[0].url.includes('only24h')))
      .map(([, url, title]) => ({ url, title }));
    // 有寫地區的，醫院放最前面；沒寫地區的（牙科、洗牙）文章在前
    const top = spots.length && spots[0].term !== '全台' ? [...spots, ...words] : [...words, ...spots];
    const bestCard = t => {
      const r = rows.find(r => path(r.url) === path(t.url) && !t.url.includes('?'));
      return row(root + t.url, kind(t.url) === '文章' ? tagOf(t.url) : '', t.title, t.note ? el('p', { textContent: t.note }) : r && r.text ? snippet(r) : null);
    };
    let rows = [];
    const bestList = l => (l.length ? [el('ul', { className: 'sr-list' }, ...l.map(bestCard))] : []);
    page.replaceChildren(...bestList(top));
    status.textContent = '搜尋中';
    try {
      const pf = await Promise.race([getEngine(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 10000))]);
      const res = await pf.search(fixTerm(q));
      rows = await Promise.all(res.results.map(async r => { const d = await r.data(); return { url: d.url, title: (d.meta.title || '').replace(/\s*[—|｜]\s*貓健康站\s*$/, ''), excerpt: d.excerpt, text: (d.content || '').replace(/([\u4e00-\u9fff）])\d{1,2}(?=[。，；、])/g, '$1') }; }));   // 拿掉註腳編號
      // 引擎會把詞拆成單字：整個詞都有出現的排前面（標題有的最前）；夠多時只留這些
      const ws = fixTerm(q).replace(/"/g, '').toLowerCase().split(/\s+/).filter(Boolean);
      const low = s => s.toLowerCase().replace(/臺/g, '台');
      for (const r of rows) {
        // 內文開頭會重複一次標題，摘要不用再寫
        const h = r.title.replace(/([\u4e00-\u9fff）])\d{1,2}(?=[。，；、])/g, '$1');
        if (r.text.startsWith(h)) r.text = r.text.slice(h.length).replace(/^[\s.。]+/, '');
        r.text = r.text.replace(/([\u4e00-\u9fff）])\. /g, '$1。');
        const t = low(r.title), body = low(r.text);
        r.full = ws.every(w => t.includes(w)) ? 2 : ws.every(w => (t + body).includes(w)) ? 1 : 0;
        r.at = body.indexOf(ws[0]); r.hit = ws[0].length;
      }
      rows = rows.map((r, i) => [r, i]).sort((a, b) => b[0].full - a[0].full || a[1] - b[1]).map(x => x[0]);
      if (rows.filter(r => r.full).length >= 3) rows = rows.filter(r => r.full);
    } catch (e) {
      if (me === turn) status.textContent = '搜尋沒有載入成功，重新整理再試一次';
      return;
    }
    if (me !== turn) return;
    const seen = new Set(top.filter(t => !t.url.includes('?')).map(t => path(t.url)));
    let rest = rows.filter(r => !seen.has(path(r.url)));
    if (spots.length) rest = rest.filter(r => kind(r.url) !== '動物醫院');   // 上面已經有帶好地區的連結
    rest.forEach(r => { r.tag = kind(r.url) === '文章' ? tagOf(r.url) : ''; });
    let groups = GROUPS.map(([name]) => [name, rest.filter(r => kind(r.url) === name)]).filter(g => g[1].length);
    if (/醫院|獸醫|診所|[市縣區鄉鎮]$/.test(q)) groups = [...groups.filter(g => g[0] === '動物醫院'), ...groups.filter(g => g[0] !== '動物醫院')];
    const n = top.length + rest.length;
    status.textContent = n ? `找到 ${n} 筆` : `找不到「${q}」`;
    if (!n) { page.replaceChildren(popular(data)); return; }

    /* 分類按鈕：點了只看那一類 */
    const count = name => top.filter(t => kind(t.url) === name).length + rest.filter(r => kind(r.url) === name).length;
    const names = GROUPS.map(g => g[0]).filter(count);
    const body = el('div');
    const tabs = el('div', { className: 'sr-tabs' });
    const show = name => {
      [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === name)));
      const t = top.filter(t => !name || kind(t.url) === name);
      body.replaceChildren(...bestList(t),
        ...groups.filter(g => !name || g[0] === name).map(g => group(g[0], g[1], name ? 50 : FIRST)));
    };
    for (const [name, c] of [['', n], ...names.map(x => [x, count(x)])]) {
      const b = el('button', { type: 'button', className: 'chip', textContent: `${name || '全部'} ${c}` });
      b.dataset.k = name; b.onclick = () => show(name); tabs.append(b);
    }
    show('');
    page.replaceChildren(...(names.length > 1 ? [tabs] : []), body);
  }
  let timer;
  const later = () => { clearTimeout(timer); timer = setTimeout(() => {
    const u = new URL(location.href);   // 搜尋字跟著網址，重新整理或分享都還在
    input.value.trim() ? u.searchParams.set('q', input.value.trim()) : u.searchParams.delete('q');
    history.replaceState(null, '', u);
    run(input.value);
  }, 250); };
  input.addEventListener('input', e => { if (!e.isComposing) later(); });
  input.addEventListener('compositionend', later);
  form.addEventListener('submit', e => { e.preventDefault(); close(); input.blur(); clearTimeout(timer); later(); });
  input.value = new URLSearchParams(location.search).get('q') || '';
  run(input.value);
})();
