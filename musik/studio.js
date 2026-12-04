'use strict';

const $ = id => document.getElementById(id);
const tracks = [['kick','Bassdrum'], ['snare','Snare'], ['closed','Hi-Hat zu'], ['open','Hi-Hat offen'],
  ['clap','Clap'], ['tom','Tom'], ['cymbal','Becken'], ['shaker','Shaker']];
const pitchNames = ['C','Cis','D','Dis','E','F','Fis','G','Gis','A','B','H'];
const pitchSteps = [0,0,1,1,2,3,3,4,4,5,6,6];
const accidental = {1:'♯', 3:'♯', 6:'♯', 8:'♯', 10:'♭'};
const durationNames = {4:'Ganze', 2:'Halbe', 1:'Viertel', '.5':'Achtel', '.25':'Sechzehntel'};
const durations = [4,2,1,.5,.25];
const quarterWidth = 120;
const scoreInset = 52;
const durationText = (duration, rest) => durationNames[String(duration).replace(/^0/, '')] + (rest ? ' Pause' : ' Note');
const durationFraction = {4:'1', 2:'½', 1:'¼', '.5':'⅛', '.25':'¹⁄₁₆'};
const storageKey = 'pt-learning-labs:musik:1';
const maxBars = 4;
const barSlots = 16;
const emptySteps = () => tracks.map(() => Array(maxBars * barSlots).fill(false));
let project = {
  version: 2, tempo: 100, meter: 4, division: 4, bars: 1, click: false,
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
  if (project.notes.length >= 32) { $('note-status').textContent = 'Die Tonfolge hat bereits 32 Zeichen.'; return; }
  project.notes.push({pitch, duration:Number($('duration').value)});
  choose(project.notes.length - 1);
  $('note-timeline').scrollLeft = $('note-timeline').scrollWidth;
}
async function playKey(key, token) {
  if (heldKeys.has(token)) return;
  const voice = {key};
  const current = generation;
  heldKeys.set(token, voice);
  key.classList.add('sounding');
  if (!await enablePiano()) { releaseKey(token); return; }
  if (generation !== current || (!voice.released && heldKeys.get(token) !== voice)) return;
  const midi = Number(key.dataset.pitch);
  voice.end = studioAudio.keys(midi, studioAudio.now() + .008, voice.released ? .25 : 1.7);
  if ($('capture').checked) addNote(midi);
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
function renderScore() {
  const total = project.notes.reduce((beats,note) => beats + note.duration, 0);
  const width = Math.max(510, scoreInset + total * quarterWidth + 24);
  const lines = [54,66,78,90,102].map(y => '<path d="M12 '+y+'H'+(width-12)+'"/>').join('');
  const altered = new Set();
  let start = scoreInset;
  const events = project.notes.map((note, index) => {
    const span = note.duration * quarterWidth;
    const x = start + span / 2;
    const left = start;
    start += span;
    let sign;
    if (note.pitch !== null) {
      const position = Math.floor(note.pitch / 12) * 7 + pitchSteps[note.pitch % 12];
      sign = accidental[note.pitch % 12];
      if (sign) altered.add(position);
      else if (altered.delete(position)) sign = '♮';
    }
    const label = (note.pitch === null ? 'Pause' : noteName(note.pitch)) + ', ' + durationNames[String(note.duration).replace(/^0/, '')];
    return '<g role="button" tabindex="0" data-note="'+index+'" aria-label="'+label+'" aria-pressed="'+(index === selected)+'"><rect class="hit" x="'+left+'" y="12" width="'+span+'" height="110"/>'+noteSymbol(note,x,sign)+'</g>';
  }).join('');
  $('score').innerHTML = '<svg width="'+width+'" height="136" aria-label="Notensystem im Violinschlüssel"><g stroke="currentColor">'+lines+
    '</g><text x="15" y="100" font-size="55">𝄞</text><g stroke="currentColor" stroke-width="1.25">'+events+'</g></svg>';
  const note = project.notes[selected];
  $('edit-note').hidden = !note;
  $('lower').disabled = $('raise').disabled = !note || note.pitch === null;
  $('earlier').disabled = selected <= 0;
  $('later').disabled = selected >= project.notes.length - 1;
  for (const key of $('piano').children) key.classList.toggle('marked', Number(key.dataset.pitch) === note?.pitch);
  $('note-status').textContent = note ? 'Ausgewählt: ' + (note.pitch === null ? 'Pause' : noteName(note.pitch)) : '';
  renderLengths();
}
function renderLengths() {
  const timeline = $('lengths');
  if (!project.notes.length) {
    timeline.textContent = 'Spiele mit „Töne übernehmen“ einen Ton oder setze eine Pause.';
    return;
  }
  timeline.replaceChildren(...project.notes.map((note, index) => {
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
    block.append(label, handle);
    function preview(duration) {
      block.style.setProperty('--duration',duration);
      block.toggleAttribute('data-short', duration <= .5);
      label.textContent = duration <= .5 ? durationFraction[String(duration).replace(/^0/, '')] : name + ' · ' + durationFraction[duration];
      handle.setAttribute('aria-label', (index + 1) + '. Zeichen, ' + name + ': Dauer');
      handle.setAttribute('aria-valuenow', 5 - durations.indexOf(duration));
      handle.setAttribute('aria-valuetext', durationText(duration, note.pitch === null));
      block.title = name + ' · ' + durationText(duration, note.pitch === null);
    }
    function commit(duration) {
      note.duration = duration;
      choose(index);
      timeline.querySelector('[data-length-handle="'+index+'"]').focus({preventScroll:true});
      $('note-status').textContent = name + ' · ' + durationText(duration, note.pitch === null);
    }
    let drag;
    handle.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = {id:event.pointerId, x:event.clientX, scroll:timeline.parentElement.scrollLeft, duration:note.duration};
      handle.setPointerCapture(event.pointerId);
    };
    function dragDuration(event) {
      const pixels = event.clientX - drag.x + timeline.parentElement.scrollLeft - drag.scroll;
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
$('score').addEventListener('click', event => {
  const group = event.target.closest('[data-note]');
  if (group) {
    choose(Number(group.dataset.note));
    $('score').querySelector('[data-note="'+selected+'"]').focus({preventScroll:true});
  }
});
$('score').addEventListener('keydown', event => {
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
    const length = duration * 60 / project.tempo;
    if (pitch !== null) studioAudio.keys(pitch, time, length * .92);
    time += length;
  }
}

function validProject(data) {
  const validNumber = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const rows = (items, check) => Array.isArray(items) && items.length === tracks.length && items.every(check);
  const boolean = value => typeof value === 'boolean';
  const legacy = data?.version === 1;
  if ((!legacy && data?.version !== 2) || !validNumber(data.tempo, 45, 200) || ![3,4,6].includes(data.meter) ||
      ![2,4].includes(data.division) || !boolean(data.click) ||
      (!legacy && !validNumber(data.bars, 1, maxBars)) ||
      !rows(data.steps, row => Array.isArray(row) && row.length === (legacy ? barSlots : maxBars * barSlots) && row.every(boolean)) ||
      !rows(data.levels, level => validNumber(level,0,100)) || !rows(data.muted, boolean) ||
      !Array.isArray(data.notes) || data.notes.length > 32 ||
      !data.notes.every(note => note && (note.pitch === null || validNumber(note.pitch,60,84)) && durations.includes(note.duration))) {
    throw new Error('Ungültiges Musikprojekt');
  }
  if (!legacy) return data;
  return {...data, version: 2, bars: 1,
    steps: data.steps.map(row => [...row, ...Array((maxBars - 1) * barSlots).fill(false)])};
}
function loadProject(raw) {
  const next = validProject(JSON.parse(raw));
  stop();
  project = next;
  for (const id of ['tempo','meter','division','bars']) $(id).value = project[id];
  $('click').checked = project.click;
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
$('change-duration').onclick = () => { project.notes[selected].duration = Number($('duration').value); renderScore(); };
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
    if (file.size > 20000) throw new Error('Datei zu groß');
    loadProject(await file.text());
  } catch { $('project-status').textContent = 'Die Datei enthält kein passendes Musikprojekt.'; }
  finally { $('import').value = ''; }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
window.addEventListener('pagehide', stop);
renderBeat();
renderScore();
