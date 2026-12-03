'use strict';

const circuitParts = {
  battery: {name: 'Flachbatterie', ports: 2, volts: 4.5},
  supply: {name: 'Schulnetzgerät', ports: 2, volts: 4.5},
  voltmeter: {name: 'Voltmeter', ports: 2, ohms: 1_000_000},
  ammeter: {name: 'Amperemeter', ports: 2, ohms: .05},
  coil: {name: 'Spule', ports: 2, turns: 200},
  resistor: {name: 'Widerstand', ports: 2, ohms: 100},
  lamp: {name: 'Glühlampe', ports: 2, ohms: 18},
  switch: {name: 'Hebelschalter', ports: 2},
  button: {name: 'Taster', ports: 2},
  changeover: {name: 'Wechselschalter', ports: 3},
  junction: {name: 'Verzweigung', ports: 1},
  buzzer: {name: 'Summer', ports: 2, ohms: 30},
  motor: {name: 'Motor', ports: 2, ohms: 12},
  fuse: {name: 'Sicherung', ports: 2},
  sample: {name: 'Materialprobe', ports: 2},
};
const circuitMaterials = {'Kupfer': 0.02, 'Eisen': 0.1, 'Aluminium': 0.04, 'Graphit': 30, 'Glas': Infinity, 'Kunststoff': Infinity, 'Trockenes Holz': Infinity, 'Papier (trocken)': Infinity, 'Gummi': Infinity};
const supplyVoltages = [0, 1.5, 3, 4.5, 6, 9, 12];
const coilTurns = [50, 100, 150, 200, 300, 400, 600];
const resistorValues = [47, 100, 150, 200, 220, 330, 470, 1000];
const resistance = part => resistorValues.includes(part.ohms) ? part.ohms : circuitParts.resistor.ohms;
const sourceVoltage = part => part.type === 'supply' && supplyVoltages.includes(part.volts)
  ? part.volts : circuitParts[part.type].volts;
const windingCount = part => coilTurns.includes(part.turns) ? part.turns : circuitParts.coil.turns;

function solveCircuit(parts, wires, {off = false, switches = {}} = {}) {
  const parent = new Map();
  const key = (part, terminal) => part.id + ':' + terminal;
  for (const part of parts) {
    for (let terminal = 0; terminal < circuitParts[part.type].ports; terminal++) {
      const id = key(part, terminal);
      parent.set(id, id);
    }
  }
  function root(id) {
    let node = id;
    while (parent.get(node) !== node) node = parent.get(node);
    while (id !== node) {
      const next = parent.get(id);
      parent.set(id, node);
      id = next;
    }
    return node;
  }
  function join(a, b) { parent.set(root(a), root(b)); }
  for (const wire of wires) join(wire.a, wire.b);
  for (const part of parts) {
    const on = switches[part.id] ?? part.on;
    if ((['switch', 'button'].includes(part.type) && on) || part.type === 'fuse') join(key(part, 0), key(part, 1));
    if (part.type === 'changeover') join(key(part, 0), key(part, on ? 2 : 1));
  }

  const nodes = [...new Set([...parent.keys()].map(root))];
  const index = new Map(nodes.map((node, i) => [node, i]));
  const matrix = nodes.map((_, i) => Array.from({length: nodes.length + 1}, (_, j) => i === j ? 1e-10 : 0));
  const sources = [];
  const loads = [];
  let short = false;
  function branch(part, ohms, volts = 0) {
    const a = index.get(root(key(part, 0)));
    const b = index.get(root(key(part, 1)));
    const g = 1 / ohms;
    if (a !== b) {
      matrix[a][a] += g;
      matrix[b][b] += g;
      matrix[a][b] -= g;
      matrix[b][a] -= g;
      matrix[a][nodes.length] += volts * g;
      matrix[b][nodes.length] -= volts * g;
    }
    return {part, a, b, ohms, volts};
  }
  for (const part of parts) {
    const def = circuitParts[part.type];
    if (def.volts) {
      if (!off) {
        const source = branch(part, 0.35, sourceVoltage(part));
        sources.push(source);
        short ||= source.volts !== 0 && source.a === source.b;
      }
    } else {
      const ohms = part.type === 'sample' ? circuitMaterials[part.material] :
        part.type === 'coil' ? windingCount(part) * .06 : part.type === 'resistor' ? resistance(part) : def.ohms;
      if (Number.isFinite(ohms) && !(part.type === 'lamp' && part.broken)) loads.push(branch(part, ohms));
    }
  }

  for (let col = 0; col < nodes.length; col++) {
    let pivot = col;
    for (let row = col + 1; row < nodes.length; row++) if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row;
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    const divisor = matrix[col][col];
    for (let j = col; j <= nodes.length; j++) matrix[col][j] /= divisor;
    for (let row = 0; row < nodes.length; row++) {
      if (row === col) continue;
      const factor = matrix[row][col];
      for (let j = col; j <= nodes.length; j++) matrix[row][j] -= factor * matrix[col][j];
    }
  }
  const voltage = branch => matrix[branch.a][nodes.length] - matrix[branch.b][nodes.length];
  const overloaded = sources.some(source => Math.abs((source.volts - voltage(source)) / source.ohms) > 2);
  const tripped = short || overloaded;
  const power = Object.fromEntries(loads.map(load => {
    const watts = voltage(load) ** 2 / load.ohms;
    return [load.part.id, tripped || off || watts < 1e-12 ? 0 : watts];
  }));
  const readings = Object.fromEntries(loads.filter(load => ['voltmeter', 'ammeter', 'coil'].includes(load.part.type)).map(load => {
    const volts = tripped || off ? 0 : voltage(load);
    const amps = volts / load.ohms;
    return [load.part.id, {volts, amps}];
  }));
  return {power, readings, short, overloaded, tripped};
}

if (typeof module !== 'undefined') module.exports = {solveCircuit};
