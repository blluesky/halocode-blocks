const $ = id => document.getElementById(id);
const ws = Blockly.inject('blockly', {toolbox:TOOLBOX, renderer:'zelos', media:'vendor/blockly/media/', trashcan:true, grid:{spacing:24,length:2,colour:'#dde4ea',snap:true}, zoom:{controls:true,wheel:true,pinch:true,startScale:.8}, move:{scrollbars:true,drag:true,wheel:false}});

// ---------- 휴대폰: 블록·보드·코드를 아래 탭으로 바꿔 본다 (태블릿·컴퓨터는 나란히) ----------
const phone = matchMedia('(max-width:700px),(max-height:500px)');
function view(v) {
  document.body.dataset.view = v;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  if (v === 'blocks') Blockly.svgResize(ws); else ws.hideChaff();
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => view(b.dataset.v));
const menu = open => { $('tools').classList.toggle('open', open); $('more').setAttribute('aria-expanded', open); };
$('more').onclick = e => { e.stopPropagation(); menu(!$('tools').classList.contains('open')); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('#tools,#more')) menu(false); }, true);
$('tools').addEventListener('click', e => { if (e.target.closest('button,a')) menu(false); });
phone.addEventListener('change', () => { menu(false); setTimeout(() => Blockly.svgResize(ws), 60); });
view('blocks');

// ---------- 가상 보드 ----------
const S = {button:false, pads:[false,false,false,false], shake:0, pins:[0,0,0,0]};
const el = (tag, attrs, parent=$('board')) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
el('circle', {cx:150,cy:150,r:145,fill:'#15181c'});
el('path', {d:'M140 22 L150 12 L160 22',fill:'none',stroke:'#fff','stroke-width':3});
const txt = (x,y,t,fill='#fff',size=12) => { el('text',{x,y,fill,'font-size':size,'text-anchor':'middle','pointer-events':'none'}).textContent = t; };
const leds = Array.from({length:12}, (_, i) => { const a = (i+1)*Math.PI/6, x = 150+84*Math.sin(a), y = 150-84*Math.cos(a);
  const c = el('circle',{cx:x,cy:y,r:13,fill:'#333a42',stroke:'#596570'}); txt(150+60*Math.sin(a),154-60*Math.cos(a),i+1,'#8d9aa6',11); return c; });
// 화면 버튼은 보드가 연결된 동안에도 눌린다. 화면(tapped)과 실제 보드(pressed)에서 누른 것을 따로 기억한다: [파란 버튼, 패드 0~3]
const tapped = [false,false,false,false,false]; let pressed = [false,false,false,false,false];
function hold(node, label, set) {
  node.classList.add('hit'); node.setAttribute('tabindex',0); node.setAttribute('role','button'); node.setAttribute('aria-label',label);
  const on = v => { const i = label === '파란 버튼' ? 0 : +label.slice(-1) + 1; if (tapped[i] === v) return; tapped[i] = v; node.classList.toggle('on', v || pressed[i]); set(v || pressed[i], v);
    if (v && !current) status('블록을 움직이려면 ▶ 실행을 먼저 누르세요'); };
  node.addEventListener('pointerdown', e => { try { node.setPointerCapture(e.pointerId); } catch {} on(true); });
  for (const t of ['pointerup','pointercancel','lostpointercapture','blur']) node.addEventListener(t, () => on(false));
  node.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(true); } });
  node.addEventListener('keyup', () => on(false));
}
[[45,95],[85,245],[245,215],[215,55]].forEach(([x,y],i) => { // 사진 속 패드 배치: 0 왼쪽 위, 1 왼쪽 아래, 2 오른쪽 아래, 3 오른쪽 위
  const dx = x-150, dy = y-150, k = 122/Math.hypot(dx,dy), px = 150+dx*k, py = 150+dy*k;
  hold(el('circle',{cx:px,cy:py,r:20,fill:'#d8b55b'}), '터치 패드 '+i, (v, down) => { S.pads[i] = v; if (down) fire(`touchpad${i}_active`); }); txt(px,py+6,i,'#15181c',17);
});
el('rect',{x:125,y:125,width:50,height:50,rx:5,fill:'#c4cbd1'});
hold(el('circle',{cx:150,cy:150,r:18,fill:'#2f7fe0'}), '파란 버튼', (v, down) => { S.button = v; if (down) fire('button_pressed'); });

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.trunc(Number(n)) || 0));
function paint(i, r, g, bl) { const c = [r,g,bl].map(x => clamp(x,0,255)), off = !c.some(Boolean);
  leds[i].setAttribute('fill', off ? '#333a42' : `rgb(${c})`); leds[i].style.filter = off ? '' : `drop-shadow(0 0 7px rgb(${c}))`; }
const paintAll = (...c) => leds.forEach((_, i) => paint(i, ...c));

