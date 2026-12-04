'use strict';

const $ = id => document.getElementById(id);
const tracks = [['kick','Bassdrum'], ['snare','Snare'], ['closed','Hi-Hat zu'], ['open','Hi-Hat offen'],
  ['clap','Clap'], ['tom','Tom'], ['cymbal','Becken'], ['shaker','Shaker']];
const pitchNames = ['C','Cis','D','Dis','E','F','Fis','G','Gis','A','B','H'];
const pitchSteps = [0,0,1,1,2,3,3,4,4,5,6,6];
const accidental = {1:'♯', 3:'♯', 6:'♯', 8:'♯', 10:'♭'};
const durationNames = {4:'Ganze', 2:'Halbe', 1:'Viertel', '.5':'Achtel', '.25':'Sechzehntel'};
const durations = [4,2,1,.5,.25];
const quarterWidth = 64;
const scoreInset = 52;
const barsPerLine = 4;
const maxLines = 16;
const maxNotes = 4 * barsPerLine * maxLines * 4;
const meterOptions = [2,3,4,6];
const quartersPerBar = meter => meter === 6 ? 3 : meter;
const quartersPerLine = meter => quartersPerBar(meter) * barsPerLine;
const noteTempos = [
  [50,'Largo','sehr langsam und breit'],
  [66,'Adagio','langsam und ruhig'],
  [88,'Andante','im Gehtempo'],
  [112,'Moderato','mäßig bewegt'],
  [132,'Allegro','schnell und lebhaft'],
  [164,'Vivace','sehr lebhaft'],
  [184,'Presto','sehr schnell'],
];
const durationText = (duration, rest) => durationNames[String(duration).replace(/^0/, '')] + (rest ? ' Pause' : ' Note');
const durationFraction = {4:'1', 2:'½', 1:'¼', '.5':'⅛', '.25':'¹⁄₁₆'};
const storageKey = 'pt-learning-labs:musik:1';
const maxBars = 4;
const barSlots = 16;
const emptySteps = () => tracks.map(() => Array(maxBars * barSlots).fill(false));
let project = {
  version: 2, tempo: 100, noteTempo: 88, meter: 4, noteMeter: 4, division: 4, bars: 1, noteLines: 1, click: false,
  steps: emptySteps(), levels: tracks.map(() => 75), muted: tracks.map(() => false), notes: [],
};
let selected = -1;
let interval, frame, generation = 0;
const heldKeys = new Map();
const stepButtons = [];
const barLength = () => project.meter * project.division / (project.meter === 6 ? 2 : 1);
const stepCount = () => project.bars * barLength();
const slot = column => Math.floor(column / barLength()) * barSlots + column % barLength();
const stepsPerBeat = () => project.meter === 6 ? project.division * 1.5 : project.division;
const noteName = midi => pitchNames[midi % 12].toLowerCase() + '′'.repeat(Math.floor(midi / 12) - 4);
const totalBeats = notes => notes.reduce((beats,note) => beats + note.duration, 0);
$('note-timeline').style.setProperty('--score-inset',scoreInset + 'px');
$('note-timeline').style.setProperty('--quarter-width',quarterWidth + 'px');

