// 有期限的資料：讀者打開頁面那天已經過期，就換成「已截止」的說法（261222，結紮補助、縣市醫院頁）。
// build.py 重建當天已經過期的會直接寫好，這支處理重建之後才過期的。
(function () {
  var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
  var today = d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  document.querySelectorAll("[data-closes]").forEach(function (e) {
    if (today <= e.getAttribute("data-closes")) return;
    if (e.hidden) e.hidden = false;
    else if (e.hasAttribute("data-closed")) e.textContent = e.getAttribute("data-closed");
  });
})();
