'use strict';

const $ = id => document.getElementById(id);
const inputIds = ['a-top', 'a-bottom', 'b-top', 'b-bottom'];
const setup = $('problem');
const kgvForm = $('kgv');
const expand = $('expand');
const steps = $('result-steps');
let current;

function gcd(a, b) {
  a = Math.abs(a);
  while (b) [a, b] = [b, a % b];
  return a;
}
function integer(input) {
  return input.value !== '' && Number.isSafeInteger(input.valueAsNumber) ? input.valueAsNumber : NaN;
}
function feedback(id, message) { $(id).textContent = message; }
function lock(form, locked) {
  for (const field of form.querySelectorAll('input')) field.readOnly = locked;
  form.querySelector('button[type=submit]').disabled = locked;
}
function resetSteps() {
  current = undefined;
  $('kgv-box').hidden = expand.hidden = $('complete').hidden = true;
  kgvForm.reset();
  expand.reset();
  lock(kgvForm, false);
  lock(expand, false);
  lock(setup, false);
  $('operator').disabled = false;
  $('new-problem').hidden = true;
  steps.replaceChildren();
  for (const id of ['problem-feedback', 'kgv-feedback', 'expand-feedback']) feedback(id, '');
}
setup.addEventListener('submit', event => {
  event.preventDefault();
  const values = inputIds.map(id => integer($(id)));
  resetSteps();
  const [a, b, c, d] = values;
  if (values.some((value, i) => !Number.isInteger(value) || value < i % 2 || value > 99)) {
    feedback('problem-feedback', 'Gib ganze Zähler von 0 bis 99 und Nenner von 1 bis 99 ein.');
    return;
  }
  if (b === d) {
    feedback('problem-feedback', 'Wähle zwei verschiedene Nenner.');
    return;
  }
  const operator = $('operator').value;
  current = {a, b, c, d, operator, denominator: (b / gcd(b, d)) * d};
  $('kgv-question').textContent = 'Gesucht ist das kgV von ' + b + ' und ' + d + '.';
  $('kgv-box').hidden = false;
  lock(setup, true);
  $('operator').disabled = true;
  $('new-problem').hidden = false;
  $('kgv-value').focus();
});
$('new-problem').addEventListener('click', () => {
  resetSteps();
  $('a-top').focus();
});

kgvForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!current) return;
  const guess = integer($('kgv-value'));
  if (guess !== current.denominator) {
    const common = Number.isInteger(guess) && guess > 0 && guess % current.b === 0 && guess % current.d === 0;
    feedback('kgv-feedback', common
      ? 'Das ist ein gemeinsames Vielfaches. Gibt es ein kleineres?'
      : 'Diese Zahl muss durch beide Nenner ohne Rest teilbar sein.');
    return;
  }
  feedback('kgv-feedback', 'Richtig! Der gemeinsame Nenner ist ' + guess + '.');
  for (const field of document.querySelectorAll('.common-denominator')) field.textContent = guess;
  document.querySelector('.operation').textContent = current.operator === '+' ? '+' : '−';
  lock(kgvForm, true);
  expand.hidden = false;
  $('factor-left').focus();
});

expand.addEventListener('submit', event => {
  event.preventDefault();
  if (!current || kgvForm.querySelector('button').disabled === false) return;
  const {a, b, c, d, denominator, operator} = current;
  const left = denominator / b;
  const right = denominator / d;
  if (integer($('factor-left')) !== left || integer($('factor-right')) !== right) {
    feedback('expand-feedback', 'Teile den gemeinsamen Nenner durch den jeweiligen alten Nenner.');
    return;
  }
  const first = a * left, second = c * right;
  if (integer($('a-expanded')) !== first || integer($('b-expanded')) !== second) {
    feedback('expand-feedback', 'Multipliziere jeden alten Zähler mit seiner Erweiterungszahl.');
    return;
  }
  feedback('expand-feedback', 'Beide Brüche sind richtig erweitert.');
  lock(expand, true);
  const numerator = operator === '+' ? first + second : first - second;
  fractionStep(operator === '+' ? 'Addieren' : 'Subtrahieren', 'Rechne mit den Zählern. Übernimm den gemeinsamen Nenner.', (n, d) => {
    if (d !== denominator) return 'Der Nenner bleibt gleich. Übernimm den gemeinsamen Nenner.';
    if (n !== numerator) return operator === '+' ? 'Addiere die beiden erweiterten Zähler.' : 'Ziehe den rechten erweiterten Zähler vom linken ab.';
    return '';
  }, (n, d) => continueResult(n, d));
});

