'use strict';

const $ = id => document.getElementById(id);
const advanced = new URLSearchParams(location.search).get('stufe') === '7-10';
const board = $('board');
const plan = $('plan');
const defaultSize = {width: 760, height: 490};
const maxBoardSize = 2000;
const boardSize = (circuit = state) => circuit.size ?? defaultSize;
const colors = {red: '#a43936', blue: '#225aaf', black: '#223341', green: '#227858'};
const partPrefixes = {
  battery: 'B', supply: 'NG', lamp: 'L', switch: 'S', changeover: 'W', button: 'T',
  voltmeter: 'V', ammeter: 'A', coil: 'SP', junction: 'K', buzzer: 'SU', motor: 'M',
  fuse: 'F', sample: 'P', resistor: 'R',
};
const blank = () => ({parts: [], wires: [], tripped: false});
const copy = value => JSON.parse(JSON.stringify(value));
let state = blank();
let baseline = blank();
let mode = 'frei';
let pendingType;
let pendingPort;
let cableCorners = [];
let junctionTool = false;
let selected;
let drag;
let cableDrag;
let suppressCableClick = false;
let held;
const back = [];
const forward = [];
const limited = {battery: 1, lamp: 3, switch: 2};
let customTask;
const lampOn = (result, id) => (result.power[id] ?? 0) > .035;
const lamps = circuit => circuit.parts.filter(part => part.type === 'lamp');
const switches = circuit => circuit.parts.filter(part => part.type === 'switch');
const lit = circuit => lamps(circuit).filter(part => lampOn(solveCircuit(circuit.parts, circuit.wires), part.id)).length;

function preset(problem = '') {
  const parts = [
    {id: 1, type: 'battery', x: 340, y: 120, r: 0},
    {id: 2, type: 'lamp', x: 590, y: 310, r: 90},
    {id: 3, type: 'switch', x: 155, y: 310, r: 90, on: problem !== 'off'},
  ];
  if (problem === 'broken') parts[1].broken = true;
  const wires = [
    {a: '1:0', b: '3:0', color: 'red'},
    {a: '3:1', b: '2:1', color: 'black'},
    {a: '2:0', b: '1:1', color: 'blue'},
  ];
  if (problem === 'missing') wires.pop();
  if (problem === 'short') {
    wires.push({a: '1:0', b: '1:1', color: 'green',
      points: [{x: 280, y: 120}, {x: 280, y: 60}, {x: 400, y: 60}, {x: 400, y: 120}]});
  }
  return {parts, wires, tripped: false};
}

function truthTable(circuit, expected) {
  const inputs = switches(circuit);
  const bulbs = lamps(circuit);
  if (inputs.length !== 2 || bulbs.length !== 1) return 'Verwende genau zwei Hebelschalter und eine Lampe.';
  for (const [a, b] of [[false, false], [false, true], [true, false], [true, true]]) {
    const result = solveCircuit(circuit.parts, circuit.wires, {switches: {[inputs[0].id]: a, [inputs[1].id]: b}});
    if (result.tripped) return 'Bei einer Schalterstellung löst die Sicherung aus. Prüfe, ob die Pole direkt verbunden sind.';
    if (lampOn(result, bulbs[0].id) !== expected(a, b)) {
      return 'Prüfe diese Stellung: erster Schalter ' + (a ? 'zu' : 'offen') + ', zweiter Schalter ' + (b ? 'zu' : 'offen') + '.';
    }
  }
  return '';
}

function outage(circuit, remaining) {
  if (lamps(circuit).length !== 2 || lit(circuit) !== 2) return 'Bring zuerst genau zwei Lampen zum Leuchten.';
  for (const bulb of lamps(circuit)) {
    const variant = copy(circuit);
    variant.parts.find(part => part.id === bulb.id).broken = true;
    if (lit(variant) !== remaining) return 'Prüfe, was beim Ausfall einer der beiden Lampen passiert.';
  }
  return '';
}

function controlledLoad(circuit, inputType, loadType) {
  const control = circuit.parts.find(part => part.type === inputType);
  const load = circuit.parts.find(part => part.type === loadType);
  if (!control || !load) return 'Setze die beiden im Auftrag genannten Bauteile ein.';
  const test = on => solveCircuit(circuit.parts, circuit.wires, {switches: {[control.id]: on}});
  const open = test(false), closed = test(true);
  return !open.tripped && !closed.tripped && !lampOn(open, load.id) && lampOn(closed, load.id)
    ? '' : 'Prüfe, ob das Bedienelement den Verbraucher ein- und ausschaltet.';
}

function stairs(circuit) {
  const controls = circuit.parts.filter(part => part.type === 'changeover');
  const bulb = lamps(circuit)[0];
  if (controls.length !== 2 || !bulb) return 'Verwende zwei Wechselschalter und eine Lampe.';
  const cases = [[false, false], [false, true], [true, false], [true, true]].map(([a,b]) =>
    solveCircuit(circuit.parts, circuit.wires, {switches: {[controls[0].id]: a, [controls[1].id]: b}}));
  const values = cases.map(result => lampOn(result, bulb.id));
  return cases.every(result => !result.tripped) && values[0] === values[3] && values[1] === values[2] && values[0] !== values[1]
    ? '' : 'Das Umlegen jedes einzelnen Schalters soll den Lampenzustand ändern.';
}

function limitedCheck(circuit) {
  const inputs = switches(circuit);
  const bulbs = lamps(circuit);
  if (inputs.length !== 2 || bulbs.length !== 3) return 'Du brauchst zwei Hebelschalter und drei Lampen.';
  const group = {};
  for (const [a, b] of [[false, false], [true, false], [false, true], [true, true]]) {
    const result = solveCircuit(circuit.parts, circuit.wires, {switches: {[inputs[0].id]: a, [inputs[1].id]: b}});
    if (result.tripped) return 'Prüfe auf einen Kurzschluss in einer der Schalterstellungen.';
    group[Number(a) + '' + Number(b)] = bulbs.filter(bulb => lampOn(result, bulb.id)).map(bulb => bulb.id);
  }
  const separate = group['10'].every(id => !group['01'].includes(id));
  return group['00'].length === 0 && group['11'].length === 3 && separate &&
    [group['10'].length, group['01'].length].sort().join() === '1,2' ? '' : 'Prüfe beide Schalter einzeln. Eine Lampe soll nur zum einen Schalter gehören, die beiden anderen nur zum anderen.';
}

function measurementSetup(types, pairs) {
  const positions = [[380, 100, 180], [560, 240, 90], [380, 380, 180], [200, 245, 90]];
  const parts = types.map((type, index) => ({
    id: index + 1, type, x: positions[index][0], y: positions[index][1],
    r: positions[index][2],
    ...(type === 'supply' ? {volts: 6} : {}),
    ...(type === 'coil' ? {turns: 100} : {}),
    ...(type === 'voltmeter' ? {x: 680, y: 240, r: 90} : {}),
  }));
  const corners = {
    '1:0/2:0': [{x: 560, y: 100}],
    '1:1/2:1': [{x: 200, y: 100}, {x: 200, y: 380}, {x: 560, y: 380}],
    '2:1/3:0': [{x: 560, y: 380}],
    '3:1/1:1': [{x: 200, y: 380}, {x: 200, y: 100}],
  };
  if (types[3] === 'ammeter') {
    parts[3].r = 270;
    corners['3:1/4:0'] = [{x: 200, y: 380}];
    corners['4:1/1:1'] = [{x: 200, y: 100}];
  }
  const wires = pairs.map(([a, b]) => ({a, b, color: 'black', points: corners[a+'/'+b] ?? []}));
  return {parts, wires, tripped: false};
}