const inputs = ['mic','roll','pitch'];
const real = {};
const motion = {tilted_left:()=>+$('roll').value < -15, tilted_right:()=>+$('roll').value > 15, arrow_up:()=>+$('pitch').value > 15, arrow_down:()=>+$('pitch').value < -15};
let prev = {}, prevMic = 0;
function sense() {
  for (const id of inputs) $(id).nextElementSibling.value = $(id).value;
  for (const k in motion) { const v = Board.on ? !!real[k] : motion[k](); if (v && !prev[k]) fire(k); prev[k] = v; }
  const m = +$('mic').value; if (current) for (const h of current.handlers) if (h.key === 'loud' && m > h.arg && prevMic <= h.arg) start(h); prevMic = m;
}
inputs.forEach(id => $(id).addEventListener('input', sense));
$('flat').onclick = () => { $('roll').value = $('pitch').value = 0; sense(); };
let shakeT; $('shake').onclick = () => { S.shake = 80; clearTimeout(shakeT); shakeT = setTimeout(() => S.shake = 0, 600); fire('shaked'); };
const pinOut = S.pins.map((_, i) => { const d = document.createElement('label'); d.className = 'pin';
  const n = document.createElement('span'), r = document.createElement('input'), o = document.createElement('output');
  n.textContent = '핀 '+i; Object.assign(r,{type:'range',min:0,max:3300,value:0}); o.textContent = '입력 0'; r.oninput = () => { S.pins[i] = +r.value; o.textContent = '입력 '+r.value; };
  d.append(n,r,o); $('pins').append(d); return o; });

// ---------- 실행 ----------
class Stop extends Error {}
let current = null;
const status = (t, err=false) => { $('status').textContent = t; $('status').classList.toggle('err', err); };
function fire(key) { if (current) current.handlers.filter(h => h.key === key).forEach(start); }
async function start(h) {
  const r = current; if (!r || h.busy) return; h.busy = true;
  try { await h.fn(); } catch (e) { if (!(e instanceof Stop)) { console.error(e); if (r === current) { stop(); status('오류: '+e.message, true); } } }
  h.busy = false; if (r === current) ws.highlightBlock(null);
}
function makeApi(run) {
  const check = () => { if (run !== current) throw new Stop(); };
  const sleep = async s => { check(); await new Promise(r => setTimeout(r, Math.max(0, Number(s)||0)*1000)); check(); };
  const act = fn => (...a) => { check(); return fn(...a); };
  let last = null, t0 = performance.now();
  return { on:(key,arg,fn) => run.handlers.push({key,arg,fn}), step:id => { check(); if (id !== last) ws.highlightBlock(last = id); }, tick:async () => { await Board.drain(); await sleep(.01); }, sleep,
    all:act((...c) => { paintAll(...c); const v = c.map(x => clamp(x,0,255)); Board.send(v.some(Boolean) ? `halo.led.show_all(${v})` : 'halo.led.off_all()'); }), one:act((i,...c) => { i = Math.trunc(i); if (i >= 1 && i <= 12) { paint(i-1,...c); Board.send(`halo.led.show_single(${[i, ...c.map(x => clamp(x,0,255))]})`); } }),
    ring:act(cs => { cs.forEach((c,i) => paint(i,...RGB[c])); Board.send(`halo.led.show_ring('${cs.join(' ')}')`); }),
    graph:act(p => { const n = Math.round(clamp(p,0,100)*12/100); leds.forEach((_,i) => paint(i, ...(i < n ? [0,255,0] : [0,0,0]))); Board.send(`halo.led.ring_graph(${clamp(p,0,100)})`); }),
    anim:async name => { check(); const sent = Board.send(`halo.led.show_animation('${name}')`, 15000); for (let f = 0; f < 40; f++) { check(); leds.forEach((_, i) => { const k = (i+f)%12, d = ((f-i)%12+12)%12;
      if (name === 'rainbow') { const h = k/12*Math.PI*2; paint(i, 128+127*Math.cos(h), 128+127*Math.cos(h-2.09), 128+127*Math.cos(h+2.09)); }
      else if (name === 'meteor') { const v = 255*Math.max(0,1-d/5); paint(i, v, v, v); }
      else if (name === 'spoondrift') paint(i, 0, 60+60*Math.sin(k), 150+100*Math.sin(k));
      else { const v = 130+120*Math.sin(f/4+i*2); paint(i, v, v*.8, 0); } }); await sleep(.05); } await sent; check(); },
    button:() => S.button, touch:i => S.pads[i], loud:() => +$('mic').value, shake:() => S.shake,
    motion:m => m === 'is_shaked' ? (Board.on ? !!real.shaked : S.shake > 0) : Board.on ? !!real[m.slice(3)] : motion[m.slice(3)](),
    timer:() => (performance.now()-t0)/1000, resetTimer:act(() => { t0 = performance.now(); }),
    pinOut:act((i,k,v,max) => { v = clamp(v,0,max); pinOut[i].textContent = k + v; Board.send(`halo.pin${i}.${{1:'write_digital',1023:'write_analog',180:'servo_write'}[max]}(${v})`); }), pinDigital:async i => { check(); const v = Board.on ? Number(await Board.send(`halo.pin${i}.read_digital()`)) : S.pins[i] > 1650 ? 1 : 0; check(); return v; }, pinAnalog:async i => { check(); const v = Board.on ? Number(await Board.send(`halo.pin${i}.read_analog()`)) : S.pins[i]; check(); return v; } };
}
function stop() { if (current) { Board.clear(); Board.send('halo.led.off_all()'); } current = null; ws.highlightBlock(null); paintAll(0,0,0); pinOut.forEach((o,i) => o.textContent = '입력 '+S.pins[i]); status('정지됨'); }
$('stop').onclick = stop;
$('run').onclick = () => {
  stop();
  if (!hats(ws).length) { status('이벤트 블록을 먼저 놓아 주세요', true); return; }
  try { const run = {handlers:[]}; new Function('api', genJS(ws))(makeApi(run)); current = run; prevMic = +$('mic').value; status('실행 중'); if (phone.matches && !Board.on) view('board'); fire('start'); }
  catch (e) { console.error(e); stop(); status('오류: '+e.message, true); }
};