function stop() {
  generation++;
  clearInterval(interval);
  cancelAnimationFrame(frame);
  studioAudio.stop();
  heldKeys.clear();
  document.querySelectorAll('.playing,.sounding').forEach(element => element.classList.remove('playing','sounding'));
  $('beat-play').textContent = 'Abspielen';
}
async function enableSound() {
  try { await studioAudio.start(); $('audio-error').textContent = ''; return true; }
  catch { $('audio-error').textContent = 'Audio konnte nicht gestartet werden. Tippe erneut auf eine Taste oder auf Abspielen.'; return false; }
}
async function enablePiano() {
  if (!await enableSound()) return false;
  try { await studioAudio.preparePiano(); }
  catch { $('audio-error').textContent = 'Eine Klavieraufnahme konnte nicht geladen werden. Die Klaviatur bleibt spielbar.'; }
  return true;
}
function button(text, title, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.setAttribute('aria-label', title);
  element.addEventListener('click', action);
  return element;
}
function renderBeat() {
  const table = $('steps');
  table.replaceChildren();
  const head = table.createTHead();
  const barHeader = head.insertRow();
  const spacer = barHeader.insertCell();
  spacer.colSpan = 3;
  for (let bar = 1; bar <= project.bars; bar++) {
    const th = document.createElement('th');
    th.colSpan = barLength();
    th.className = 'bar-start';
    th.textContent = 'Takt ' + bar;
    barHeader.append(th);
  }
  const header = head.insertRow();
  for (const label of ['Spur','Pegel','Stumm', ...Array.from({length:stepCount()}, (_, index) => index % barLength() + 1)]) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = label;
    header.append(th);
  }
  const body = table.createTBody();
  tracks.forEach(([id, name], row) => {
    const line = body.insertRow();
    const th = document.createElement('th');
    th.scope = 'row';
    th.append(button(name, name + ' vorhören', async () => {
      const current = generation;
      if (await enableSound() && generation === current) studioAudio.drum(id, studioAudio.now() + .015, project.levels[row] / 100);
    }));
    line.append(th);
    const slider = document.createElement('input');
    Object.assign(slider, {type:'range', min:0, max:100, value:project.levels[row]});
    slider.style.width = '4.4rem';
    slider.setAttribute('aria-label', 'Lautstärke ' + name);
    slider.oninput = () => { project.levels[row] = Number(slider.value); };
    line.insertCell().append(slider);
    const mute = button('Stumm', name + ' stummschalten', () => {
      project.muted[row] = !project.muted[row];
      mute.setAttribute('aria-pressed', project.muted[row]);
    });
    mute.setAttribute('aria-pressed', project.muted[row]);
    line.insertCell().append(mute);
    stepButtons[row] = Array.from({length:stepCount()}, (_, column) => {
      const step = slot(column);
      const pad = button('·', name + ', Takt ' + (Math.floor(column / barLength()) + 1) +
        ', Schritt ' + (column % barLength() + 1), () => {
        project.steps[row][step] = !project.steps[row][step];
        setPad();
      });
      function setPad() {
        const on = project.steps[row][step];
        pad.setAttribute('aria-pressed', on);
        pad.textContent = on ? '●' : '·';
      }
      pad.className = 'step';
      setPad();
      const cell = line.insertCell();
      if (column % barLength() === 0) cell.className = 'bar-start';
      else if (column % stepsPerBeat() === 0) cell.className = 'beat-start';
      cell.append(pad);
      return pad;
    });
  });
}
async function playBeat() {
  stop();
  const current = generation;
  if (!await enableSound() || generation !== current) return;
  let time = studioAudio.now() + .06, index = 0, shown = -1;
  const queue = [];
  function schedule() {
    const now = studioAudio.now();
    if (time < now) time = now + .025;
    while (time < now + .12) {
      tracks.forEach(([id], row) => {
        if (project.steps[row][slot(index)] && !project.muted[row] && project.levels[row]) {
          studioAudio.drum(id, time, project.levels[row] / 100);
        }
      });
      if (project.click && index % stepsPerBeat() === 0) studioAudio.drum('click', time, index % barLength() ? .4 : 1);
      queue.push({time, index});
      time += 60 / project.tempo / stepsPerBeat();
      index = (index + 1) % stepCount();
    }
  }
  function paint() {
    while (queue.length && queue[0].time <= studioAudio.now()) {
      for (const row of stepButtons) row[shown]?.classList.remove('playing');
      shown = queue.shift().index;
      for (const row of stepButtons) row[shown]?.classList.add('playing');
    }
    frame = requestAnimationFrame(paint);
  }
  schedule();
  interval = setInterval(schedule, 25);
  frame = requestAnimationFrame(paint);
  $('beat-play').textContent = 'Neu starten';
}