function measured(circuit, type, quantity) {
  const meter = circuit.parts.find(part => part.type === type);
  return Math.abs(solveCircuit(circuit.parts, circuit.wires).readings[meter?.id]?.[quantity] ?? 0);
}

const measurementTasks = [
  ['Spannung messen', 'Verbinde das Voltmeter parallel mit R1. Miss die Spannung bei 6 V am Netzgerät. Stelle danach 9 V ein und vergleiche.', 'Verbinde jede Buchse des Voltmeters mit einer anderen Seite von R1. Bei 9 V sollte die gemessene Spannung knapp unter 9 V liegen.',
    () => measurementSetup(['supply', 'resistor', 'voltmeter'], [['1:0','2:0'], ['1:1','2:1']]),
    circuit => measured(circuit, 'voltmeter', 'volts') > 8.8 && measured(circuit, 'voltmeter', 'volts') < 9
      ? '' : 'Prüfe die Anschlüsse und stelle das Netzgerät auf 9 V.'],
  ['Stromstärke messen', 'Schließe den Stromkreis, indem du A1 in die Lücke einbaust. Miss die Stromstärke durch R1 bei 6 V und 100 Ω. Gib sie auch in Ampere an.', 'Das Amperemeter muss in Reihe liegen. Der Messwert sollte ungefähr 60 mA betragen.',
    () => measurementSetup(['supply', 'resistor', 'ammeter'], [['1:0','2:0']]),
    circuit => Math.abs(measured(circuit, 'ammeter', 'amps') - .06) < .001 ? '' : 'Führe den Strom durch R1 und A1 und prüfe den Messwert.'],
  ['Widerstand verdoppeln', 'Miss die Stromstärke bei 100 Ω. Berechne, wie groß sie bei 200 Ω sein sollte. Stelle R1 auf 200 Ω und vergleiche mit der Messung.', 'Bei gleicher Spannung und doppeltem Widerstand erwartest du ungefähr die halbe Stromstärke.',
    () => measurementSetup(['supply', 'resistor', 'ammeter'], [['1:0','2:0'], ['2:1','3:0'], ['3:1','1:1']]),
    circuit => circuit.parts.some(part => part.type === 'resistor' && resistance(part) === 200) &&
      Math.abs(measured(circuit, 'ammeter', 'amps') - .03) < .001 ? '' : 'Stelle R1 auf 200 Ω und kontrolliere A1.'],
];
const coilTasks = [
  ['Spule im Gleichstromkreis', 'Miss den Strom bei 100 Windungen. Stelle danach 300 Windungen ein. Berechne mit R = U ÷ I den Widerstand der Spule für beide Einstellungen.', 'Wähle die Spule aus, um die Windungen zu ändern. Verwende ihre gemessene Spannung und rechne mA vor dem Teilen in A um.',
    () => measurementSetup(['supply', 'coil', 'ammeter', 'voltmeter'], [['1:0','2:0'], ['2:1','3:0'], ['3:1','1:1'], ['4:0','2:0'], ['4:1','2:1']]),
    circuit => circuit.parts.some(part => part.type === 'coil' && windingCount(part) === 300) &&
      Math.abs(measured(circuit, 'ammeter', 'amps') - .326) < .005 ? '' : 'Prüfe 300 Windungen und die Strommessung in Reihe.'],
  ['Zwei Widerstände vergleichen', 'Miss bei 6 V den Gesamtstrom mit zwei Widerständen zu je 100 Ω in Reihe. Baue sie anschließend parallel und miss erneut. Erkläre den Unterschied mit dem Gesamtwiderstand.', 'In Reihe ergeben die beiden Widerstände 200 Ω. Parallel sind es 50 Ω. A1 gehört in die gemeinsame Zuleitung.',
    () => measurementSetup(['supply', 'resistor', 'resistor', 'ammeter'], [['1:0','2:0'], ['2:1','3:0'], ['3:1','4:0'], ['4:1','1:1']]),
    circuit => Math.abs(measured(circuit, 'ammeter', 'amps') - .119) < .003 ? '' : 'Prüfe, ob beide Widerstände eigene Zweige haben und A1 den Gesamtstrom misst.'],
];

const tasksByMode = {
  forschen: [
    ['Es werde Licht!', 'Vermute, welche Verbindungen fehlen. Baue einen geschlossenen Stromkreis und halte fest, wann die Lampe leuchtet.', 'Verbinde jeden Pol der Batterie mit einer anderen Buchse der Lampe.', null, circuit => lit(circuit) ? '' : 'Die Lampe leuchtet noch nicht. Verfolge beide Leitungen.'],
    ['Licht an, Licht aus', 'Baue einen Hebelschalter ein. Erkläre, was sich beim Öffnen ändert.', 'Setze den Schalter in eine Leitung zwischen Batterie und Lampe.', null, circuit => {
      const input = switches(circuit)[0];
      const bulb = lamps(circuit)[0];
      if (!input || !bulb) return 'Setze einen Schalter und eine Lampe ein.';
      const test = on => solveCircuit(circuit.parts, circuit.wires, {switches: {[input.id]: on}});
      return !lampOn(test(false), bulb.id) && lampOn(test(true), bulb.id) ? '' : 'Vergleiche, ob der Schalter beide Zustände der Lampe steuert.';
    }],
    ['Die Klingel', 'Steuere den Summer mit einem Taster. Prüfe, wann die Anzeige am Summer erscheint.', 'Halte „Drücken“ am Taster kurz fest. Der Summer wird in dieser Simulation sichtbar angezeigt.', null, circuit => controlledLoad(circuit, 'button', 'buzzer')],
    ['Zwei Lampen in Reihe', 'Setze zwei Lampen hintereinander. Prüfe den Aufbau mit zwei intakten Lampen. Unterbrich danach einen Glühfaden und beobachte die andere Lampe.', 'In einem unverzweigten Weg fließt der Strom durch beide Lampen.', null, circuit => outage(circuit, 0)],
    ['Zwei Lampen parallel', 'Baue zwei Zweige. Unterbrich anschließend in einem Zweig den Glühfaden.', 'Jede Lampe braucht einen eigenen Weg zwischen denselben beiden Knoten.', null, circuit => outage(circuit, 1)],
    ['Materialprobe', 'Setze eine Materialprobe in eine Leitung ein. Vergleiche Kupfer, Graphit und Kunststoff.', 'Markiere die Probe und wähle das Material unten aus.', null, circuit => circuit.parts.some(part => part.type === 'sample' && (solveCircuit(circuit.parts, circuit.wires).power[part.id] ?? 0) > 1e-6) ? '' : 'Teste zuerst einen Leiter in einem geschlossenen Stromkreis.'],
  ],
  detektiv: [
    ['Der verschwundene Draht', 'Eine Lampe bleibt dunkel. Finde die unterbrochene Verbindung.', 'Verfolge die Leitungen an den Buchsen der Lampe.', 'missing'],
    ['Der offene Kontakt', 'Eine Lampe bleibt dunkel. Prüfe die beweglichen Bauteile.', 'Schau auf die Stellung des Hebels.', 'off'],
    ['Der kaputte Glühfaden', 'Alle Kabel sind gesteckt. Prüfe die Lampe.', 'Wähle die Lampe aus und repariere den Glühfaden.', 'broken'],
    ['Der Kurzschluss', 'Die virtuelle Sicherung löst aus. Entferne die falsche Verbindung.', 'Suche den direkten Draht zwischen den Batteriepolen. Setze danach die Sicherung zurück.', 'short'],
  ].map(task => [...task, circuit => lit(circuit) ? '' : 'Die Lampe bleibt dunkel. Verfolge den Weg zwischen den Polen noch einmal.']),
  challenge: [
    ['Zwei müssen zustimmen', 'Eine Lampe soll genau dann leuchten, wenn beide Hebelschalter geschlossen sind.', 'Wie viele Wege bleiben offen, wenn ein Schalter geöffnet ist?', null, circuit => truthTable(circuit, (a, b) => a && b)],
    ['Einer reicht', 'Eine Lampe soll leuchten, wenn mindestens einer der beiden Hebelschalter geschlossen ist.', 'Überlege, wie zwei getrennte Wege zur Lampe aussehen könnten.', null, circuit => truthTable(circuit, (a, b) => a || b)],
    ['Treppenhauslicht', 'Steuere eine Lampe mit zwei Wechselschaltern. Jeder Schalter soll die Lampe aus jeder Ausgangslage umschalten können.', 'Verbinde die beiden umschaltbaren Ausgänge mit den entsprechenden Buchsen am anderen Wechselschalter.', null, stairs],
  ],
  kiste: [
    ['Zimmerbeleuchtung', 'Baue mit 1 Batterie, 3 Lampen, 2 Hebelschaltern und höchstens 8 Kabeln eine Beleuchtung. Ein Schalter steuert zwei Lampen zusammen, der andere die dritte unabhängig.', 'Plane zwei getrennte Wege und teste erst einen davon.', null, limitedCheck],
  ],
  messen: measurementTasks,
  vertiefen: coilTasks,
};

