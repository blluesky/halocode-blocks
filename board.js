// 실제 할로코드와 USB로 통신 (Chrome/Edge의 Web Serial). 2026-12 펌웨어 25.01.007로 확인한 규칙.
// 블루투스(Web Bluetooth)는 2026-12 펌웨어 25.01.009 실제 보드로 확인: 이름 Makeblock_LE…, 서비스 FFE1,
// 쓰기 FFE3(20바이트씩), 알림 FFE2. 주고받는 규칙은 USB와 같고, 보드를 다시 켜지 않고 바로 실시간 모드로 바꾼다.
// 명령 하나를 보내고 답을 받은 뒤 다음 명령을 보낸다. 명령은 220바이트까지 확인됨.
const Board = (() => {
  const sum = a => a.reduce((x, y) => x + y, 0) & 255;
  const frame = d => new Uint8Array([0xf3, (0xf3 + (d.length & 255) + (d.length >> 8)) & 255, d.length & 255, d.length >> 8, ...d, sum(d), 0xf4]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let port, reader, writer, buf = [], text = '', idx = 0, pending = null, queue = [], on = false, modeOk = null, closing = null, misses = 0;
  const uuid = n => `0000${n}-0000-1000-8000-00805f9b34fb`, SVC = uuid('ffe1'), WR = uuid('ffe3'), NT = uuid('ffe2');
  let dev = null, wr = null, nt = null, quick = false, presses = null; // 블루투스 연결
  const api = {onSensors:null, onState:null, poll:null, get on() { return on; }, get via() { return dev ? 'ble' : 'usb'; }, get name() { return dev?.name || ''; }};
  const M = 'halo.motion_sensor.';
  const Q = {
    pads:'[halo.button.is_pressed(),' + [0,1,2,3].map(i => `halo.touchpad${i}.is_touched()`).join() + ']',
    mic:`[halo.microphone.get_loudness('maximum'),${M}is_shaked(),${M}get_shake_strength()]`,
    tilt:`[${M}is_tilted_left(),${M}is_tilted_right(),${M}is_arrow_up(),${M}is_arrow_down()]` };
  // 블루투스는 한 번에 20바이트라 긴 질문이 느리다. 짧은 이름을 붙여 두고(전원을 끄면 사라짐) 그 이름으로 묻는다
  const N = {pads:'halo._cp()', mic:'halo._cm()', tilt:'halo._ct()'};
  const order = ['pads','mic','pads','tilt']; let turn = 0;
  async function write(bytes) {
    if (!dev) return writer.write(bytes);
    for (let i = 0; i < bytes.length; i += 20) {
      const part = bytes.slice(i, i + 20);
      if (wr.writeValueWithoutResponse && wr.properties.writeWithoutResponse) await wr.writeValueWithoutResponse(part); else await wr.writeValue(part);
    }
  }

  function parse() {
    for (;;) {
      const i = buf.indexOf(0xf3);
      if (i < 0) { buf = []; return; }
      if (i) buf.splice(0, i);
      if (buf.length < 4) return;
      const n = buf[2] + buf[3] * 256;
      if (buf[1] !== ((0xf3 + buf[2] + buf[3]) & 255) || n > 4096) { buf.shift(); continue; }
      if (buf.length < n + 6) return;
      const d = buf.slice(4, 4 + n);
      if (buf[n + 4] !== sum(d) || buf[n + 5] !== 0xf4) { buf.shift(); continue; }
      buf.splice(0, n + 6);
      if (d[0] === 0x0d && modeOk) modeOk(d[2]);
      if (d[0] === 0x28 && pending && d[2] + d[3] * 256 === pending.idx) { const p = pending; pending = null; p.done(new TextDecoder().decode(new Uint8Array(d.slice(6)))); }
    }
  }
  async function readLoop() {
    try {
      for (;;) { const {value, done} = await reader.read(); if (done) break;
        text = (text + new TextDecoder('latin1').decode(value)).slice(-400); buf.push(...value); parse(); }
    } catch {}
    if (!closing) api.disconnect('보드 연결이 끊겼습니다');
  }
  const value = s => JSON.parse(s.replace(/\bNone\b/g,'null').replace(/\bTrue\b/g,'true').replace(/\bFalse\b/g,'false'));
  async function exchange(code, ms = 1500) {
    if (dev) ms = Math.max(ms, 2500);
    idx = idx % 65535 + 1; const b = [...new TextEncoder().encode(code)];
    if (b.length > 220) throw new Error('명령이 너무 깁니다');
    const reply = new Promise(res => { pending = {idx, done:res}; });
    await write(frame([0x28, 1, idx & 255, idx >> 8, b.length & 255, b.length >> 8, ...b]));
    const r = await Promise.race([reply, wait(ms).then(() => null)]);
    if (r === null) { pending = null; if (++misses >= 3) throw new Error('보드가 답하지 않습니다'); return null; }
    misses = 0;
    const v = value(r); if (v.err) { console.warn('보드 오류', code, v.err); return null; }
    return v.ret;
  }
  async function pump() {
    let lastPoll = 0;
    while (on) {
      try {
        const job = queue.shift();
        if (job) job.res(await exchange(job.code, job.ms));
        if (on && (!job || performance.now() - lastPoll > 150)) {
          if (quick) { // 센서를 한 번에 물어야 버튼을 짧게 눌러도 놓치지 않는다
            const v = await exchange('halo._ca()'); lastPoll = performance.now();
            if (v && on) {
              // 보드가 세어 둔 누른 횟수가 늘었으면 확인하는 사이에 눌렀다 뗀 것이다
              const tap = presses !== null && v[12] > presses && !v[0]; presses = v[12];
              api.onSensors('pads', [tap || !!v[0], ...v.slice(1, 5)]); api.onSensors('mic', v.slice(5, 8)); api.onSensors('tilt', v.slice(8, 12));
            }
            continue;
          }
          const o = api.poll || order, k = o[turn++ % o.length], v = await exchange(Q[k]); lastPoll = performance.now();
          if (v && on) api.onSensors(k, v);
        }
      } catch (e) { if (on) api.disconnect(e.message); }
    }
  }
  api.send = (code, ms) => on ? new Promise(res => queue.push({code, ms, res})) : Promise.resolve(null);
  api.drain = async () => { while (on && queue.length > 2) await wait(5); };
  api.clear = () => { for (const j of queue) j.res(null); queue = []; };
  // 보드에 저장된 프로그램의 이벤트(버튼을 눌렀을 때 등)를 끄고 켠다. 켜진 채로 두면 버튼을 누를 때 그 프로그램도 같이 움직인다.
  // 상태 값: 2 켜짐, 3 꺼짐. 프로그램은 지워지지 않고, 보드를 다시 켜도 원래대로 돌아온다
  const saved = (from, to) => `[e.set_status(i,${to}) for e in (halo.global_objects.event_o,) for i in range(64) if e.get_status(i)==${from}]`;
  // 실시간 모드로 바꾸고, 실제로 명령을 받는지 확인한 뒤에만 '연결됨'으로 표시한다
  async function goLive() {
    let live = false;
    for (let t = 0; t < 8 && !live; t++) {
      if (closing) throw new Error('연결이 끊겼습니다');
      const ok = new Promise(r => { modeOk = v => { if (v === 1) r(true); }; });
      await write(frame([0x0d, 0, 1]));
      live = await Promise.race([ok, wait(1000).then(() => false)]);
    }
    if (!live) throw new Error(dev ? '보드가 답하지 않습니다. 할로코드가 맞는지 확인하고 전원을 껐다 켜 주세요' : '보드가 실시간 모드로 바뀌지 않았습니다');
    modeOk = null; on = true;
    let alive = false;
    for (let t = 0; t < 3 && !alive; t++) { try { alive = await exchange('1+1') === 2; } catch {} }
    if (!alive) throw new Error('보드가 명령에 답하지 않습니다');
    try { await exchange(saved(2, 3)); } catch {}
    misses = 0;
  }
  const limit = (p, ms, msg) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(msg)), ms); })]).finally(() => clearTimeout(t)); };
  // all: 이름으로 거르지 않고 주변의 모든 블루투스 기기를 보여 준다. onPick(이름): 기기를 고른 직후에 부른다
  api.connectBle = async (all, onPick) => {
    const d = await navigator.bluetooth.requestDevice(all ? {acceptAllDevices:true, optionalServices:[SVC]} : {filters:[{namePrefix:'Makeblock'}], optionalServices:[SVC]});
    onPick?.(d.name || '');
    dev = d; closing = null; buf = []; misses = 0; queue = []; quick = false; presses = null; modeOk = null;
    const lost = () => { if (dev === d && !closing) api.disconnect('블루투스 연결이 끊겼습니다'); };
    const got = e => { const v = e.target.value; buf.push(...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); parse(); };
    d._off?.(); // 같은 기기를 다시 연결할 때 예전 연결의 이벤트를 뗀다
    d._off = () => { d.removeEventListener('gattserverdisconnected', lost); nt?.removeEventListener('characteristicvaluechanged', got); };
    try {
      // 안드로이드는 첫 연결이 가끔 실패해서 몇 번 다시 해 본다
      for (let t = 0, done = false; !done; t++) {
        try {
          const g = await limit(d.gatt.connect(), 12000, '보드가 응답하지 않습니다');
          const s = await limit(g.getPrimaryService(SVC), 8000, '보드가 응답하지 않습니다');
          wr = await s.getCharacteristic(WR); nt = await s.getCharacteristic(NT);
          nt.addEventListener('characteristicvaluechanged', got); await nt.startNotifications(); done = true;
        } catch (e) {
          nt?.removeEventListener('characteristicvaluechanged', got); try { d.gatt.disconnect(); } catch {}
          if (e.name === 'NotFoundError') throw new Error('할로코드가 아닌 기기입니다. Makeblock_LE로 시작하는 이름을 골라 주세요');
          if (t >= 2) throw e;
          await wait(700);
        }
      }
      d.addEventListener('gattserverdisconnected', lost);
      await goLive();
      quick = true;
      for (const k in N) if (await exchange(`[setattr(halo,'${N[k].slice(5, -2)}',lambda:${k === 'pads' ? '[halo.button.is_pressed()]+[t.is_touched() for t in (halo.touchpad0,halo.touchpad1,halo.touchpad2,halo.touchpad3)]' : Q[k]}),1][1]`) !== 1) quick = false;
      if (await exchange("[setattr(halo,'_ca',lambda:[v+0 for v in halo._cp()+halo._cm()+halo._ct()+[halo.button.get_count()]]),1][1]") !== 1) quick = false;
      // 어느 보드에 연결됐는지 알 수 있게 초록 불을 잠깐 켠다
      await exchange('halo.led.show_all(0,60,0)'); await wait(500); await exchange('halo.led.off_all()');
      if (closing) throw new Error('연결이 끊겼습니다');
      api.onState(true, '보드 연결됨 (블루투스)'); pump();
    } catch (e) { await api.disconnect(); throw e; }
  };
  api.connect = async () => {
    port = await navigator.serial.requestPort({filters:[{usbVendorId:0x1a86}]});
    dev?._off?.(); dev = null; quick = false; closing = null; buf = []; text = ''; misses = 0; queue = [];
    try {
      await port.open({baudRate:115200, bufferSize:4096});
      reader = port.readable.getReader(); writer = port.writable.getWriter(); readLoop();
      // 재시작 신호: 멈춘 보드도 깨우고 저장된 프로그램은 지우지 않는다
      await port.setSignals({dataTerminalReady:false, requestToSend:true}); await wait(500);
      text = ''; buf = []; // 예전에 쌓인 글자는 버린다
      await port.setSignals({dataTerminalReady:false, requestToSend:false});
      for (let t = 0; t < 120 && !text.includes('>>> ') && !text.includes('ota update'); t++) { if (closing) throw new Error('연결이 끊겼습니다'); await wait(100); }
      // 펌웨어가 망가졌거나 업데이트 중인 보드는 이렇게 표시하고 명령에 답하지 않는다
      if (text.includes('ota update')) throw new Error('보드가 펌웨어 업데이트 모드입니다. mBlock에서 펌웨어를 업데이트해 주세요');
      if (!text.includes('>>> ')) throw new Error('보드가 시작되지 않았습니다');
      await goLive(); api.onState(true, '보드 연결됨'); pump();
    } catch (e) { await api.disconnect(); throw e; }
  };
  api.disconnect = async (why) => {
    if (closing) return closing;
    return closing = (async () => {
      const was = on; on = false; pending?.done('{"ret":None}'); pending = null; api.clear();
      if (dev) {
        const d = dev;
        // 사람이 끊을 때는 불을 끄고 실시간 모드를 끝낸 뒤 끊는다
        if (was && !why) try { await wait(120); for (const code of ['halo.led.off_all()', saved(3, 2)]) { const c = [...new TextEncoder().encode(code)]; await write(frame([0x28, 1, 0, 0, c.length, 0, ...c])); await wait(300); } await write(frame([0x0d, 0, 0])); await wait(150); } catch {}
        d._off?.(); try { d.gatt.disconnect(); } catch {}
        dev = wr = nt = null; api.onState(false, why || '보드 연결을 끊었습니다', !!why); return;
      }
      try { await port.setSignals({dataTerminalReady:false, requestToSend:true}); await wait(150); await port.setSignals({dataTerminalReady:false, requestToSend:false}); } catch {}
      try { await reader?.cancel(); } catch {} try { reader?.releaseLock(); } catch {} try { writer?.releaseLock(); } catch {}
      try { await port.close(); } catch {}
      reader = writer = null; api.onState(false, why || '보드 연결을 끊었습니다', !!why);
    })();
  };
  return api;
})();