function addNote(pitch) {
  const duration = Number($('duration').value);
  if (!fits(duration)) return;
  project.notes.push({pitch, duration});
  choose(project.notes.length - 1);
  const handle = $('note-timeline').querySelector('[data-length-handle="'+selected+'"]');
  handle?.closest('.scroller').scrollTo({left:Math.max(0, handle.offsetLeft + handle.parentElement.offsetLeft - 320)});
}
function fits(extra) {
  if (totalBeats(project.notes) + extra <= project.noteLines * quartersPerLine(project.noteMeter)) return true;
  $('note-status').textContent = project.noteLines < maxLines ? 'Die Zeilen sind voll. Öffne mit „Weitere 4 Takte“ eine neue Zeile.' : 'Das Stück nutzt bereits alle 64 Takte.';
  return false;
}
async function playKey(key, token) {
  if (heldKeys.has(token)) return;
  const voice = {key};
  const current = generation;
  heldKeys.set(token, voice);
  key.classList.add('sounding');
  const midi = Number(key.dataset.pitch);
  if ($('capture').checked) addNote(midi);
  if (!await enablePiano()) { releaseKey(token); return; }
  if (generation !== current || (!voice.released && heldKeys.get(token) !== voice)) return;
  voice.end = studioAudio.keys(midi, studioAudio.now() + .008, voice.released ? .25 : 1.7);
}
function releaseKey(token) {
  const voice = heldKeys.get(token);
  if (!voice) return;
  voice.released = true;
  voice.end?.();
  heldKeys.delete(token);
  if (![...heldKeys.values()].some(entry => entry.key === voice.key)) voice.key.classList.remove('sounding');
}
let whiteCount = 0;
for (let midi = 60; midi <= 84; midi++) {
  const key = button(noteName(midi), 'Spiele ' + noteName(midi), event => {
    if (event.detail === 0) {
      const token = Symbol();
      playKey(key, token);
      setTimeout(() => releaseKey(token), 320);
    }
  });
  key.dataset.pitch = midi;
  if (accidental[midi % 12]) {
    key.className = 'black-key';
    key.style.left = (whiteCount * 48 - 15) + 'px';
  } else whiteCount++;
  key.onpointerdown = event => {
    if (event.button !== 0) return;
    key.setPointerCapture(event.pointerId);
    playKey(key, event.pointerId);
  };
  key.onlostpointercapture = event => releaseKey(event.pointerId);
  $('piano').append(key);
}

