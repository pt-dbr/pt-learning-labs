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
});
byId('reset-light').addEventListener('click', () => {
  sender.set('000');
  showReceived('000');
  receivedCount = 0;
  byId('received').textContent = 'Noch kein Muster empfangen.';
});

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
  division.replaceChildren();
  if (!/^\d{1,3}$/.test(input) || value > 255) {
    result.textContent = 'Gib eine ganze Zahl von 0 bis 255 ein.';
    return;
  }
  const pattern = bitsOf(value);
  byte.set(pattern);
  result.textContent = value + '₁₀ = ' + pattern + '₂. Lies die Reste von unten nach oben.';
  let remainder = value;
  do {
    const quotient = Math.floor(remainder / 2);
    const step = document.createElement('li');
    step.textContent = remainder + ' : 2 = ' + quotient + ', Rest ' + (remainder % 2);
    division.append(step);
    remainder = quotient;
  } while (remainder > 0);
});
submit('binary-form', () => {
  const input = byId('binary').value.trim();
  const result = byId('binary-result');
  if (!/^[01]{1,8}$/.test(input)) {
    result.textContent = 'Gib eine bis acht Stellen mit 0 und 1 ein.';
    return;
  }
  const sum = binarySum(input);
  byte.set(input.padStart(8, '0'));
  result.textContent = input + '₂ = ' + (sum.includes('+') ? sum + ' = ' : '') + parseInt(input, 2) + '₁₀';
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
function updateColor() {
  const rgb = channels.map(channel => Number(channel.value));
  channels.forEach((channel, index) => byId(channel.id + '-value').textContent = rgb[index]);
  const parts = rgb.map(value => value.toString(16).toUpperCase().padStart(2, '0'));
  const hex = '#' + parts.join('');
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
byId('print').addEventListener('click', () => window.print());