function updateTask() {
  const list = tasksByMode[mode];
  const task = list?.[Number($('tasks').value)];
  $('task-panel').hidden = !task;
  if (!task) return;
  $('task-title').textContent = task[0];
  $('task-text').textContent = task[1];
  $('task-hint').textContent = task[2];
  $('task-help').open = false;
  $('task-result').textContent = '';
}

function updateMode(next) {
  if (next === 'eigene' && mode !== next) {
    baseline = copy(customTask.circuit);
    state = copy(baseline);
    selected = pendingPort = pendingType = undefined;
    back.length = forward.length = 0;
  }
  mode = next;
  for (const button of $('modes').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  $('tasks').replaceChildren(...(tasksByMode[mode] ?? []).map((task, index) => new Option(task[0], index)));
  updateTask();
  render();
}
$('modes').addEventListener('click', event => {
  const button = event.target.closest('button[data-mode]');
  if (button) updateMode(button.dataset.mode);
});
$('tasks').addEventListener('change', updateTask);
$('start-task').addEventListener('click', () => {
  const task = tasksByMode[mode][Number($('tasks').value)];
  const setup = task[3];
  baseline = mode === 'eigene' ? copy(customTask.circuit) : typeof setup === 'function' ? setup() : setup ? preset(setup) : blank();
  replace(copy(baseline));
  $('task-result').textContent = 'Der Versuchsaufbau ist geladen.';
});
$('check-task').addEventListener('click', () => {
  if (state.tripped) {
    $('task-result').textContent = 'Setze nach der Fehlerbehebung zuerst die virtuelle Sicherung zurück.';
    return;
  }
  const task = tasksByMode[mode][Number($('tasks').value)];
  const stockInvalid = mode === 'kiste' && (state.wires.length > 8 || state.parts.some(part => !part.inline && (
    !limited[part.type] || state.parts.filter(item => item.type === part.type).length > limited[part.type])));
  $('task-result').textContent = stockInvalid ? 'Verwende nur die Bauteile und Kabel aus der Experimentierkiste.' :
    task[4](state) || 'Deine Schaltung erfüllt den Auftrag. Halte deine Beobachtung im Protokoll fest.';
});

function note(text) { $('action-note').textContent = text; }
function record(snapshot = copy(state)) {
  back.push(snapshot);
  if (back.length > 50) back.shift();
  forward.length = 0;
}
function replace(next) {
  record();
  state = next;
  selected = pendingPort = pendingType = undefined;
  render();
}
function edit(action) {
  record();
  action();
  render();
}
function history(source, destination) {
  if (!source.length) return;
  destination.push(copy(state));
  state = source.pop();
  pendingPort = selected = undefined;
  render();
}
function canAdd(type) {
  return state.parts.length < 24 && (mode !== 'kiste' ||
    state.parts.filter(part => part.type === type).length < (limited[type] ?? 0)) &&
    (mode !== 'eigene' || state.parts.filter(part => part.type === type).length < customTask.stock[type]);
}
const grid = 20;
const snap = value => Math.round(value / grid) * grid;
function snappedPoint(point) {
  const {width, height} = boardSize();
  return {x: Math.max(grid, Math.min(width - grid, snap(point.x))), y: Math.max(grid, Math.min(height - grid, snap(point.y)))};
}
function wireLimit() {
  return mode === 'kiste' ? 8 : mode === 'eigene' ? customTask.maxWires : 48;
}
function place(type, point, original = {}) {
  if (!canAdd(type)) {
    note('Für dieses Bauteil ist im aktuellen Aufbau kein Platz mehr.');
    return;
  }
  const id = Math.max(0, ...state.parts.map(part => part.id)) + 1;
  pendingType = pendingPort = undefined;
  selected = {part: id};
  edit(() => state.parts.push({id, type, ...point, r: 0, on: false,
    ...(type === 'sample' ? {material: original.material ?? 'Kupfer'} : {}),
    ...(type === 'supply' ? {volts: sourceVoltage(original.type ? original : {type})} : {}),
    ...(type === 'resistor' ? {ohms: resistance(original)} : {}),
    ...(type === 'coil' ? {turns: windingCount(original)} : {})}));
  note(circuitParts[type].name + ' eingesetzt.');
}
function pointAt(event) {
  const bounds = board.getBoundingClientRect();
  const {width, height} = boardSize();
  return {x: (event.clientX - bounds.left) * width / bounds.width, y: (event.clientY - bounds.top) * height / bounds.height};
}
function clampPoint({x, y}, {width, height} = boardSize()) {
  return {x: Math.max(64, Math.min(width - 64, x)), y: Math.max(63, Math.min(height - 63, y))};
}
function terminal(part, port) {
  const [x, y] = portPosition(part.type, port);
  const angle = part.r * Math.PI / 180;
  return {x: part.x + Math.round(x * Math.cos(angle) - y * Math.sin(angle)),
    y: part.y + Math.round(x * Math.sin(angle) + y * Math.cos(angle))};
}
function endpoint(id) {
  const [part, port] = id.split(':').map(Number);
  return terminal(state.parts.find(item => item.id === part), port);
}
function connect(id) {
  if (!pendingPort || id === pendingPort) {
    pendingPort = pendingPort ? undefined : id;
    if (pendingPort) {
      const partId = Number(id.split(':')[0]);
      if (state.parts.some(part => part.id === partId && part.type === 'junction')) selected = {part: partId};
    }
    cableCorners = [];
    note(pendingPort ? 'Setze bei Bedarf Ecken am Raster oder wähle direkt die zweite Buchse.' : 'Buchsenauswahl aufgehoben.');
    render();
    return;
  }
  if (state.wires.some(wire => [wire.a, wire.b].includes(id) && [wire.a, wire.b].includes(pendingPort))) {
    note('Diese beiden Buchsen sind bereits verbunden.');
    return;
  }
  if (state.wires.length >= wireLimit()) {
    note('Alle verfügbaren Kabel sind bereits verwendet.');
    return;
  }
  const wire = {a: pendingPort, b: id, color: $('wire-color').value, points: cableCorners};
  cableCorners = [];
  pendingPort = undefined;
  edit(() => state.wires.push(wire));
  note('Kabel verbunden.');
}

function orthogonalPoints(start, corners, end) {
  const points = [start];
  for (const point of [...corners, end]) {
    const previous = points.at(-1);
    if (Math.abs(previous.x - point.x) > .001 && Math.abs(previous.y - point.y) > .001) {
      const mid = snap((previous.x + point.x) / 2);
      points.push({x: mid, y: previous.y}, {x: mid, y: point.y});
    }
    points.push(point);
  }
  return points;
}
function pathOf(points) {
  return points.map((point, index) => (index ? 'L' : 'M') + point.x + ' ' + point.y).join(' ');
}
function route(wire) {
  return orthogonalPoints(endpoint(wire.a), wire.points ?? [], endpoint(wire.b));
}
function addJunction(index, cursor) {
  if (state.wires.length >= wireLimit() || state.parts.length >= 24) {
    note('Für diese Abzweigung brauchst du noch Platz für einen Knoten und ein Kabelstück.');
    return;
  }
  const wire = state.wires[index];
  const points = route(wire);
  const segments = points.slice(1).map((b, i) => {
    const a = points[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 20) return null;
    const distance = cursor ? ((cursor.x - a.x) * dx + (cursor.y - a.y) * dy) / length : length / 2;
    const axisStart = Math.abs(dx) > Math.abs(dy) ? a.x : a.y;
    const direction = Math.sign(dx || dy);
    const along = (snap(axisStart + direction * distance) - axisStart) * direction;
    if (along < 8 || along > length - 8) return null;
    const point = {x: a.x + dx * along / length, y: a.y + dy * along / length};
    return {i, point, rank: cursor ? Math.hypot(cursor.x - point.x, cursor.y - point.y) : -length};
  }).filter(Boolean).sort((a, b) => a.rank - b.rank);
  const segment = segments[0];
  if (!segment || (cursor && segment.rank > 22)) {
    note('Wähle ein freies Stück Kabel mit etwas Abstand zu Buchsen und Ecken.');
    return;
  }
  const id = Math.max(0, ...state.parts.map(part => part.id)) + 1;
  const port = id + ':0';
  edit(() => {
    state.parts.push({id, type: 'junction', ...segment.point, r: 0, inline: true});
    state.wires.splice(index, 1,
      {...wire, b: port, points: points.slice(1, segment.i + 1)},
      {...wire, a: port, points: points.slice(segment.i + 1, -1)});
    junctionTool = false;
    pendingPort = port;
    selected = {part: id};
    cableCorners = [];
  });
  note('Kabelknoten gesetzt. Wähle eine Buchse, um dort einen neuen Zweig anzuschließen.');
}
function wireMarkup(wire, index, schematic, interactive) {
  const d = pathOf(route(wire));
  const [a, b] = [wire.a, wire.b].map(id => id.split(':')[0]);
  const source = a === b && state.parts.find(part => String(part.id) === a && circuitParts[part.type].volts);
  return '<path class="wire-outline" d="'+d+'"/><path class="wire'+(source ? ' shortcut-wire' : '')+(selected?.wire === index ? ' selected-wire' : '')+'" stroke="'+(schematic && !source ? '#314d58' : colors[wire.color])+'" d="'+d+'"/>'+
    (interactive ? '<path class="wire-target" d="'+d+'" data-wire="'+index+'" role="button" tabindex="0" aria-label="Kabel '+(index+1)+' auswählen"/>' : '');
}
const displayNumber = (value, places) => (Math.abs(value) < .5 * 10 ** -places ? 0 : value)
  .toLocaleString('de-DE', {maximumFractionDigits: places, useGrouping: false});

function partReading(part, readings) {
  const reading = readings[part.id];
  if (part.type === 'supply') return displayNumber(sourceVoltage(part), 1) + ' V';
  if (part.type === 'voltmeter') return displayNumber(reading?.volts ?? 0, 2) + ' V';
  if (part.type === 'ammeter') return displayNumber((reading?.amps ?? 0) * 1000, 1) + ' mA';
  if (part.type === 'coil') return windingCount(part) + ' Windungen';
  if (part.type === 'resistor') return resistance(part) + ' Ω';
  return '';
}

function partCodes() {
  const counts = {};
  return new Map(state.parts.map(part => {
    const number = (counts[part.type] ?? 0) + 1;
    counts[part.type] = number;
    return [part.id, partPrefixes[part.type] + number];
  }));
}

function partMarkup(part, code, schematic, interactive, power, readings) {
  const def = circuitParts[part.type];
  const strength = Math.min(1, Math.max(0, power[part.id] ?? 0));
  if (part.inline) {
    const id = part.id + ':0';
    const attrs = interactive ? ' data-port="'+id+'" tabindex="0" role="button" aria-label="Kabelknoten '+part.id+'"' : '';
    return '<g transform="translate('+part.x+' '+part.y+')"><circle class="junction-target" r="13"'+attrs+'/>'+
      '<circle class="junction-dot'+(id === pendingPort ? ' active-terminal' : '')+'" r="5"/></g>';
  }
  const ports = Array.from({length: def.ports}, (_, index) => {
    const [x,y] = portPosition(part.type, index);
    const id = part.id + ':' + index;
    const label = def.volts ? (index ? 'Minuspol' : 'Pluspol') : 'Buchse ' + (index + 1);
    const settings = interactive ? ' data-port="'+id+'" tabindex="0" role="button" aria-label="'+def.name+' '+part.id+' · '+label+'"' : '';
    return '<circle class="terminal'+(id === pendingPort ? ' active-terminal' : '')+'" cx="'+x+'" cy="'+y+'" r="'+(interactive ? 11 : 4)+'"'+settings+'/>';
  }).join('');
  const movable = interactive ? ' data-part="'+part.id+'" tabindex="0" role="button" aria-label="'+def.name+' '+code+' auswählen oder mit Pfeiltasten bewegen"' : '';
  const toggle = interactive && ['switch','changeover','button'].includes(part.type) ?
    '<g class="part-toggle" data-toggle="'+part.id+'" tabindex="0" role="button" aria-label="'+(part.type === 'button' ? 'Taster gedrückt halten' : 'Schalter umlegen')+'"><rect x="-28" y="-62" width="56" height="22" rx="6"/><text y="-47" text-anchor="middle">'+(part.on ? 'An' : part.type === 'button' ? 'Drücken' : 'Schalten')+'</text></g>' : '';
  const classes = ['part', schematic ? 'schematic' : 'illustrated', part.on ? 'is-on' : '', part.broken ? 'is-broken' : '',
    strength > .035 ? 'powered' : '', selected?.part === part.id ? 'chosen' : ''].join(' ');
  const reading = partReading(part, readings);
  const meter = ['voltmeter','ammeter','supply'].includes(part.type);
  const readout = reading && meter && !schematic ? '<text class="meter-readout" fill="#c7f5de" text-anchor="middle" x="'+
    (part.type === 'supply' ? -10 : 0)+'" y="'+(part.type === 'supply' ? -9 : -4)+'">'+reading+'</text>' : '';
  const sideways = part.r % 180 !== 0;
  const labelX = sideways ? (part.x > boardSize().width - 100 ? -56 : 56) : 0;
  return '<g class="'+classes+'" transform="translate('+part.x+' '+part.y+')" style="--power:'+strength+'"><g transform="rotate('+part.r+')">'+
    '<g class="part-art"'+movable+'><rect class="part-hit" x="-54" y="-37" width="108" height="74" rx="8"/>'+
    (schematic ? circuitSymbols : illustratedParts)[part.type]+readout+'</g>'+ports+'</g>'+toggle+
    '<text class="part-label" text-anchor="middle" x="'+labelX+'" y="'+(sideways ? 5 : 51)+'">'+code+'</text></g>';
}
function draw(target, schematic, interactive, {power, readings}, codes) {
  const patternId = target.id + '-grid';
  const {width, height} = boardSize();
  target.setAttribute('viewBox', '0 0 '+width+' '+height);
  target.style.setProperty('--board-width-factor', width / defaultSize.width);
  target.innerHTML = '<defs><pattern id="'+patternId+'" width="20" height="20" patternUnits="userSpaceOnUse"><circle class="grid-dot" cx="0" cy="0" r="1.6"/></pattern></defs><rect class="board-grid" width="'+width+'" height="'+height+'" fill="url(#'+patternId+')"/>' +
    state.wires.map((wire, i) => wireMarkup(wire, i, schematic, interactive)).join('') +
    (interactive && pendingPort ? '<path id="cable-preview" class="cable-preview" d="'+pathOf(orthogonalPoints(endpoint(pendingPort), cableCorners, cableCorners.at(-1) ?? endpoint(pendingPort)))+'"/>' : '') +
    state.parts.map(part => partMarkup(part, codes.get(part.id), schematic, interactive, power, readings)).join('');
}
function render() {
  const focus = document.activeElement;
  const hadBoardFocus = board.contains(focus);
  const focused = focus?.dataset;
  const previous = ['port','part','wire','toggle'].find(key => focused?.[key] !== undefined);
  const electrical = solveCircuit(state.parts, state.wires, {off: state.tripped});
  if (electrical.tripped) state.tripped = true;
  const view = advanced ? 'symbols' : $('view').value;
  const codes = partCodes();
  draw(board, view === 'symbols', true, electrical, codes);
  $('plan-wrap').hidden = view !== 'both';
  if (view === 'both') draw(plan, true, false, electrical, codes);
  if (previous && hadBoardFocus) {
    board.querySelector('[data-'+previous+'="'+focused[previous]+'"]')?.focus({preventScroll: true});
  }
  $('circuit-status').textContent = state.tripped ? 'Virtuelle Sicherung ausgelöst. Prüfe auf Kurzschluss oder zu hohe Belastung.' :
    Object.values(electrical.power).some(value => value > .035) ? 'Mindestens ein Verbraucher erhält elektrische Energie.' : 'Im Moment ist kein Verbraucher aktiv.';
  $('protection').hidden = !state.tripped;
  $('wire-junction').setAttribute('aria-pressed', String(junctionTool));
  $('undo').disabled = back.length === 0;
  $('redo').disabled = forward.length === 0;
  for (const button of $('kit').querySelectorAll('button')) {
    button.disabled = !canAdd(button.dataset.type);
    button.setAttribute('aria-pressed', String(button.dataset.type === pendingType));
  }
  $('stock').textContent = mode === 'kiste' ? 'Kabel: '+state.wires.length+' von 8. Nur Batterie, Lampen und Hebelschalter.' : '';
  const part = state.parts.find(item => item.id === selected?.part);
  const wire = selected?.wire;
  $('selection').hidden = !part && wire === undefined;
  $('selection-title').textContent = part ? circuitParts[part.type].name + ' ' + codes.get(part.id) : 'Kabel '+(wire + 1);
  $('rotate').hidden = $('duplicate').hidden = !part || part.inline;
  $('rotate').disabled = Boolean(part?.locked);
  $('remove').disabled = (!part && wire === undefined) || Boolean(part?.locked);
  $('lock-part').hidden = !part || mode === 'eigene';
  $('lock-part').textContent = part?.locked ? 'Position freigeben' : 'Position sichern';
  $('load').disabled = $('import').disabled = mode === 'eigene';
  $('duplicate').disabled = !part || !canAdd(part.type);
  $('operate').hidden = !['switch','changeover','button'].includes(part?.type);
  $('operate').textContent = part?.type === 'button' ? 'Gedrückt halten' : 'Schalter umlegen';
  $('break-lamp').hidden = part?.type !== 'lamp';
  $('break-lamp').textContent = part?.broken ? 'Glühfaden reparieren' : 'Glühfaden unterbrechen';
  $('material-label').hidden = part?.type !== 'sample';
  if (part?.type === 'sample') $('material').value = part.material;
  $('voltage-label').hidden = part?.type !== 'supply';
  if (part?.type === 'supply') $('voltage').value = sourceVoltage(part);
  $('windings-label').hidden = part?.type !== 'coil';
  if (part?.type === 'coil') $('windings').value = windingCount(part);
  $('resistance-label').hidden = part?.type !== 'resistor';
  if (part?.type === 'resistor') $('resistance').value = resistance(part);
  if (advanced) {
    const values = state.parts.filter(item => ['supply','resistor','voltmeter','ammeter','coil'].includes(item.type));
    $('live-measurements').hidden = !values.length;
    $('live-values').replaceChildren(...values.map(item => {
      const row = document.createElement('li');
      const reading = electrical.readings[item.id];
      row.textContent = codes.get(item.id) + ' · ' + partReading(item, electrical.readings) +
        (item.type === 'coil' && reading ? ' · ' + displayNumber(Math.abs(reading.volts), 2) + ' V · ' +
          displayNumber(Math.abs(reading.amps) * 1000, 1) + ' mA' : '');
      return row;
    }));
  }
  const measured = part && electrical.readings[part.id];
  $('measurement').textContent = part?.type === 'coil' && measured
    ? 'Spulenstrom: ' + displayNumber(Math.abs(measured.amps) * 1000, 1) + ' mA'
    : ['voltmeter', 'ammeter'].includes(part?.type) ? 'Anzeige: ' + partReading(part, electrical.readings) : '';
}

function operate(id, pressing) {
  const part = state.parts.find(item => item.id === id);
  if (!part) return;
  selected = {part: id};
  if (part.type === 'button') {
    part.on = pressing;
    held = pressing ? id : undefined;
    render();
  } else edit(() => { part.on = !part.on; });
}
function release() {
  if (held !== undefined) operate(held, false);
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
window.addEventListener('blur', release);
window.addEventListener('keyup', event => { if ([' ', 'Enter'].includes(event.key)) release(); });

board.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const port = event.target.closest('[data-port]');
  if (port && !junctionTool) {
    cableDrag = {id: port.dataset.port, pointer: event.pointerId, x: event.clientX, y: event.clientY};
    return;
  }
  const toggle = event.target.closest('[data-toggle]');
  if (toggle && state.parts.find(part => part.id === Number(toggle.dataset.toggle))?.type === 'button') {
    event.preventDefault();
    operate(Number(toggle.dataset.toggle), true);
    return;
  }
  const target = event.target.closest('[data-part]');
  if (!target) return;
  const part = state.parts.find(item => item.id === Number(target.dataset.part));
  if (part.locked) return;
  drag = {part, start: pointAt(event), x: part.x, y: part.y, previous: copy(state), pointer: event.pointerId, moved: false};
});
board.addEventListener('pointermove', event => {
  if (cableDrag?.pointer === event.pointerId && !pendingPort &&
      Math.hypot(event.clientX - cableDrag.x, event.clientY - cableDrag.y) > 10) {
    connect(cableDrag.id);
    board.setPointerCapture(event.pointerId);
  }
  const preview = $('cable-preview');
  if (preview && pendingPort) {
    const port = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-port]');
    const end = port?.dataset.port ? endpoint(port.dataset.port) : snappedPoint(pointAt(event));
    preview.setAttribute('d', pathOf(orthogonalPoints(endpoint(pendingPort), cableCorners, end)));
  }
  if (!drag || drag.pointer !== event.pointerId) return;
  const cursor = pointAt(event);
  const x = drag.x + cursor.x - drag.start.x;
  const y = drag.y + cursor.y - drag.start.y;
  if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 6) return;
  if (!drag.moved) board.setPointerCapture(event.pointerId);
  drag.moved = true;
  selected = {part: drag.part.id};
  Object.assign(drag.part, clampPoint({x, y}));
  render();
});
board.addEventListener('pointerup', event => {
  if (cableDrag?.pointer === event.pointerId && Math.hypot(event.clientX - cableDrag.x, event.clientY - cableDrag.y) > 10) {
    const port = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-port]');
    if (pendingPort && port?.dataset.port && port.dataset.port !== pendingPort) connect(port.dataset.port);
    suppressCableClick = true;
    setTimeout(() => { suppressCableClick = false; }, 0);
  }
  cableDrag = undefined;
  if (drag?.moved) record(drag.previous);
  drag = undefined;
  $('undo').disabled = back.length === 0;
  $('redo').disabled = forward.length === 0;
});
board.addEventListener('pointercancel', () => {
  cableDrag = undefined;
  if (drag?.moved) {
    state = drag.previous;
    render();
  }
  drag = undefined;
});