function noteSymbol(note, x, sign) {
  const {pitch, duration} = note;
  if (pitch === null) {
    if (duration >= 2) return '<rect x="'+(x-8)+'" y="'+(duration === 4 ? 72 : 66)+'" width="16" height="6"/>';
    return '<text x="'+x+'" y="87" text-anchor="middle" font-size="29">'+({1:'𝄽', '.5':'𝄾', '.25':'𝄿'})[String(duration).replace(/^0/, '')]+'</text>';
  }
  const diatonic = Math.floor((pitch - 60) / 12) * 7 + pitchSteps[pitch % 12];
  const y = 114 - diatonic * 6;
  let mark = '';
  for (let line = 114; line <= y; line += 12) mark += '<path d="M'+(x-12)+' '+line+'h24"/>';
  for (let line = 42; line >= y; line -= 12) mark += '<path d="M'+(x-12)+' '+line+'h24"/>';
  if (sign) mark += '<text x="'+(x-20)+'" y="'+(y+5)+'">'+sign+'</text>';
  mark += '<ellipse cx="'+x+'" cy="'+y+'" rx="7" ry="5" fill="'+(duration > 1 ? '#f5f0e9' : 'currentColor')+'"/>';
  if (duration < 4) {
    const side = y < 72 ? -1 : 1;
    const stemX = x + 7 * side, end = y - 28 * side;
    mark += '<path d="M'+stemX+' '+y+'V'+end+'"/>';
    for (let flag = duration; flag < 1; flag *= 2) {
      const top = end + (flag === .25 ? 8 * side : 0);
      mark += '<path fill="none" d="M'+stemX+' '+top+'q13 '+(9 * side)+' 10 '+(17 * side)+'"/>';
    }
  }
  return mark;
}
function partitionNotes() {
  const beatsPerLine = quartersPerLine(project.noteMeter);
  const rows = Array.from({length:project.noteLines}, () => []);
  let time = 0;
  project.notes.forEach((note,index) => {
    let remaining = note.duration;
    while (remaining > 0) {
      const position = time % beatsPerLine;
      const duration = Math.min(remaining, beatsPerLine - position);
      rows[Math.floor(time / beatsPerLine)].push({note,index,position,duration,last:duration === remaining});
      time += duration;
      remaining -= duration;
    }
  });
  return rows;
}
function scoreMarkup(segments, lineIndex) {
  const beatsPerBar = quartersPerBar(project.noteMeter);
  const width = scoreInset + quartersPerLine(project.noteMeter) * quarterWidth;
  const lines = [54,66,78,90,102].map(y => '<path d="M12 '+y+'H'+width+'"/>').join('');
  const barLines = Array.from({length:barsPerLine}, (_,index) => {
    const x = scoreInset + (index + 1) * beatsPerBar * quarterWidth;
    return '<path d="M'+x+' 54v48"/>';
  }).join('');
  const altered = new Set();
  let bar = -1;
  const events = segments.map(({note,index,position,duration,last}) => {
    let remaining = duration;
    let beat = position;
    let symbol = '';
    let previousX = position === 0 && duration < note.duration ? scoreInset : undefined;
    while (remaining > 0) {
      const currentBar = Math.floor(beat / beatsPerBar);
      if (currentBar !== bar) { altered.clear(); bar = currentBar; }
      const chunk = durations.find(value => value <= Math.min(remaining, beatsPerBar - beat % beatsPerBar));
      const left = scoreInset + beat * quarterWidth;
      const x = left + chunk * quarterWidth / 2;
      let sign;
      if (note.pitch !== null) {
        const pitchPosition = Math.floor(note.pitch / 12) * 7 + pitchSteps[note.pitch % 12];
        const diatonic = pitchPosition - 35;
        const y = 122 - diatonic * 6;
        sign = accidental[note.pitch % 12];
        if (sign) altered.add(pitchPosition);
        else if (altered.delete(pitchPosition)) sign = '♮';
        const tie = (from,to) => '<path fill="none" d="M'+from+' '+y+'Q'+((from+to)/2)+' '+(y+9)+' '+to+' '+y+'"/>';
        if (previousX !== undefined) symbol += tie(previousX,x);
        if (!last && remaining === chunk) symbol += tie(x,width);
        previousX = x;
      }
      symbol += noteSymbol({...note,duration:chunk},x,sign);
      remaining -= chunk;
      beat += chunk;
    }
    const label = (note.pitch === null ? 'Pause' : noteName(note.pitch)) + ', ' + durationText(note.duration,note.pitch === null);
    return '<g role="button" tabindex="0" data-note="'+index+'" aria-label="'+label+'" aria-pressed="'+(index === selected)+'"><rect class="hit" x="'+(scoreInset + position * quarterWidth)+'" y="12" width="'+(duration * quarterWidth)+'" height="118"/>'+symbol+'</g>';
  }).join('');
  const timeSignature = lineIndex === 0 ? '<text x="37" y="75">'+project.noteMeter+
    '</text><text x="37" y="97">'+(project.noteMeter === 6 ? 8 : 4)+'</text>' : '';
  return '<svg viewBox="0 0 '+width+' 138" width="'+width+'" height="138" aria-label="Notensystem im Violinschlüssel"><g stroke="currentColor">'+lines+barLines+
    '</g><text x="12" y="100" font-size="50">𝄞</text>'+timeSignature+'<g stroke="currentColor" stroke-width="1.25">'+events+'</g></svg>';
}
function renderScore() {
  const timeline = $('note-timeline');
  timeline.style.setProperty('--score-width', scoreInset + quartersPerLine(project.noteMeter) * quarterWidth + 'px');
  const scrollByLine = [...timeline.querySelectorAll('.scroller')].map(line => line.scrollLeft);
  timeline.replaceChildren(...partitionNotes().map((segments,index) => {
    const row = document.createElement('section');
    row.className = 'score-line';
    const title = document.createElement('h4');
    title.textContent = 'Takte ' + (index * barsPerLine + 1) + '–' + ((index + 1) * barsPerLine);
    if (index === 0) {
      const preset = noteTempos.find(([bpm]) => bpm === project.noteTempo);
      title.textContent += ' · ' + (preset ? preset[1] + ' · ' : '') + '♩ = ' + project.noteTempo;
    }
    const scroller = document.createElement('div');
    scroller.className = 'scroller';
    const lengths = document.createElement('div');
    lengths.className = 'note-lengths';
    const score = document.createElement('div');
    score.className = 'note-score';
    score.innerHTML = scoreMarkup(segments,index);
    scroller.append(lengths,score);
    row.append(title,scroller);
    renderLengths(lengths,segments,scroller);
    return row;
  }));
  timeline.querySelectorAll('.scroller').forEach((line,index) => { line.scrollLeft = scrollByLine[index] ?? 0; });
  $('add-line').disabled = project.noteLines >= maxLines;
  $('score-size').textContent = (project.noteLines * barsPerLine) + ' Takte verfügbar';
  const note = project.notes[selected];
  $('edit-note').hidden = !note;
  $('lower').disabled = $('raise').disabled = !note || note.pitch === null;
  $('earlier').disabled = selected <= 0;
  $('later').disabled = selected >= project.notes.length - 1;
  for (const key of $('piano').children) key.classList.toggle('marked', Number(key.dataset.pitch) === note?.pitch);
  $('note-status').textContent = note ? 'Ausgewählt: ' + (note.pitch === null ? 'Pause' : noteName(note.pitch)) : '';
}
function renderLengths(timeline, segments, scroller) {
  timeline.replaceChildren(...segments.map(({note,index,duration:segmentDuration,last}) => {
    const block = document.createElement('div');
    const label = document.createElement('span');
    const name = note.pitch === null ? 'Pause' : noteName(note.pitch);
    const handle = button('↔', 'Tonlänge ändern', () => {});
    handle.className = 'duration-handle';
    handle.setAttribute('role','slider');
    handle.setAttribute('aria-valuemin','1');
    handle.setAttribute('aria-valuemax','5');
    handle.setAttribute('aria-describedby','length-hint');
    handle.dataset.lengthHandle = index;
    label.className = 'duration-label';
    label.setAttribute('aria-hidden','true');
    block.className = 'duration-block';
    block.classList.toggle('is-rest', note.pitch === null);
    block.classList.toggle('is-selected', index === selected);
    block.append(label);
    if (last) block.append(handle);
    function preview(duration) {
      const visibleDuration = Math.max(.25, segmentDuration + duration - note.duration);
      block.style.setProperty('--duration',visibleDuration);
      block.toggleAttribute('data-short', visibleDuration <= .5);
      const fraction = durationFraction[String(duration).replace(/^0/, '')];
      label.textContent = visibleDuration <= .5 ? fraction : name + ' · ' + fraction;
      handle.setAttribute('aria-label', (index + 1) + '. Zeichen, ' + name + ': Dauer');
      handle.setAttribute('aria-valuenow', 5 - durations.indexOf(duration));
      handle.setAttribute('aria-valuetext', durationText(duration, note.pitch === null));
      block.title = name + ' · ' + durationText(duration, note.pitch === null);
    }
    function commit(duration) {
      if (!fits(duration - note.duration)) { preview(note.duration); return; }
      note.duration = duration;
      choose(index);
      $('note-timeline').querySelector('[data-length-handle="'+index+'"]').focus({preventScroll:true});
      $('note-status').textContent = name + ' · ' + durationText(duration, note.pitch === null);
    }
    let drag;
    handle.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = {id:event.pointerId, x:event.clientX, scroll:scroller.scrollLeft, duration:note.duration};
      handle.setPointerCapture(event.pointerId);
    };
    function dragDuration(event) {
      const pixels = event.clientX - drag.x + scroller.scrollLeft - drag.scroll;
      const length = drag.duration + pixels / quarterWidth;
      return durations.reduce((best,value) => Math.abs(value-length) < Math.abs(best-length) ? value : best, drag.duration);
    }
    handle.onpointermove = event => { if (drag?.id === event.pointerId) preview(dragDuration(event)); };
    handle.onpointerup = event => {
      if (drag?.id !== event.pointerId) return;
      const duration = dragDuration(event);
      drag = undefined;
      commit(duration);
    };
    handle.onlostpointercapture = () => { if (drag) { drag = undefined; preview(note.duration); } };
    handle.onkeydown = event => {
      const direction = {ArrowRight:-1, ArrowUp:-1, ArrowLeft:1, ArrowDown:1}[event.key];
      if (!direction && !['Home','End'].includes(event.key)) return;
      event.preventDefault();
      const index = event.key === 'Home' ? durations.length - 1 : event.key === 'End' ? 0 :
        Math.min(durations.length - 1, Math.max(0, durations.indexOf(note.duration) + direction));
      commit(durations[index]);
    };
    preview(note.duration);
    return block;
  }));
}
function choose(index) {
  selected = index;
  renderScore();
}
$('note-timeline').addEventListener('click', event => {
  const group = event.target.closest('[data-note]');
  if (group) {
    choose(Number(group.dataset.note));
    $('note-timeline').querySelector('[data-note="'+selected+'"]').focus({preventScroll:true});
  }
});
$('note-timeline').addEventListener('keydown', event => {
  if (event.target.dataset.note !== undefined && ['Enter',' '].includes(event.key)) {
    event.preventDefault();
    event.target.dispatchEvent(new MouseEvent('click', {bubbles:true}));
  }
});
function changePitch(delta) {
  const note = project.notes[selected];
  if (note?.pitch == null) return;
  note.pitch = Math.min(84, Math.max(60, note.pitch + delta));
  renderScore();
}
function moveNote(delta) {
  const target = selected + delta;
  if (target < 0 || target >= project.notes.length) return;
  [project.notes[selected], project.notes[target]] = [project.notes[target], project.notes[selected]];
  choose(target);
}
async function playNotes() {
  stop();
  const current = generation;
  if (!await enablePiano() || generation !== current) return;
  let time = studioAudio.now() + .05;
  for (const {pitch,duration} of project.notes) {
    const length = duration * 60 / project.noteTempo;
    if (pitch !== null) studioAudio.keys(pitch, time, length * .92);
    time += length;
  }
}

