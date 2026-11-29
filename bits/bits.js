const byId = id => document.getElementById(id);
const bitsOf = (value, width = 8) => value.toString(2).padStart(width, '0');
const weights = [128, 64, 32, 16, 8, 4, 2, 1];

function switchBank(container, labels, onChange) {
  const buttons = labels.map(({name, caption}) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bit-switch';
    button.innerHTML = '<span class="lamp" aria-hidden="true"></span><span class="bit-state" aria-hidden="true"></span><small></small>';
    button.lastElementChild.textContent = caption;
    button.setAttribute('aria-label', name);
    container.append(button);
    return button;
  });

  function read() {
    return buttons.map(button => Number(button.getAttribute('aria-pressed') === 'true')).join('');
  }

  function set(pattern) {
    buttons.forEach((button, index) => {
      const on = pattern[index] === '1';
      button.setAttribute('aria-pressed', String(on));
      button.querySelector('.bit-state').textContent = on ? '1 · an' : '0 · aus';
    });
    onChange?.(read());
  }

  buttons.forEach((button, index) => button.addEventListener('click', () => {
    const pattern = [...read()];
    pattern[index] = pattern[index] === '1' ? '0' : '1';
    set(pattern);
  }));
  set('0'.repeat(buttons.length));
  return {read, set};
}

const positions = ['Links', 'Mitte', 'Rechts'];
const sender = switchBank(byId('sender'), positions.map(position => ({name: 'Lampe ' + position, caption: position})));
const receiver = byId('receiver');
for (const position of positions) {
  const lamp = document.createElement('span');
  lamp.className = 'lamp receiver-lamp';
  receiver.append(lamp);
}
let receivedCount = 0;
function showReceived(pattern) {
  [...receiver.children].forEach((lamp, index) => lamp.classList.toggle('lit', pattern[index] === '1'));
}
byId('send').addEventListener('click', () => {
  const pattern = sender.read();
  showReceived(pattern);
  receivedCount += 1;
  byId('received').textContent = 'Signal ' + receivedCount + ' empfangen · Muster: ' + pattern.split('').join(' ');
  const log = byId('signal-log');
  const signal = document.createElement('li');
  signal.textContent = pattern;
  log.append(signal);
  if (log.childElementCount > 12) log.firstElementChild.remove();
  checkLightSignal(pattern);
});
byId('reset-light').addEventListener('click', () => {
  sender.set('000');
  showReceived('000');
  receivedCount = 0;
  byId('signal-log').replaceChildren();
  byId('received').textContent = 'Noch kein Muster empfangen.';
});

const lampCount = byId('code-lamp-count');
const codeSender = byId('code-sender');
const codeLog = byId('code-log');
const codeReceived = byId('code-received');
let customCode;

function resetCodeReceiver() {
  codeLog.replaceChildren();
  codeReceived.textContent = 'Noch kein eigenes Muster empfangen.';
}

function buildCustomCode() {
  codeSender.replaceChildren();
  const labels = Array.from({length: Number(lampCount.value)}, (_, index) => ({
    name: 'Lampe ' + (index + 1) + ' von links',
    caption: 'Lampe ' + (index + 1),
  }));
  customCode = switchBank(codeSender, labels, pattern => {
    byId('code-pattern').textContent = pattern;
  });
  resetCodeReceiver();
}

lampCount.addEventListener('change', buildCustomCode);
byId('send-code').addEventListener('click', () => {
  const pattern = customCode.read();
  const entry = document.createElement('li');
  entry.textContent = pattern;
  codeLog.append(entry);
  if (codeLog.childElementCount > 16) codeLog.firstElementChild.remove();
  codeReceived.textContent = 'Empfangen: ' + pattern.split('').join(' ');
});
byId('reset-code').addEventListener('click', () => {
  customCode.set('0'.repeat(Number(lampCount.value)));
  resetCodeReceiver();
});
buildCustomCode();