function activate(target, cursor) {
  if (target.dataset.port) connect(target.dataset.port);
  else if (target.dataset.toggle && state.parts.find(part => part.id === Number(target.dataset.toggle)).type !== 'button') operate(Number(target.dataset.toggle), true);
  else if (target.dataset.part) { selected = {part: Number(target.dataset.part)}; render(); }
  else if (target.dataset.wire !== undefined) {
    const index = Number(target.dataset.wire);
    if (junctionTool) addJunction(index, cursor);
    else { selected = {wire: index}; render(); }
  }
}
board.addEventListener('click', event => {
  if (suppressCableClick) return;
  const target = event.target.closest('[data-port],[data-part],[data-wire],[data-toggle]');
  if (target) activate(target, pointAt(event));
  else if (pendingType) place(pendingType, clampPoint(pointAt(event)));
  else if (pendingPort && cableCorners.length < 24) {
    cableCorners.push(snappedPoint(pointAt(event)));
    render();
  }
});
board.addEventListener('keydown', event => {
  const target = event.target;
  const arrows = {ArrowLeft: [-12,0], ArrowRight: [12,0], ArrowUp: [0,-12], ArrowDown: [0,12]};
  if (target.dataset.part && arrows[event.key]) {
    const part = state.parts.find(item => item.id === Number(target.dataset.part));
    if (part.locked) return;
    const [dx,dy] = arrows[event.key];
    edit(() => Object.assign(part, clampPoint({x: part.x + dx, y: part.y + dy})));
    event.preventDefault();
  } else if ([' ', 'Enter'].includes(event.key)) {
    if (event.repeat) return;
    if (target.dataset.toggle && state.parts.find(part => part.id === Number(target.dataset.toggle))?.type === 'button') operate(Number(target.dataset.toggle), true);
    else activate(target);
    event.preventDefault();
  }
});
board.addEventListener('dragover', event => event.preventDefault());
board.addEventListener('drop', event => {
  event.preventDefault();
  const type = event.dataTransfer.getData('text/plain');
  if (Object.hasOwn(circuitParts, type)) place(type, clampPoint(pointAt(event)));
});
$('kit').innerHTML = Object.entries(circuitParts).filter(([type]) => advanced || type !== 'resistor').map(([type, def]) => '<button type="button" data-type="'+type+'" draggable="true" aria-pressed="false"><svg viewBox="-61 -49 122 95" aria-hidden="true">'+illustratedParts[type]+'</svg><span>'+def.name+'</span></button>').join('');
$('kit').addEventListener('dragstart', event => {
  const button = event.target.closest('[data-type]');
  if (button && !button.disabled) event.dataTransfer.setData('text/plain', button.dataset.type);
});
$('kit').addEventListener('click', event => {
  const button = event.target.closest('[data-type]');
  if (!button) return;
  if (event.detail === 0) {
    place(button.dataset.type, clampPoint({x: 105 + state.parts.length % 5 * 130, y: 100 + Math.floor(state.parts.length / 5) * 93}));
    return;
  }
  pendingType = button.dataset.type;
  pendingPort = undefined;
  note(circuitParts[pendingType].name + ' gewählt. Tippe auf die Arbeitsfläche.');
  render();
});