function validProject(data) {
  const validNumber = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const rows = (items, check) => Array.isArray(items) && items.length === tracks.length && items.every(check);
  const boolean = value => typeof value === 'boolean';
  const legacy = data?.version === 1;
  if ((!legacy && data?.version !== 2) || !validNumber(data.tempo, 45, 200) || !meterOptions.includes(data.meter) ||
      ![2,4].includes(data.division) || !boolean(data.click) ||
      (data.noteMeter !== undefined && !meterOptions.includes(data.noteMeter)) ||
      (data.noteTempo !== undefined && !validNumber(data.noteTempo, 40, 200)) ||
      (!legacy && !validNumber(data.bars, 1, maxBars)) ||
      !rows(data.steps, row => Array.isArray(row) && row.length === (legacy ? barSlots : maxBars * barSlots) && row.every(boolean)) ||
      !rows(data.levels, level => validNumber(level,0,100)) || !rows(data.muted, boolean) ||
      !Array.isArray(data.notes) || data.notes.length > maxNotes ||
      (data.noteLines !== undefined && !validNumber(data.noteLines, 1, maxLines)) ||
      !data.notes.every(note => note && (note.pitch === null || validNumber(note.pitch,60,84)) && durations.includes(note.duration))) {
    throw new Error('Ungültiges Musikprojekt');
  }
  const noteMeter = data.noteMeter ?? 4;
  const required = Math.max(1, Math.ceil(totalBeats(data.notes) / quartersPerLine(noteMeter)));
  if (required > maxLines) throw new Error('Das Stück ist zu lang');
  const noteLines = Math.max(required, data.noteLines ?? 1);
  const noteTempo = data.noteTempo ?? data.tempo;
  if (!legacy) return {...data, noteLines, noteTempo, noteMeter};
  return {...data, version: 2, bars: 1, noteLines, noteTempo, noteMeter,
    steps: data.steps.map(row => [...row, ...Array((maxBars - 1) * barSlots).fill(false)])};
}
function loadProject(raw) {
  const next = validProject(JSON.parse(raw));
  stop();
  project = next;
  for (const id of ['tempo','meter','division','bars']) $(id).value = project[id];
  $('note-meter').value = project.noteMeter;
  $('click').checked = project.click;
  syncNoteTempo();
  renderBeat();
  choose(-1);
  $('project-status').textContent = 'Projekt geladen.';
}
function projectAction(action, message) {
  try { action(); } catch { $('project-status').textContent = message; }
}
for (const tab of document.querySelectorAll('[data-studio]')) {
  tab.onclick = () => {
    stop();
    for (const item of document.querySelectorAll('[data-studio]')) {
      const active = item === tab;
      item.setAttribute('aria-pressed', active);
      $(item.dataset.studio).hidden = !active;
    }
  };
}
for (const id of ['meter','division','bars']) $(id).onchange = () => {
  stop();
  project[id] = Number($(id).value);
  renderBeat();
};
$('tempo').onchange = () => {
  const parsed = Number($('tempo').value);
  project.tempo = Math.round(Math.min(200, Math.max(45, parsed || 100)));
  $('tempo').value = project.tempo;
};
function syncNoteTempo() {
  $('note-tempo').value = project.noteTempo;
  $('note-tempo-preset').value = noteTempos.some(([bpm]) => bpm === project.noteTempo) ? String(project.noteTempo) : '';
}
$('note-tempo-preset').replaceChildren(
  ...noteTempos.map(([bpm,name,meaning]) => new Option(name + ' · ' + meaning + ' (' + bpm + ' BPM)', bpm)),
  new Option('Eigenes Tempo', ''),
);
$('note-tempo-preset').onchange = () => {
  if (!$('note-tempo-preset').value) { $('note-tempo').focus(); return; }
  project.noteTempo = Number($('note-tempo-preset').value);
  syncNoteTempo();
  renderScore();
};
$('note-tempo').onchange = () => {
  project.noteTempo = Math.round(Math.max(40, Math.min(200, $('note-tempo').valueAsNumber || project.noteTempo)));
  syncNoteTempo();
  renderScore();
};
syncNoteTempo();
$('note-meter').onchange = () => {
  const meter = Number($('note-meter').value);
  const lines = Math.ceil(totalBeats(project.notes) / quartersPerLine(meter));
  if (lines > maxLines) {
    $('note-meter').value = project.noteMeter;
    $('note-status').textContent = 'Das Stück passt in dieser Taktart nicht in 64 Takte.';
    return;
  }
  project.noteMeter = meter;
  project.noteLines = Math.max(project.noteLines, lines);
  renderScore();
};
$('click').onchange = () => { project.click = $('click').checked; };
$('volume').oninput = () => studioAudio.volume(Number($('volume').value) / 100);
$('example').onclick = () => {
  project.steps = emptySteps();
  for (let i = 0; i < stepCount(); i++) {
    if (i % stepsPerBeat() !== 0) continue;
    const inBar = i % barLength();
    project.steps[inBar === 0 || (project.meter === 4 && inBar === 2 * stepsPerBeat()) ? 0 : 1][slot(i)] = true;
    project.steps[2][slot(i)] = true;
    project.steps[2][slot(i + Math.floor(stepsPerBeat() / 2))] = true;
  }
  renderBeat();
};
$('beat-play').onclick = playBeat;
$('stop').onclick = $('note-stop').onclick = stop;
$('rest').onclick = () => addNote(null);
$('note-play').onclick = playNotes;
$('lower').onclick = () => changePitch(-1);
$('raise').onclick = () => changePitch(1);
$('earlier').onclick = () => moveNote(-1);
$('later').onclick = () => moveNote(1);
$('change-duration').onclick = () => {
  const duration = Number($('duration').value);
  if (!fits(duration - project.notes[selected].duration)) return;
  project.notes[selected].duration = duration;
  renderScore();
};
$('add-line').onclick = () => {
  if (project.noteLines >= maxLines) return;
  project.noteLines++;
  renderScore();
  $('note-status').textContent = 'Vier Takte ergänzt.';
};
$('print-score').onclick = () => { stop(); window.print(); };
$('delete-note').onclick = () => { project.notes.splice(selected,1); choose(Math.min(selected, project.notes.length-1)); };
$('save').onclick = () => projectAction(() => {
  localStorage.setItem(storageKey,JSON.stringify(project));
  $('project-status').textContent = 'Projekt in diesem Browser gespeichert.';
}, 'Lokales Speichern ist in diesem Browser gerade nicht möglich.');
$('load').onclick = () => projectAction(() => loadProject(localStorage.getItem(storageKey)), 'Es gibt hier kein lesbares gespeichertes Projekt.');
$('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(project)], {type:'application/json'}));
  link.download = 'klangwerkstatt.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};
$('import').onchange = async () => {
  const file = $('import').files[0];
  if (!file) return;
  try {
    if (file.size > 100000) throw new Error('Datei zu groß');
    loadProject(await file.text());
  } catch { $('project-status').textContent = 'Die Datei enthält kein passendes Musikprojekt.'; }
  finally { $('import').value = ''; }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
window.addEventListener('pagehide', stop);
renderBeat();
renderScore();
if (new URLSearchParams(location.search).get('bereich') === 'notenwerkstatt') {
  document.querySelector('[data-studio="basics"]').click();
  document.title = 'Die Notenwerkstatt · PT-Learning-Labs';
  document.querySelector('.music h1').textContent = 'Die Notenwerkstatt';
  $('lab-qr-title').textContent = 'Die Notenwerkstatt';
  const image = $('lab-qr').querySelector('img');
  image.src = '../assets/qr-notenwerkstatt.svg';
  image.alt = 'QR-Code zur Notenwerkstatt';
  const link = $('lab-qr').querySelector('a');
  link.href += '?bereich=notenwerkstatt';
  link.textContent = link.href;
}
