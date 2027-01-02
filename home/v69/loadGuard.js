// loadGuard.js — ตัวจับโหลดพลาด/ช้า : สคริปต์คลาสสิก โหลดก่อน boot.js จึงทำงานได้แม้โมดูลพัง · ข้อความมาจาก data-* ของ #load
(() => {
  const root = document.getElementById('load');
  if (!root) return;
  const $ = (id) => document.getElementById(id), text = root.dataset;
  let over = false, timer = 0;
  const name = (url) => String(url || '').split(/[?#]/)[0].split('/').pop();
  const say = (t) => { $('load-step').textContent = t; };
  const alive = () => {
    if (over) return;
    clearTimeout(timer);
    timer = setTimeout(() => say(navigator.onLine ? text.slow : text.offline), Number(text.stall));
  };
  const done = () => { over = true; clearTimeout(timer); };
  const fail = (file) => {
    if (over) return;
    done(); root.dataset.state = 'fail';
    say(navigator.onLine ? text.failed : text.offline);
    $('load-file').textContent = file || '';
    const go = $('load-go');
    go.textContent = text.retry; go.hidden = false;
    go.addEventListener('click', () => location.reload()); go.focus();
  };
  addEventListener('error', (e) => {
    if (e.target === window) fail(name(e.filename));
    else if (e.target.tagName === 'SCRIPT') fail(name(e.target.src));
  }, true);
  addEventListener('unhandledrejection', (e) => fail(name(String(e.reason?.message ?? '').match(/https?:\/\/\S+/)?.[0])));
  addEventListener('offline', () => { if (!over) say(text.offline); });
  window.__load = Object.freeze({ alive, done, fail });
  alive();
})();