function selectedPart() { return state.parts.find(part => part.id === selected?.part); }
$('undo').onclick = () => history(back, forward);
$('redo').onclick = () => history(forward, back);
$('clear').onclick = () => replace(mode === 'eigene' ? copy(baseline) : {...blank(), size: boardSize()});
$('reset').onclick = () => replace(copy(baseline));
$('view').onchange = render;
$('zoom').onchange = () => {
  for (const target of [board, plan]) target.style.setProperty('--zoom', $('zoom').value);
};
const boardGrip = $('board-grip');
let resizeDrag;
let draggedGrip = false;

function resizeBoard(width, height, remember) {
  const points = [...state.wires.flatMap(wire => wire.points ?? []), ...cableCorners];
  const minWidth = Math.max(defaultSize.width, ...state.parts.map(part => part.x + 64), ...points.map(point => point.x + grid));
  const minHeight = Math.max(defaultSize.height, ...state.parts.map(part => part.y + 63), ...points.map(point => point.y + grid));
  const next = {
    width: Math.min(maxBoardSize, Math.max(Math.ceil(minWidth), Math.round(width))),
    height: Math.min(maxBoardSize, Math.max(Math.ceil(minHeight), Math.round(height))),
  };
  const current = boardSize();
  if (next.width === current.width && next.height === current.height) return false;
  if (remember) record();
  state.size = next;
  render();
  return true;
}

