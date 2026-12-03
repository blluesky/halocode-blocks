// 블록 정의 + JS(가상 보드) / 파이썬(할로코드) 변환
const jsGen = javascript.javascriptGenerator, pyGen = python.pythonGenerator;
const AT = 99; // 항상 괄호를 붙이지 않는 함수 인자 순위
const COLORS = [['🔴 빨강','red'],['🟠 주황','orange'],['🟡 노랑','yellow'],['🟢 초록','green'],['🩵 하늘','cyan'],['🔵 파랑','blue'],['🟣 보라','purple'],['⚪ 하양','white'],['⚫ 끔','black']];
const RGB = {red:[255,0,0],orange:[255,90,0],yellow:[255,210,0],green:[0,255,0],cyan:[0,255,255],blue:[0,0,255],purple:[160,0,255],white:[255,255,255],black:[0,0,0]};
const PINS = ['0','1','2','3'].map(x => [x, x]);
const dd = (name, options) => ({type:'field_dropdown', name, options});
const num = name => ({type:'input_value', name, check:'Number'});
const D = [
 // 이벤트(모자) 블록
 ['ev_start','시작했을 때',[],'hat',45],
 ['ev_button','파란 버튼을 눌렀을 때',[],'hat',45],
 ['ev_touch','터치 패드 %1 을 만졌을 때',[dd('P',PINS)],'hat',45],
 ['ev_motion','보드를 %1 때',[dd('M',[['흔들었을','shaked'],['왼쪽으로 기울였을','tilted_left'],['오른쪽으로 기울였을','tilted_right'],['화살표를 위로 세웠을','arrow_up'],['화살표를 아래로 세웠을','arrow_down']])],'hat',45],
 ['ev_loud','소리 크기가 %1 보다 커졌을 때',[{type:'field_number',name:'N',value:50,min:0,max:100}],'hat',45],
 // LED
 ['led_all','모든 LED를 %1 으로 켜기',[dd('C',COLORS)],'st',210],
 ['led_all_rgb','모든 LED 켜기 빨강 %1 초록 %2 파랑 %3',[num('R'),num('G'),num('B')],'st',210],
 ['led_one','%1 번 LED를 %2 으로 켜기',[num('I'),dd('C',COLORS)],'st',210],
 ['led_one_off','%1 번 LED 끄기',[num('I')],'st',210],
 ['led_ring','LED 12개 %1%2%3%4%5%6%7%8%9%10%11%12',Array.from({length:12},(_,i)=>dd('C'+i,COLORS)),'st',210],
 ['led_anim','LED 효과 %1 보여주기',[dd('A',[['무지개','rainbow'],['유성','meteor'],['물보라','spoondrift'],['반딧불','firefly']])],'st',210],
 ['led_off','모든 LED 끄기',[],'st',210],
 // 센서
 ['se_button','버튼이 눌렸는가?',[],'Boolean',170],
 ['se_touch','터치 패드 %1 을 만지고 있는가?',[dd('P',PINS)],'Boolean',170],
 ['se_loud','소리 크기 (0~100)',[],'Number',170],
 ['se_motion','보드가 %1 ?',[dd('M',[['흔들리는가','is_shaked'],['왼쪽으로 기울었는가','is_tilted_left'],['오른쪽으로 기울었는가','is_tilted_right'],['화살표가 위인가','is_arrow_up'],['화살표가 아래인가','is_arrow_down']])],'Boolean',170],
 ['se_shake','흔들림 세기 (0~100)',[],'Number',170],
 ['se_timer','타이머 (초)',[],'Number',170],
 ['se_timer_reset','타이머 초기화',[],'st',170],
 // 핀
 ['pin_write','핀 %1 디지털 출력 %2',[dd('P',PINS),dd('V',[['켜기 (1)','1'],['끄기 (0)','0']])],'st',20],
 ['pin_pwm','핀 %1 세기 출력 %2 (0~1023)',[dd('P',PINS),num('V')],'st',20],
 ['pin_servo','핀 %1 서보모터 각도 %2',[dd('P',PINS),num('V')],'st',20],
 ['pin_read','핀 %1 디지털 값',[dd('P',PINS)],'Number',20],
 ['pin_analog','핀 %1 전압 값 (0~3300)',[dd('P',PINS)],'Number',20],
 // 제어
 ['ct_wait','%1 초 기다리기',[num('S')],'st',120],
];
for (const [type, text, args, kind, colour] of D) {
  const j = {type, message0:text, args0:args, colour, inputsInline:true};
  if (kind === 'st') { j.previousStatement = null; j.nextStatement = null; }
  else if (kind === 'hat') { j.nextStatement = null; j.hat = 'cap'; }
  else j.output = kind;
  Blockly.Blocks[type] = { init() { this.jsonInit(j); } };
}
Blockly.Blocks.led_graph = { init() { this.jsonInit({message0:'LED를 %1 퍼센트만큼 켜기',args0:[num('N')],previousStatement:null,nextStatement:null,colour:210,inputsInline:true}); } };
Blockly.Blocks.ct_forever = { init() { this.jsonInit({message0:'계속 반복하기 %1',args0:[{type:'input_statement',name:'DO'}],previousStatement:null,colour:120}); } };