// ---------- 실제 보드 ----------
const manual = ['mic','roll','pitch','shake','flat'];
Board.onSensors = (kind, v) => {
  if (kind === 'pads') {
    const old = pressed; pressed = v.map(Boolean); S.button = pressed[0] || tapped[0]; S.pads = [1,2,3,4].map(i => pressed[i] || tapped[i]);
    document.querySelectorAll('#board .hit').forEach(n => { const l = n.getAttribute('aria-label'); n.classList.toggle('on', l === '파란 버튼' ? S.button : S.pads[+l.slice(-1)]); });
    if (!current && v.some((x, i) => x && !old[i])) status('보드 버튼이 눌렸어요. 블록을 움직이려면 ▶ 실행을 먼저 누르세요');
    ['button_pressed','touchpad0_active','touchpad1_active','touchpad2_active','touchpad3_active'].forEach((k, i) => { if (v[i] && !old[i]) fire(k); });
  } else if (kind === 'mic') {
    $('mic').value = Math.round(v[0]); const was = real.shaked; real.shaked = !!v[1]; S.shake = v[2]; if (real.shaked && !was) fire('shaked'); sense();
  } else { ['tilted_left','tilted_right','arrow_up','arrow_down'].forEach((k, i) => real[k] = !!v[i]); sense(); }
};
Board.onState = (on, msg, err) => {
  stop(); manual.forEach(id => $(id).disabled = on); S.button = false; S.pads = [false,false,false,false]; pressed = [false,false,false,false,false]; tapped.fill(false); S.shake = 0; prev = {}; for (const k in real) real[k] = false;
  document.querySelectorAll('#board .hit').forEach(n => n.classList.remove('on')); if (!on) { $('mic').value = $('roll').value = $('pitch').value = 0; sense(); }
  $('boardHint').textContent = on ? '실제 보드의 버튼을 누르거나, 여기 버튼을 눌러도 돼요.' : '파란 버튼과 금색 패드 0~3을 눌러 보세요.'; $('boardTitle').textContent = on ? '실제 할로코드 (연결됨)' : '가상 할로코드'; $('connect').textContent = on ? '연결 끊기' : '보드 연결'; status(msg, err);
};
$('connect').onclick = () => {
  if (Board.on) return Board.disconnect();
  stop(); HaloConnect.open();
};

// ---------- 코드·저장 ----------
const KEY = 'halocode-blocks', store = Blockly.serialization.workspaces;
function refresh() {
  $('py').textContent = genPy(ws, 'halo');
  const n = hats(ws).length, w = [];
  if (n > 6) w.push(`이벤트가 ${n}개입니다. 실제 보드는 6개까지만 된다는 안내가 있습니다.`);
  if (ws.getTopBlocks(false).some(b => !b.type.startsWith('ev_'))) w.push('이벤트 블록에 연결되지 않은 블록은 실행되지 않습니다.');
  $('warn').hidden = !w.length; $('warn').textContent = w.join(' ');
}
ws.addChangeListener(e => { if (e.isUiEvent) return; if (current) stop(); refresh(); try { localStorage.setItem(KEY, JSON.stringify(store.save(ws))); } catch {} });
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('py').textContent); status('복사했습니다'); } catch { status('복사하지 못했습니다', true); } };
$('save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(store.save(ws))],{type:'application/json'})); a.download = 'halocode.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('load').onclick = () => $('file').click();
$('file').onchange = async () => { const file = $('file').files[0]; $('file').value = ''; if (!file) return; const old = store.save(ws);
  try { stop(); store.load(JSON.parse(await file.text()), ws); status('불러왔습니다'); } catch { store.load(old, ws); status('읽을 수 없는 파일입니다', true); } };
const loadExample = n => { stop(); menu(false); view('blocks'); store.load({blocks:{languageVersion:0,blocks:EXAMPLES[n]}}, ws); };
for (const n in EXAMPLES) $('examples').add(new Option(n, n));
$('examples').onchange = e => { const n = e.target.value; e.target.value = ''; if (n && (!ws.getAllBlocks(false).length || confirm('지금 블록을 지우고 예제를 열까요?'))) loadExample(n); };
try { const saved = localStorage.getItem(KEY); saved ? store.load(JSON.parse(saved), ws) : loadExample('버튼을 누르면 무지개'); } catch { loadExample('버튼을 누르면 무지개'); }
refresh();