function makeField(label, className = '') {
  const input = document.createElement('input');
  input.type = 'number';
  input.step = 1;
  input.required = true;
  input.setAttribute('aria-label', label);
  if (className) input.className = className;
  return input;
}
function makeFraction(title, equation) {
  const fraction = document.createElement('div');
  fraction.className = 'fraction';
  const numerator = makeField(title + ': Zähler');
  const denominator = makeField(title + ': Nenner');
  denominator.min = 1;
  fraction.append(numerator, denominator);
  equation.append(fraction);
  return [numerator, denominator];
}
function appendStep(title, instruction, buildFields, verify, next) {
  const form = document.createElement('form');
  form.className = 'fraction-stage';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const hint = document.createElement('p');
  hint.textContent = instruction;
  const equation = document.createElement('div');
  equation.className = 'equation';
  const equal = document.createElement('span');
  equal.className = 'equal';
  equal.textContent = '=';
  equal.setAttribute('aria-hidden', 'true');
  equation.append(equal);
  const fields = buildFields(equation);
  const button = document.createElement('button');
  button.type = 'submit';
  button.textContent = title + ' prüfen';
  const message = document.createElement('p');
  message.className = 'feedback';
  message.setAttribute('role', 'status');
  form.append(equation, heading, hint, button, message);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = fields.map(integer);
    message.textContent = values.some(value => !Number.isInteger(value)) ? 'Trage ganze Zahlen ein.' : verify(...values);
    if (message.textContent) return;
    lock(form, true);
    next(...values);
  });
  steps.append(form);
  fields[0].focus();
}
function fractionStep(title, instruction, verify, next) {
  appendStep(title, instruction, equation => makeFraction(title, equation), verify, next);
}

function continueResult(n, d) {
  if (gcd(n, d) > 1) {
    fractionStep('Kürzen', 'Teile Zähler und Nenner durch dieselbe ganze Zahl größer als 1.', (top, bottom) => {
      if (bottom < 1 || bottom >= d || d % bottom !== 0 || top * (d / bottom) !== n) {
        return 'Teile beide Zahlen durch dieselbe Zahl. Der neue Nenner muss kleiner sein.';
      }
      return '';
    }, continueResult);
    return;
  }
  if (Math.abs(n) >= d) {
    const whole = Math.floor(Math.abs(n) / d);
    const rest = Math.abs(n) % d;
    const title = rest ? 'Gemischte Zahl' : 'Ganze Zahl';
    appendStep(title, rest ? 'Teile den Zähler durch den Nenner. Der Rest kommt in den Zähler des Restbruchs.' :
      'Der Bruch geht ohne Rest auf. Trage die Anzahl der Ganzen ein.', equation => {
      if (n < 0) {
        const sign = document.createElement('span');
        sign.className = 'mixed-sign';
        sign.textContent = '−';
        equation.append(sign);
      }
      const field = makeField('Anzahl der Ganzen', 'whole');
      field.min = 0;
      equation.append(field);
      return rest ? [field, ...makeFraction('Restbruch', equation)] : [field];
    }, (entered, top, bottom) => entered === whole && (!rest || (top === rest && bottom === d)) ? '' :
      'Prüfe, wie oft der Nenner in den Zähler passt und was dabei übrig bleibt.', finish);
    return;
  }
  finish();
}
function finish() {
  $('complete').hidden = false;
}