jsGen.addReservedWords('api');
pyGen.addReservedWords('halo,event,time');
let MOD = 'halo';
const f = (b, n) => b.getFieldValue(n);
const jv = (b, n, d='0') => jsGen.valueToCode(b, n, AT) || d;
const pv = (b, n, d='0') => pyGen.valueToCode(b, n, AT) || d;
const pi = (b, n, d='0') => { const v = pv(b, n, d); return /^\d+$/.test(v) ? v : `int(${v})`; };
function st(type, js, py) { jsGen.forBlock[type] = b => js(b) + ';\n'; pyGen.forBlock[type] = b => py(b) + '\n'; }
function val(type, js, py) { jsGen.forBlock[type] = b => [js(b), javascript.Order.FUNCTION_CALL]; pyGen.forBlock[type] = b => [py(b), python.Order.FUNCTION_CALL]; }
const ring = b => Array.from({length:12},(_,i)=>f(b,'C'+i));
st('led_all', b => `api.all(${RGB[f(b,'C')]})`, b => `${MOD}.led.show_all(${RGB[f(b,'C')].join(', ')})`);
st('led_all_rgb', b => `api.all(${jv(b,'R')}, ${jv(b,'G')}, ${jv(b,'B')})`, b => `${MOD}.led.show_all(${pi(b,'R')}, ${pi(b,'G')}, ${pi(b,'B')})`);
st('led_one', b => `api.one(${jv(b,'I','1')}, ${RGB[f(b,'C')]})`, b => `${MOD}.led.show_single(${pi(b,'I','1')}, ${RGB[f(b,'C')].join(', ')})`);
st('led_one_off', b => `api.one(${jv(b,'I','1')}, 0, 0, 0)`, b => `${MOD}.led.off_single(${pi(b,'I','1')})`);
st('led_ring', b => `api.ring(${JSON.stringify(ring(b))})`, b => `${MOD}.led.show_ring('${ring(b).join(' ')}')`);
st('led_graph', b => `api.graph(${jv(b,'N')})`, b => `${MOD}.led.ring_graph(${pi(b,'N')})`);
st('led_anim', b => `await api.anim('${f(b,'A')}')`, b => `${MOD}.led.show_animation('${f(b,'A')}')`);
st('led_off', () => 'api.all(0, 0, 0)', () => `${MOD}.led.off_all()`);
val('se_button', () => 'api.button()', () => `${MOD}.button.is_pressed()`);
val('se_touch', b => `api.touch(${f(b,'P')})`, b => `${MOD}.touchpad${f(b,'P')}.is_touched()`);
val('se_loud', () => 'api.loud()', () => `${MOD}.microphone.get_loudness("maximum")`);
val('se_motion', b => `api.motion('${f(b,'M')}')`, b => `${MOD}.motion_sensor.${f(b,'M')}()`);
val('se_shake', () => 'api.shake()', () => `${MOD}.motion_sensor.get_shake_strength()`);
val('se_timer', () => 'api.timer()', () => `${MOD}.get_timer()`);
st('se_timer_reset', () => 'api.resetTimer()', () => `${MOD}.reset_timer()`);
st('pin_write', b => `api.pinOut(${f(b,'P')}, '디지털 ', ${f(b,'V')}, 1)`, b => `${MOD}.pin${f(b,'P')}.write_digital(${f(b,'V')})`);
st('pin_pwm', b => `api.pinOut(${f(b,'P')}, '세기 ', ${jv(b,'V')}, 1023)`, b => `${MOD}.pin${f(b,'P')}.write_analog(${pi(b,'V')})`);
st('pin_servo', b => `api.pinOut(${f(b,'P')}, '서보 ', ${jv(b,'V')}, 180)`, b => `${MOD}.pin${f(b,'P')}.servo_write(${pi(b,'V')})`);
val('pin_read', b => `(await api.pinDigital(${f(b,'P')}))`, b => `${MOD}.pin${f(b,'P')}.read_digital()`);
val('pin_analog', b => `(await api.pinAnalog(${f(b,'P')}))`, b => `${MOD}.pin${f(b,'P')}.read_analog()`);
st('ct_wait', b => `await api.sleep(${jv(b,'S')})`, b => `time.sleep(${pv(b,'S')})`);
jsGen.forBlock.ct_forever = b => `while (true) {\n${jsGen.statementToCode(b,'DO')}  await api.tick();\n}\n`;
pyGen.forBlock.ct_forever = b => `while True:\n${pyGen.statementToCode(b,'DO')}${pyGen.INDENT}time.sleep(0.01)\n`;
// 기본 변환은 MicroPython에 없을 수 있는 numbers 모듈을 쓰므로 단순하게 바꾼다
pyGen.forBlock.math_change = b => { const v = pyGen.getVariableName(f(b,'VAR')); return `${v} = ${v} + ${pv(b,'DELTA')}\n`; };

