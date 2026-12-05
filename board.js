// 실제 할로코드와 USB로 통신 (Chrome/Edge의 Web Serial). 2026-12 펌웨어 25.01.007로 확인한 규칙.
// 명령 하나를 보내고 답을 받은 뒤 다음 명령을 보낸다. 명령은 220바이트까지 확인됨.
const Board = (() => {
  const sum = a => a.reduce((x, y) => x + y, 0) & 255;
  const frame = d => new Uint8Array([0xf3, (0xf3 + (d.length & 255) + (d.length >> 8)) & 255, d.length & 255, d.length >> 8, ...d, sum(d), 0xf4]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let port, reader, writer, buf = [], text = '', idx = 0, pending = null, queue = [], on = false, modeOk = null, closing = null, misses = 0;
  const api = {onSensors:null, onState:null, get on() { return on; }};
  const M = 'halo.motion_sensor.';
  const Q = {
    pads:'[halo.button.is_pressed(),' + [0,1,2,3].map(i => `halo.touchpad${i}.is_touched()`).join() + ']',
    mic:`[halo.microphone.get_loudness('maximum'),${M}is_shaked(),${M}get_shake_strength()]`,
    tilt:`[${M}is_tilted_left(),${M}is_tilted_right(),${M}is_arrow_up(),${M}is_arrow_down()]` };
  const order = ['pads','mic','pads','tilt']; let turn = 0;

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
    idx = idx % 65535 + 1; const b = [...new TextEncoder().encode(code)];
    if (b.length > 220) throw new Error('명령이 너무 깁니다');
    const reply = new Promise(res => { pending = {idx, done:res}; });
    await writer.write(frame([0x28, 1, idx & 255, idx >> 8, b.length & 255, b.length >> 8, ...b]));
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
          const k = order[turn++ % order.length], v = await exchange(Q[k]); lastPoll = performance.now();
          if (v && on) api.onSensors(k, v);
        }
      } catch (e) { if (on) api.disconnect(e.message); }
    }
  }
  api.send = (code, ms) => on ? new Promise(res => queue.push({code, ms, res})) : Promise.resolve(null);
  api.drain = async () => { while (on && queue.length > 2) await wait(5); };
  api.clear = () => { for (const j of queue) j.res(null); queue = []; };
  api.connect = async () => {
    port = await navigator.serial.requestPort({filters:[{usbVendorId:0x1a86}]});
    closing = null; buf = []; text = ''; misses = 0; queue = [];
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
      let live = false;
      for (let t = 0; t < 8 && !live; t++) {
        const ok = new Promise(r => { modeOk = v => { if (v === 1) r(true); }; });
        await writer.write(frame([0x0d, 0, 1]));
        live = await Promise.race([ok, wait(1000).then(() => false)]);
      }
      if (!live) throw new Error('보드가 실시간 모드로 바뀌지 않았습니다');
      // 실제로 명령을 받는지 확인한 뒤에만 '연결됨'으로 표시한다
      modeOk = null; on = true;
      let alive = false;
      for (let t = 0; t < 3 && !alive; t++) { try { alive = await exchange('1+1') === 2; } catch {} }
      if (!alive) throw new Error('보드가 명령에 답하지 않습니다');
      misses = 0; api.onState(true, '보드 연결됨'); pump();
    } catch (e) { await api.disconnect(); throw e; }
  };
  api.disconnect = async (why) => {
    if (closing) return closing;
    return closing = (async () => {
      on = false; pending?.done('{"ret":None}'); pending = null; api.clear();
      try { await port.setSignals({dataTerminalReady:false, requestToSend:true}); await wait(150); await port.setSignals({dataTerminalReady:false, requestToSend:false}); } catch {}
      try { await reader?.cancel(); } catch {} try { reader?.releaseLock(); } catch {} try { writer?.releaseLock(); } catch {}
      try { await port.close(); } catch {}
      reader = writer = null; api.onState(false, why || '보드 연결을 끊었습니다', !!why);
    })();
  };
  return api;
})();