function binarySum(pattern) {
  const active = [...pattern].reverse().flatMap((bit, index) => bit === '1' ? [2 ** index] : []).reverse();
  return active.length ? active.join(' + ') : '0';
}
const superscripts = '⁰¹²³⁴⁵⁶⁷';
const byte = switchBank(byId('byte'), weights.map((weight, index) => ({
  name: 'Bit mit Stellenwert ' + weight,
  caption: '2' + superscripts[7 - index] + ' = ' + weight,
})), pattern => {
  const value = parseInt(pattern, 2);
  const sum = binarySum(pattern);
  byId('byte-value').textContent = pattern + '₂ = ' + (sum.includes('+') ? sum + ' = ' : '') + value + '₁₀';
});
function submit(form, action) {
  byId(form).addEventListener('submit', event => {
    event.preventDefault();
    action();
  });
}
submit('decimal-form', () => {
  const input = byId('decimal').value.trim();
  const value = Number(input);
  const result = byId('decimal-result');
  const division = byId('division');
  const cells = [...byId('place-value-bits').querySelectorAll('td')];
  const direction = byId('remainder-direction');
  division.replaceChildren();
  cells.forEach(cell => { cell.textContent = '–'; });
  direction.hidden = true;
  if (!/^\d{1,3}$/.test(input) || value > 255) {
    result.textContent = 'Gib eine ganze Zahl von 0 bis 255 ein.';
    return;
  }
  const pattern = bitsOf(value);
  byte.set(pattern);
  result.textContent = value + '₁₀ = ' + pattern + '₂';
  direction.hidden = false;
  let remainder = value;
  let position = cells.length - 1;
  do {
    const quotient = Math.floor(remainder / 2);
    const bit = remainder % 2;
    const step = document.createElement('li');
    step.textContent = remainder + ' : 2 = ' + quotient + ', Rest ' + bit;
    if (position === cells.length - 1) {
      const pointer = document.createElement('span');
      pointer.className = 'remainder-pointer';
      pointer.textContent = ' → ganz rechts zum Stellenwert 1';
      step.append(pointer);
    }
    division.append(step);
    cells[position].textContent = bit;
    position -= 1;
    remainder = quotient;
  } while (remainder > 0);
  cells.slice(0, position + 1).forEach(cell => { cell.textContent = '0'; });
});
const binaryInput = byId('binary');
const binaryResult = byId('binary-result');
const binaryTable = document.querySelector('.binary-place-value');
const binaryCells = [...binaryTable.tBodies[0].rows[0].cells];
const binaryHeaders = [...binaryTable.tHead.rows[0].cells];

function updateBinaryTable() {
  const input = binaryInput.value.trim();
  const valid = /^[01]{1,8}$/.test(input);
  const display = (valid ? input : '').padStart(binaryCells.length, '–');
  binaryCells.forEach((cell, index) => {
    const bit = display[index];
    cell.textContent = bit;
    cell.classList.toggle('active-place', bit === '1');
    binaryHeaders[index].classList.toggle('active-place', bit === '1');
  });
  return valid ? input : '';
}

binaryInput.addEventListener('input', () => {
  updateBinaryTable();
  binaryResult.textContent = '';
});
updateBinaryTable();

submit('binary-form', () => {
  const input = updateBinaryTable();
  if (!input) {
    binaryResult.textContent = 'Gib eine bis acht Stellen mit 0 und 1 ein.';
    return;
  }
  const sum = binarySum(input);
  byte.set(input.padStart(8, '0'));
  binaryResult.textContent = input + '₂ = ' + (sum.includes('+') ? sum + ' = ' : '') + parseInt(input, 2) + '₁₀';
});

submit('ascii-encode', () => {
  const value = byId('ascii-text').value;
  const output = byId('ascii-encoded');
  if (/[^\x20-\x7e]/.test(value)) {
    output.textContent = 'Nutze druckbare ASCII-Zeichen, etwa A–Z, a–z, Ziffern und Satzzeichen. Umlaute und Emojis gehören nicht dazu.';
    return;
  }
  output.textContent = [...value].map(char => bitsOf(char.charCodeAt(0))).join(' ');
});
submit('ascii-decode', () => {
  const groups = byId('ascii-bits').value.trim().split(/\s+/);
  const output = byId('ascii-decoded');
  if (!groups.every(group => /^[01]{8}$/.test(group))) {
    output.textContent = 'Nutze genau acht Bits pro Zeichen und trenne die Gruppen durch Leerzeichen.';
    return;
  }
  const values = groups.map(group => parseInt(group, 2));
  if (values.some(value => value < 32 || value > 126)) {
    output.textContent = 'Mindestens eine Gruppe liegt außerhalb der druckbaren ASCII-Zeichen (32 bis 126).';
    return;
  }
  output.textContent = '„' + String.fromCharCode(...values) + '“';
});

const channels = ['red', 'green', 'blue'].map(byId);
const hexCode = rgb => '#' + rgb.map(value => value.toString(16).toUpperCase().padStart(2, '0')).join('');