boardGrip.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  const size = boardSize();
  resizeDrag = {
    pointer: event.pointerId, x: event.clientX, y: event.clientY, size,
    unitsPerPixel: size.width / board.getBoundingClientRect().width, recorded: false,
  };
  draggedGrip = false;
  boardGrip.setPointerCapture(event.pointerId);
});
boardGrip.addEventListener('pointermove', event => {
  if (event.pointerId !== resizeDrag?.pointer) return;
  const {x, y, size, unitsPerPixel, recorded} = resizeDrag;
  if (!draggedGrip && Math.hypot(event.clientX - x, event.clientY - y) < 6) return;
  draggedGrip = true;
  const changed = resizeBoard(size.width + (event.clientX - x) * unitsPerPixel,
    size.height + (event.clientY - y) * unitsPerPixel, !recorded);
  resizeDrag.recorded ||= changed;
});
boardGrip.addEventListener('lostpointercapture', event => {
  if (event.pointerId === resizeDrag?.pointer) resizeDrag = undefined;
});
boardGrip.addEventListener('click', event => {
  if (event.detail && draggedGrip) return;
  const {width, height} = boardSize();
  resizeBoard(width + 120, height + 100, true);
});
boardGrip.addEventListener('keydown', event => {
  const offsets = {ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40]};
  if (!Object.hasOwn(offsets, event.key)) return;
  event.preventDefault();
  const [dx, dy] = offsets[event.key];
  const {width, height} = boardSize();
  resizeBoard(width + dx, height + dy, true);
});
$('night').onchange = () => $('board-scroll').classList.toggle('night', $('night').checked);
$('wire-junction').onclick = () => {
  junctionTool = !junctionTool;
  pendingPort = pendingType = undefined;
  cableCorners = [];
  note(junctionTool ? 'Wähle das Kabel, auf dem du verzweigen möchtest.' : 'Kabelknoten-Werkzeug ausgeschaltet.');
  render();
};
$('cancel').onclick = () => {
  pendingPort = pendingType = selected = undefined;
  junctionTool = false;
  cableCorners = [];
  note('Auswahl aufgehoben.');
  render();
};
$('rotate').onclick = () => edit(() => { const part = selectedPart(); part.r = (part.r + 90) % 360; });
$('duplicate').onclick = () => {
  const part = selectedPart();
  place(part.type, clampPoint({x: part.x + 44, y: part.y + 52}), part);
};
$('break-lamp').onclick = () => edit(() => { const part = selectedPart(); part.broken = !part.broken; });
$('lock-part').onclick = () => edit(() => { const part = selectedPart(); part.locked = !part.locked; });
$('operate').onclick = () => { const part = selectedPart(); if (part?.type !== 'button') operate(part.id, true); };
$('operate').onpointerdown = event => {
  const part = selectedPart();
  if (part?.type === 'button') { event.preventDefault(); operate(part.id, true); }
};
$('operate').onkeydown = event => {
  const part = selectedPart();
  if (part?.type === 'button' && [' ', 'Enter'].includes(event.key)) {
    event.preventDefault();
    if (!event.repeat) operate(part.id, true);
  }
};
$('material').replaceChildren(...Object.keys(circuitMaterials).map(value => new Option(value, value)));
$('material').onchange = () => edit(() => { selectedPart().material = $('material').value; });
$('voltage').replaceChildren(...supplyVoltages.map(value => new Option(displayNumber(value, 1) + ' V', value)));
$('windings').replaceChildren(...coilTurns.map(value => new Option(value + ' Windungen', value)));
$('resistance').replaceChildren(...resistorValues.map(value => new Option(value + ' Ω', value)));
$('voltage').onchange = () => edit(() => { selectedPart().volts = Number($('voltage').value); });
$('windings').onchange = () => edit(() => { selectedPart().turns = Number($('windings').value); });
$('resistance').onchange = () => edit(() => { selectedPart().ohms = Number($('resistance').value); });
function removeSelection() {
  if ($('remove').disabled) return;
  const description = $('selection-title').textContent;
  edit(() => {
    if (selected.part) {
      state.parts = state.parts.filter(part => part.id !== selected.part);
      state.wires = state.wires.filter(wire => ![wire.a, wire.b].some(id => id.startsWith(selected.part+':')));
    } else state.wires.splice(selected.wire, 1);
    selected = pendingPort = undefined;
    cableCorners = [];
  });
  note(description + ' entfernt.');
}
$('remove').onclick = removeSelection;
document.addEventListener('keydown', event => {
  if (event.key !== 'Delete' || event.repeat || event.defaultPrevented ||
      event.target.closest('input, textarea, select, [contenteditable]') || $('remove').disabled) return;
  event.preventDefault();
  removeSelection();
});
$('protection').onclick = () => {
  if (solveCircuit(state.parts, state.wires).tripped) note('Die Sicherung löst noch aus. Entferne zuerst die Ursache.');
  else edit(() => {state.tripped = false; note('Die virtuelle Sicherung ist wieder eingeschaltet.');});
};

