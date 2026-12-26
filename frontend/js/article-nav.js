/* 文章分類快速導覽（261226）：文章列表的分頁、格子、搜尋，和文章頁的側欄。內容都寫在 HTML 裡，這裡只控制顯示 */
(function () {
  'use strict';
  var side = document.querySelector('.side');
  if (side) {
    var mq = matchMedia('(min-width: 1024px)');
    var fit = function () { side.open = mq.matches; };
    fit(); mq.addEventListener('change', fit);
    side.addEventListener('click', function (e) { if (!mq.matches && e.target.closest('a[href^="#"]')) side.open = false; });
  }

  var tabs = [].slice.call(document.querySelectorAll('.nav-tabs [data-cat]'));
  if (!tabs.length) return;
  var cats = [].slice.call(document.querySelectorAll('.nav-cat'));
  var tiles = [].slice.call(document.querySelectorAll('.nav-tile'));
  var pans = tiles.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
  var ad = document.getElementById('navAd'), input = document.getElementById('articleSearch');
  var OLD = { '急症與症狀': '健康', '疾病': '健康', '預防保健': '健康' };
  var cur = '', open = -1;

  function remember() {   // 記在網址：看完文章按上一頁，會回到同一格
    var q = '?cat=' + encodeURIComponent(cur) + (open >= 0 ? '&g=' + encodeURIComponent(tiles[open].dataset.g) : '');
    history.replaceState(null, '', location.pathname + q);
  }
  function showCat(c) {
    cur = c;
    tabs.forEach(function (b) { var on = b.dataset.cat === c; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    cats.forEach(function (s) { s.classList.toggle('on', s.dataset.cat === c); });
    if (ad && c !== '健康') {   // 健康類不放廣告；其他類第一次打開時才放，廣告不能在看不見的地方載入
      var box = ad.content.firstElementChild.cloneNode(true), ins = box.querySelector('ins');
      [].forEach.call(box.querySelectorAll('script'), function (s) { s.remove(); });
      ad.parentNode.insertBefore(box, ad); box.classList.add('nav-ad'); ad = null;
      if (ins) (window.adsbygoogle = window.adsbygoogle || []).push({});
    }
    var shown = document.querySelector('.nav-ad'); if (shown) shown.hidden = c === '健康';
  }
  function place() {   // 結果放在被點那一排的正下方
    if (open < 0) return;
    var n = getComputedStyle(tiles[0].parentNode).gridTemplateColumns.split(' ').length;
    tiles[Math.min(tiles.length - 1, (Math.floor(open / n) + 1) * n - 1)].after(pans[open]);
  }
  function toggle(i, user) {
    var t = tiles[i], before = t && t.getBoundingClientRect().top;
    open = i === open ? -1 : i;
    tiles.forEach(function (b, k) { b.setAttribute('aria-expanded', k === open); pans[k].classList.toggle('on', k === open); });
    place();
    if (!user) return;
    scrollBy(0, t.getBoundingClientRect().top - before);   // 上面那格收起來時，手指下的格子不跳走
    if (open >= 0) {
      var over = pans[open].getBoundingClientRect().bottom - innerHeight + 12;
      if (over > 0) scrollBy(0, Math.min(over, Math.max(0, t.getBoundingClientRect().top - 84)));
    }
    remember();
  }
  tabs.forEach(function (b) { b.addEventListener('click', function () { showCat(b.dataset.cat); remember(); }); });
  tiles.forEach(function (t, i) { t.addEventListener('click', function () { toggle(i, true); }); });
  addEventListener('resize', place);

  var p = new URLSearchParams(location.search), want = OLD[p.get('cat')] || p.get('cat');
  showCat(tabs.some(function (b) { return b.dataset.cat === want; }) ? want : tabs[0].dataset.cat);
  tiles.forEach(function (t, i) { if (t.dataset.g === p.get('g') && cur === '健康') toggle(i); });

  var res = document.getElementById('navResults'), list = res.querySelector('ul'), none = document.getElementById('emptyNote');
  var rows = [].slice.call(document.querySelectorAll('.nav-cat .nav-rows li'));
  function find(q) {
    q = q.trim().toLowerCase();
    document.documentElement.classList.toggle('nav-q', !!q);
    res.hidden = !q; list.textContent = '';
    var box = document.querySelector('.nav-ad'); if (box) box.hidden = !!q || cur === '健康';
    if (!q) return;
    var seen = {}, words = q.split(/\s+/);
    rows.map(function (li) {
      var own = li.textContent.toLowerCase(), all = own + ' ' + (li.dataset.k || '');
      return { li: li, own: words.every(function (w) { return own.indexOf(w) >= 0; }), hit: words.every(function (w) { return all.indexOf(w) >= 0; }) };
    }).filter(function (x) { return x.hit; }).sort(function (a, b) { return b.own - a.own; }).forEach(function (x) {
      var h = x.li.firstElementChild.getAttribute('href');
      if (!seen[h]) { seen[h] = 1; list.appendChild(x.li.cloneNode(true)); }
    });
    none.hidden = !!list.children.length;
  }
  var timer = 0;
  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { find(input.value); }, 200); });
  if (p.get('q')) { input.value = p.get('q'); find(input.value); }
})();