const evKey = b => ({ev_start:'start', ev_button:'button_pressed', ev_touch:`touchpad${f(b,'P')}_active`, ev_motion:f(b,'M'), ev_loud:'loud'})[b.type];
function hats(ws) { return ws.getTopBlocks(true).filter(b => b.type.startsWith('ev_') && b.isEnabled()); }
const usedVars = (ws, g) => Blockly.Variables.allUsedVarModels(ws).map(v => g.getVariableName(v.getId()));
function genJS(ws) {
  jsGen.STATEMENT_PREFIX = 'api.step(%1);\n';
  jsGen.INFINITE_LOOP_TRAP = 'await api.tick();\n';
  jsGen.init(ws);
  const vars = usedVars(ws, jsGen);
  if (vars.length) jsGen.definitions_.variables = 'var ' + vars.map(v => v + ' = 0').join(', ') + ';';
  let c = '';
  for (const h of hats(ws)) c += `api.on('${evKey(h)}', ${h.type === 'ev_loud' ? f(h,'N') : 0}, async () => {\n${jsGen.blockToCode(h.getNextBlock())}});\n`;
  return jsGen.finish(c);
}
function genPy(ws, mod) {
  MOD = mod;
  pyGen.init(ws);
  const vars = usedVars(ws, pyGen);
  if (vars.length) pyGen.definitions_.variables = vars.map(v => v + ' = 0').join('\n');
  let c = '', n = 0;
  for (const h of hats(ws)) {
    const dec = h.type === 'ev_loud' ? `greater_than(${f(h,'N')}, "microphone")` : evKey(h);
    const body = (vars.length ? `global ${vars.join(', ')}\n` : '') + (pyGen.blockToCode(h.getNextBlock()) || 'pass\n');
    c += `@event.${dec}\ndef on_event_${++n}():\n${pyGen.prefixLines(body, pyGen.INDENT)}\n`;
  }
  return `import ${mod}\nimport event\nimport time\n\n` + pyGen.finish(c).trim() + '\n';
}

const s = n => ({shadow:{type:'math_number',fields:{NUM:n}}});
const B = (type, inputs) => ({kind:'block', type, ...(inputs && {inputs})});
const cat = (name, colour, ...contents) => ({kind:'category', name, colour, contents});
const TOOLBOX = {kind:'categoryToolbox', contents:[
 cat('이벤트',45,B('ev_start'),B('ev_button'),B('ev_touch'),B('ev_motion'),B('ev_loud')),
 cat('LED',210,B('led_all'),B('led_all_rgb',{R:s(255),G:s(0),B:s(0)}),B('led_one',{I:s(1)}),B('led_one_off',{I:s(1)}),B('led_ring'),B('led_graph',{N:s(50)}),B('led_anim'),B('led_off')),
 cat('센서',170,B('se_button'),B('se_touch'),B('se_loud'),B('se_motion'),B('se_shake'),B('se_timer'),B('se_timer_reset')),
 cat('핀',20,B('pin_write'),B('pin_pwm',{V:s(512)}),B('pin_servo',{V:s(90)}),B('pin_read'),B('pin_analog')),
 cat('제어',120,B('ct_wait',{S:s(1)}),B('controls_repeat_ext',{TIMES:s(10)}),B('ct_forever'),B('controls_if'),B('controls_ifelse'),B('controls_whileUntil')),
 cat('연산',230,B('math_number'),B('math_arithmetic',{A:s(1),B:s(1)}),B('math_random_int',{FROM:s(1),TO:s(12)}),B('logic_compare',{A:s(1),B:s(1)}),B('logic_operation'),B('logic_negate'),B('logic_boolean')),
 {kind:'category',name:'변수',colour:330,custom:'VARIABLE'},
]};
const nx = (...bs) => bs.reduceRight((n, b) => ({...b, ...(n && {next:{block:n}})}), null);
const b = (type, fields, inputs) => ({type, fields, inputs});
const stack = (y, ...bs) => ({...nx(...bs), x:40, y});
const inp = (o) => ({block:o});
const EXAMPLES = {
 '버튼을 누르면 무지개': [stack(40,b('ev_start'),b('led_all',{C:'blue'})), stack(170,b('ev_button'),b('led_anim',{A:'rainbow'}),b('led_off'))],
 '소리 크기 막대': [stack(40,b('ev_start'),b('ct_forever',{}, {DO:inp(b('led_graph',{}, {N:inp(b('se_loud'))}))}))],
 '터치 패드 색 바꾸기': ['red','green','blue','yellow'].map((c,i)=>stack(40+i*130,b('ev_touch',{P:String(i)}),b('led_all',{C:c}))),
 '흔들면 주사위': [stack(40,b('ev_motion',{M:'shaked'}),b('led_off'),b('led_one',{C:'yellow'},{I:inp({type:'math_random_int',inputs:{FROM:s(1),TO:s(12)}})}))],
};