function validate(raw) {
  if (!raw || !Array.isArray(raw.parts) || !Array.isArray(raw.wires) || raw.parts.length > 24 || raw.wires.length > 48) throw Error();
  const {width, height} = boardSize(raw);
  if (!Number.isInteger(width) || width < defaultSize.width || width > maxBoardSize ||
      !Number.isInteger(height) || height < defaultSize.height || height > maxBoardSize) throw Error();
  const ids = new Set();
  const ports = new Set();
  const parts = raw.parts.map(part => {
    if (!part || !Number.isSafeInteger(part.id) || part.id < 1 || part.id > 1_000_000 || ids.has(part.id) ||
        !Object.hasOwn(circuitParts, part.type) || !Number.isFinite(part.x) || !Number.isFinite(part.y) ||
        ![0,90,180,270].includes(part.r)) throw Error();
    ids.add(part.id);
    for (let i=0; i<circuitParts[part.type].ports; i++) ports.add(part.id+':'+i);
    const inline = part.type === 'junction' && part.inline === true;
    const point = inline ? {x: Math.max(0, Math.min(width, part.x)), y: Math.max(0, Math.min(height, part.y))} : clampPoint(part, {width, height});
    return {id: part.id, type: part.type, ...point, r: part.r, inline, on: part.type !== 'button' && part.on === true,
      broken: part.broken === true, locked: part.locked === true,
      ...(part.type === 'sample' ? {material: Object.hasOwn(circuitMaterials, part.material) ? part.material : 'Kupfer'} : {}),
      ...(part.type === 'supply' ? {volts: sourceVoltage(part)} : {}),
      ...(part.type === 'resistor' ? {ohms: resistance(part)} : {}),
      ...(part.type === 'coil' ? {turns: windingCount(part)} : {})};
  });
  const links = new Set();
  const wires = raw.wires.map(wire => {
    if (!wire || wire.a === wire.b || !ports.has(wire.a) || !ports.has(wire.b) || !Object.hasOwn(colors, wire.color)) throw Error();
    const id = [wire.a, wire.b].sort().join('-');
    if (links.has(id)) throw Error();
    links.add(id);
    const points = wire.points ?? [];
    if (!Array.isArray(points) || points.length > 80 || points.some(point => !point ||
        !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > width || point.y < 0 || point.y > height)) throw Error();
    return {a: wire.a,b: wire.b,color: wire.color,points: points.map(({x,y}) => ({x,y}))};
  });
  return {parts,wires,tripped: raw.tripped === true, size: {width, height}};
}
const storageKey = advanced ? 'pt-learning-labs:stromkreis:7-10:v1' : 'pt-learning-labs:stromkreis:v1';
$('save').onclick = () => {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); note('Schaltung in diesem Browser gespeichert.'); }
  catch { note('Speichern ist hier nicht möglich. Verwende den JSON-Download.'); }
};
$('load').onclick = () => {
  try { replace(validate(JSON.parse(localStorage.getItem(storageKey)))); note('Gespeicherte Schaltung geladen.'); }
  catch { note('Keine gültige lokale Schaltung gefunden.'); }
};
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('json').onclick = () => download(new Blob([JSON.stringify(state, null, 2)], {type:'application/json'}), 'stromkreis.json');
$('import').onchange = async event => {
  try {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 100_000) throw Error();
    replace(validate(JSON.parse(await file.text())));
    note('Schaltung geladen.');
  } catch { note('Die Datei enthält keine gültige Schaltung.'); }
  finally { event.target.value = ''; }
};
$('print').onclick = () => window.print();
$('png').onclick = async () => {
  const {width, height} = boardSize();
  const current = !advanced && $('view').value === 'both' ? plan : board;
  const svg = current.cloneNode(true);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.removeAttribute('style');
  const originals = [...current.querySelectorAll('*')];
  [...svg.querySelectorAll('*')].forEach((item, index) => {
    const style = getComputedStyle(originals[index]);
    for (const key of ['fill','stroke','stroke-width','opacity','font-size','font-weight','font-family','stroke-linecap']) {
      if (!item.hasAttribute(key)) item.style.setProperty(key, style.getPropertyValue(key));
    }
    const transform = style.transform;
    if (!item.hasAttribute('transform') && transform !== 'none') item.style.transform = transform;
  });
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml'}));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#eaf2f1';
    context.fillRect(0,0,width,height);
    context.drawImage(image,0,0);
    canvas.toBlob(blob => { if (blob) download(blob, 'stromkreis.png'); });
  } catch { note('Die Grafik konnte nicht exportiert werden.'); }
  finally { URL.revokeObjectURL(url); }
};
const taskChecks = {
  lamp: circuit => lit(circuit) ? '' : 'Mindestens eine Lampe soll leuchten.',
  and: circuit => truthTable(circuit, (a, b) => a && b),
  or: circuit => truthTable(circuit, (a, b) => a || b),
};
const stockInputs = Object.entries(circuitParts).map(([type, definition]) => {
  const field = document.createElement('label');
  field.textContent = definition.name + ' ';
  const input = document.createElement('input');
  input.type = 'number';
  input.min = 0;
  input.max = 24;
  input.value = 24;
  field.append(input);
  $('teacher-stock').append(field);
  return [type, input];
});
function parseTask(raw) {
  if (raw?.format !== 'pt-stromwerkstatt-auftrag-v1' || typeof raw.title !== 'string' ||
      typeof raw.text !== 'string' || typeof raw.hint !== 'string' || !Object.hasOwn(taskChecks, raw.check) ||
      !Number.isInteger(raw.maxWires) || raw.maxWires < 0 || raw.maxWires > 48 || !raw.stock) throw Error();
  const circuit = validate(raw.circuit);
  const stock = Object.fromEntries(stockInputs.map(([type]) => {
    const count = raw.stock[type];
    if (!Number.isInteger(count) || count < 0 || count > 24 ||
        circuit.parts.filter(part => part.type === type && !part.inline).length > count) throw Error();
    return [type, count];
  }));
  if (!raw.title.trim() || !raw.text.trim() || raw.title.length > 80 || raw.text.length > 800 || raw.hint.length > 400 ||
      circuit.wires.length > raw.maxWires) throw Error();
  return {format: raw.format, title: raw.title, text: raw.text, hint: raw.hint, check: raw.check, maxWires: raw.maxWires, stock, circuit};
}
$('task-export').onclick = () => {
  try {
    const circuit = copy(state);
    if ($('teacher-lock').checked) for (const part of circuit.parts) part.locked = true;
    const task = parseTask({format: 'pt-stromwerkstatt-auftrag-v1', title: $('teacher-title').value, text: $('teacher-task').value,
      hint: $('teacher-hint').value, check: $('teacher-check').value, maxWires: $('teacher-wires').valueAsNumber,
      stock: Object.fromEntries(stockInputs.map(([type,input]) => [type, input.valueAsNumber])), circuit});
    download(new Blob([JSON.stringify(task, null, 2)], {type:'application/json'}), 'stromwerkstatt-auftrag.json');
    $('teacher-result').textContent = 'Der Forscherauftrag ist zum Weitergeben bereit.';
  } catch { $('teacher-result').textContent = 'Trage Titel und Arbeitsauftrag ein und prüfe die Grenzen für Kabel und Bauteile.'; }
};
$('task-import').onchange = async event => {
  try {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 100_000) throw Error();
    const incoming = parseTask(JSON.parse(await file.text()));
    customTask = incoming;
    tasksByMode.eigene = [[incoming.title, incoming.text, incoming.hint || 'Prüfe die Wege zwischen den Polen.', null, taskChecks[incoming.check]]];
    $('modes').querySelector('[data-mode="eigene"]').hidden = false;
    mode = 'frei';
    updateMode('eigene');
    $('teacher-result').textContent = 'Der Forscherauftrag ist geladen.';
  } catch { $('teacher-result').textContent = 'Die Datei enthält keinen gültigen Forscherauftrag.'; }
  finally { event.target.value = ''; }
};
if (advanced) {
  document.title = 'Stromwerkstatt Klasse 7–10 · PT-Learning-Labs';
  $('lab-grade').textContent = 'Physik · Klasse 7–10';
  $('lab-intro').textContent = 'Schaltpläne bauen, Stromstärke und Spannung messen, Widerstände untersuchen.';
  $('board-title').textContent = 'Interaktiver Schaltplan';
  $('view-label').hidden = true;
  $('ohm-knowledge').hidden = false;
  $('basic-link').removeAttribute('aria-current');
  $('advanced-link').setAttribute('aria-current', 'page');
  $('lab-qr-title').textContent = 'Stromwerkstatt · Klasse 7–10';
  const qrImage = $('lab-qr').querySelector('img');
  qrImage.src = '../assets/qr-stromkreis-7-10.svg';
  qrImage.alt = 'QR-Code zur Stromwerkstatt für Klasse 7–10';
  const qrLink = $('lab-qr').querySelector('a');
  qrLink.href = 'https://pt-dbr.github.io/pt-learning-labs/stromkreis/?stufe=7-10';
  qrLink.textContent = qrLink.href;
}
for (const button of $('modes').querySelectorAll('[data-level]')) {
  button.hidden = button.dataset.level !== (advanced ? 'advanced' : 'basic');
}
updateMode('frei');