function updateColor() {
  const rgb = channels.map(channel => Number(channel.value));
  channels.forEach((channel, index) => byId(channel.id + '-value').textContent = rgb[index]);
  const hex = hexCode(rgb);
  byId('swatch').style.backgroundColor = hex;
  byId('color-code').textContent = hex + ' · ' + rgb.map(value => bitsOf(value)).join(' ');
  byId('hex').value = hex;
}
byId('channels').addEventListener('input', () => {
  byId('hex-message').textContent = '';
  updateColor();
});
submit('hex-form', () => {
  const hex = byId('hex').value.trim().replace(/^#/, '');
  const message = byId('hex-message');
  if (!/^[0-9a-f]{6}$/i.test(hex)) {
    message.textContent = 'Gib sechs Zeichen von 0–9 oder A–F ein. Ein # am Anfang ist erlaubt.';
    return;
  }
  channels.forEach((channel, index) => channel.value = parseInt(hex.slice(index * 2, index * 2 + 2), 16));
  updateColor();
  message.textContent = 'Farbe angezeigt.';
});
updateColor();
const workshops = [...document.querySelectorAll('.lab-panel')];
const workshopLinks = [...document.querySelectorAll('.workshop-card')];

function showWorkshop() {
  const id = location.hash.slice(1);
  for (const workshop of workshops) workshop.hidden = workshop.id !== id;
  for (const link of workshopLinks) {
    if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  const selected = workshops.find(workshop => workshop.id === id);
  if (selected) {
    const title = selected.querySelector('h2');
    title.tabIndex = -1;
    title.focus({preventScroll: true});
    selected.scrollIntoView();
  }
}

window.addEventListener('hashchange', showWorkshop);
showWorkshop();

function practice(id, tasks) {
  const panel = document.querySelector('[data-practice="' + id + '"]');
  const prompt = panel.querySelector('.training-prompt');
  const feedback = panel.querySelector('.training-feedback');
  const answer = panel.querySelector('.training-answer');
  let index = 0;

  function showTask() {
    prompt.textContent = (index + 1) + ' / ' + tasks.length + ' · ' + tasks[index].prompt;
    feedback.textContent = '';
    if (answer) answer.value = '';
  }

  function check(value) {
    const task = tasks[index];
    feedback.textContent = value === task.answer ? 'Genau! ' + task.reason : task.hint;
  }

  panel.querySelector('.training-next').addEventListener('click', () => {
    index = (index + 1) % tasks.length;
    showTask();
  });
  showTask();
  return {panel, check};
}

const lightPractice = practice('licht', [
  {prompt: 'Sende „Hallo“. Dafür leuchtet nur die rechte Lampe.', answer: '001', reason: 'Rechts leuchtet und die anderen Lampen sind aus.', hint: 'Schau von links nach rechts. Nur die rechte Lampe darf leuchten.'},
  {prompt: 'Sende „Nein“. Dafür leuchten die mittlere und die rechte Lampe.', answer: '011', reason: 'Das Muster 011 steht in unserer Tabelle für „Nein“.', hint: 'Lass die linke Lampe aus. Schalte die beiden anderen ein.'},
  {prompt: 'Sendet ihr „Pause“? Nutze diesmal allein die Code-Tabelle.', answer: '100', reason: 'Die Code-Tabelle ordnet 100 der Nachricht „Pause“ zu.', hint: 'Öffne die Code-Tabelle. Lies das Muster von links nach rechts.'},
]);
const checkLightSignal = lightPractice.check;

const bytePractice = practice('zahlen', [
  {prompt: 'Baue die Zahl 13.', answer: 13, reason: '8 + 4 + 1 = 13.', hint: 'Beginne mit dem größten Stellenwert, der in 13 hineinpasst.'},
  {prompt: 'Baue das Doppelte von 13.', answer: 26, reason: '16 + 8 + 2 = 26.', hint: 'Überlege, was passiert, wenn jede aktive Stelle um eins nach links wandert.'},
  {prompt: 'Baue den größten Wert, der mit acht Bits möglich ist.', answer: 255, reason: 'Alle acht Stellenwerte zusammen ergeben 255.', hint: 'Jede ausgeschaltete Stelle verringert die Summe.'},
]);
bytePractice.panel.querySelector('.training-check').addEventListener('click', () => bytePractice.check(parseInt(byte.read(), 2)));

const asciiPractice = practice('ascii', [
  {prompt: '01001000 01001001', answer: 'HI', reason: 'Die beiden Bytes stehen für H und I.', hint: 'Entschlüssele beide Bytes getrennt. Achte auf Großbuchstaben.'},
  {prompt: '01000010 01101001 01110100', answer: 'Bit', reason: 'Ein großes B unterscheidet sich im Code vom kleinen b.', hint: 'Übernimm die Groß- und Kleinschreibung aus dem Decoder.'},
  {prompt: '00110000 00110001', answer: '01', reason: 'ASCII 48 und 49 stehen für die Zeichen 0 und 1.', hint: 'Gesucht sind die Zeichen aus der ASCII-Tabelle, nicht die Dezimalwerte der Bytes.'},
]);
asciiPractice.panel.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  asciiPractice.check(asciiPractice.panel.querySelector('.training-answer').value.trim());
});

const colorPractice = practice('farben', [
  {prompt: 'Mische Rot und Grün auf volle Stärke. Lass Blau ausgeschaltet.', answer: '#FFFF00', reason: 'Rotes und grünes Licht ergeben zusammen Gelb.', hint: 'Volle Stärke entspricht 255 oder FF. Aus bedeutet 0 oder 00.'},
  {prompt: 'Baue ein Grau mit genau 128 in jedem Kanal.', answer: '#808080', reason: 'Gleich starke Kanäle ergeben einen Grauton.', hint: 'Stelle Rot, Grün und Blau auf denselben Wert.'},
  {prompt: 'Rekonstruiere die Farbe mit diesen drei Bytes: 01000000 10000000 11111111.', answer: '#4080FF', reason: 'Die Bytes entsprechen 64, 128 und 255 in Dezimal.', hint: 'Wandle jedes Byte einzeln um. Lies die Reihenfolge als Rot, Grün und Blau.'},
]);
colorPractice.panel.querySelector('.training-check').addEventListener('click', () => colorPractice.check(hexCode(channels.map(channel => Number(channel.value)))));
