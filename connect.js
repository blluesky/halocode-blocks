// 할로코드 연결 창 (블루투스·USB). board.js 의 Board 를 쓴다. 두 사이트가 같은 파일을 쓴다:
// halocode-blocks/connect.js = changui-edu/apps/halocode-connect.js
const HaloConnect = (() => {
  const UA = navigator.userAgent, PAGE = location.href.split('#')[0];
  const ios = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), android = /Android/.test(UA);
  const samsung = /SamsungBrowser/.test(UA), inapp = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\)/.test(UA);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let box = null, busy = false, last = null;
  const css = `.hcd{position:fixed;inset:0;z-index:2147483600;background:rgba(10,20,35,.55);display:grid;place-items:center;padding:14px;font:16px/1.6 "Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif;word-break:keep-all}
.hcd[hidden]{display:none}.hcd *{box-sizing:border-box}.hcd-b{background:#fff;color:#1d2733;border-radius:18px;width:100%;max-width:480px;max-height:92vh;max-height:92dvh;overflow:auto;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.35)}
.hcd h2{font-size:22px;margin:0 0 8px;color:inherit}.hcd ol{margin:8px 0 14px;padding-left:22px}.hcd li{margin:5px 0}.hcd p{margin:8px 0}
.hcd button,.hcd a.go{display:block;width:100%;min-height:50px;margin-top:10px;padding:10px 14px;border:1.5px solid #c3cfdb;border-radius:12px;background:#fff;color:#1d2733;font:inherit;font-weight:700;text-align:center;text-decoration:none;cursor:pointer}
.hcd button.pri,.hcd a.go{background:#1559b7;border-color:#1559b7;color:#fff}.hcd button:disabled{opacity:.5;cursor:default}.hcd button:focus-visible,.hcd a:focus-visible{outline:3px solid #5aa9ff;outline-offset:2px}
.hcd .warn{background:#fff3dc;border-radius:12px;padding:10px 14px}.hcd .url{font:13px/1.5 Consolas,monospace;background:#f1f4f8;border-radius:8px;padding:8px 10px;overflow-wrap:anywhere}
.hcd .st{min-height:1.6em;margin:12px 0 0;font-weight:700;color:#1559b7}.hcd .st.bad{color:#b3261e}`;
  const $ = q => box.querySelector(q);
  const say = (t, bad) => { const s = $('.st'); s.textContent = t || ''; s.classList.toggle('bad', !!bad); if (t) s.scrollIntoView({block:'nearest'}); };
  function make() {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    box = document.createElement('div'); box.className = 'hcd'; box.hidden = true;
    box.innerHTML = '<div class="hcd-b" role="dialog" aria-modal="true" aria-label="할로코드 연결"><h2>할로코드 연결</h2><div class="bd"></div><div class="st" role="status"></div><button class="x">닫기</button></div>';
    document.body.append(box);
    $('.x').onclick = close; box.onclick = e => { if (e.target === box) close(); };
    addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
  }
  function close() { box.hidden = true; last?.focus?.(); }
  const usbOk = 'serial' in navigator && !android && !ios;
  function render() {
    const bd = $('.bd'); let h = '';
    if (navigator.bluetooth) {
      h = `<ol><li>할로코드의 <b>전원</b>을 켜요. (배터리 또는 USB 전원)</li><li>${android ? '휴대폰·태블릿의 <b>블루투스</b>와 <b>위치</b>를 켜요.' : '이 기기의 <b>블루투스</b>를 켜요.'}</li><li>아래 버튼을 누르고 <b>Makeblock_LE…</b> 를 골라 연결해요.</li></ol>
<button class="pri ble">📶 블루투스로 연결</button>${usbOk ? '<button class="usb">🔌 USB 케이블로 연결</button>' : ''}<button class="all">목록에 없으면 — 모든 기기에서 찾기</button>`;
    } else {
      let why, fix = '';
      if (ios) { why = '아이폰·아이패드의 사파리와 크롬은 블루투스 연결을 지원하지 않아요.'; fix = '<ol><li>앱스토어에서 <b>Bluefy</b>(무료)를 설치해요.</li><li>Bluefy에서 아래 주소를 열고 다시 연결해요.</li></ol>'; }
      else if (android) {
        why = samsung ? '삼성 인터넷에서는 블루투스 연결이 안 돼요. 갤럭시에서도 크롬으로 열면 돼요.' : inapp ? '카카오톡·네이버 같은 앱 안에서는 블루투스 연결이 안 돼요. 크롬으로 열어 주세요.' : '이 브라우저에서는 블루투스 연결이 안 돼요. 크롬으로 열어 주세요.';
        fix = `<a class="go" href="intent://${esc(PAGE.replace(/^https?:\/\//, ''))}#Intent;scheme=https;package=com.android.chrome;end">크롬으로 열기</a>`;
      } else why = '이 브라우저에서는 블루투스 연결이 안 돼요. 컴퓨터의 크롬이나 엣지로 열어 주세요.';
      h = `<div class="warn">${why}</div>${fix}${usbOk ? '<button class="pri usb">🔌 USB 케이블로 연결</button>' : ''}<p class="url">${esc(PAGE)}</p><button class="cp">주소 복사</button>`;
    }
    bd.innerHTML = h;
    const on = (q, f) => { const e = $(q); if (e) e.onclick = f; };
    on('.ble', () => go('ble')); on('.all', () => go('all')); on('.usb', () => go('usb'));
    on('.cp', async () => { try { await navigator.clipboard.writeText(PAGE); say('주소를 복사했어요.'); } catch { say('주소를 길게 눌러 복사해 주세요.'); } });
  }
  function fail(e, how) {
    const m = e && e.message || String(e), n = e && e.name;
    if (n === 'NotFoundError' && how === 'usb') return say('보드를 고르지 않았어요. 목록에 없으면 케이블을 확인해 주세요.');
    if (n === 'NotFoundError') return say(android ? '보드를 고르지 않았어요. 목록에 안 보였다면 할로코드 전원과 휴대폰의 블루투스·위치를 확인해 주세요.' : '보드를 고르지 않았어요. 목록에 안 보였다면 할로코드 전원과 블루투스를 확인해 주세요.');
    if (n === 'SecurityError' || n === 'NotAllowedError') return say('이 창에서는 연결이 막혀 있어요. 크롬에서 이 주소를 직접 열고, 크롬의 근처 기기(블루투스) 권한을 허용해 주세요.', true);
    if (how === 'usb') return say('연결하지 못했어요: ' + m + ' — mBlock이나 다른 탭이 보드를 쓰고 있으면 닫아 주세요.', true);
    say((n === 'NetworkError' ? '연결하지 못했어요' : '연결하지 못했어요: ' + m) + ' — 다른 휴대폰이나 mBlock에 연결돼 있으면 끊고, 할로코드 전원을 껐다 켠 뒤 다시 눌러 주세요.', true);
  }
  async function go(how) {
    if (busy) return; busy = true;
    const bs = box.querySelectorAll('.bd button'); bs.forEach(b => b.disabled = true);
    try {
      if (how !== 'usb' && navigator.bluetooth.getAvailability && !await navigator.bluetooth.getAvailability().catch(() => true)) return say('블루투스가 꺼져 있어요. 블루투스를 켜고 다시 눌러 주세요.', true);
      say('목록에서 할로코드를 골라 주세요…');
      await api.before?.();
      if (how === 'usb') await Board.connect(); else await Board.connectBle(how === 'all', nm => say((nm || '보드') + ' 연결 중… 조금만 기다려 주세요'));
      close();
    } catch (e) { console.warn('할로코드 연결', e); fail(e, how); }
    finally { busy = false; bs.forEach(b => b.disabled = false); }
  }
  const api = { before:null, open() { if (!box) make(); last = document.activeElement; if (!busy) { render(); say(''); } box.hidden = false; $('.bd button,.bd a')?.focus({preventScroll:true}); }, get busy() { return busy; } };
  return api;
})();
