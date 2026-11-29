const byId = id => document.getElementById(id);
const fortunes = [
  'Heute darf die To-do-Liste alleine nachsitzen.',
  'Eine Rundmail beantwortet sich selten besser nach 22 Uhr.',
  'Das Kopierpapier ist alle. Dein Feierabend beginnt trotzdem.',
  'Der Kaffee ist warm. Das ist fürs Erste ein ausreichender Lernerfolg.',
  '„Nur noch ganz kurz“ ist keine Zeiteinheit.',
  'Der frühe Vogel kann mich mal. Ich habe erst zur zweiten Stunde.',
  'Pädagogische Geduld ist eine nachwachsende Ressource. Allerdings nur unter regelmäßiger Kaffeezufuhr.',
  'Manche Probleme lösen sich von allein. Andere bekommen eine eigene Arbeitsgruppe.',
  'Wer Ordnung hält, ist nur zu faul, seine Arbeitsblätter neu zu erstellen.',
  'Der Weg zur Hölle ist mit gut gemeinten Schulentwicklungskonzepten gepflastert.',
  'Nicht jede Unterrichtsstunde muss ein Feuerwerk sein. Manchmal reicht es, wenn nichts brennt.',
  'Hinter jeder erfolgreichen Lehrkraft steht ein Drucker, der ausnahmsweise funktioniert.',
  'Die natürliche Lebenserwartung eines Kugelschreibers im Lehrerzimmer beträgt ungefähr sieben Minuten.',
  'Wenn Plan A nicht funktioniert, improvisiere. Nenne es anschließend binnendifferenzierten Unterricht.',
  'Eine Konferenz endet nicht, wenn alles gesagt wurde, sondern wenn es alle gesagt haben.',
  'Deine innere Mitte befindet sich vermutlich irgendwo zwischen Kaffeemaschine und Ferienbeginn.',
  'Heute schon individuell gefördert? Dann fördere jetzt individuell deinen Koffeinspiegel.',
  'Schulorganisation ist die Kunst, zwölf Dinge gleichzeitig zu erledigen, während jemand ein dreizehntes von dir möchte.',
  'Wer im Lehrerzimmer ‚Ich hätte da eine Idee‘ sagt, hat sich versehentlich für die nächste Arbeitsgruppe gemeldet.',
  'Wenn dir das Leben Zitronen gibt, erstelle bloß kein kompetenzorientiertes Arbeitsblatt daraus.',
  'Auch pädagogisch wertvolle Menschen dürfen pädagogisch wertlos auf dem Sofa liegen.',
  'Der Unterschied zwischen Theorie und Praxis? In der Theorie haben alle Schüler einen Stift.',
  'Manchmal ist die beste Fördermaßnahme eine Förderung der eigenen Freizeit.',
  'Dein Schutzengel hat inzwischen eine Vertretungsstelle beantragt.',
  'Du musst heute nicht die Welt retten. Du hast morgen sowieso wieder Aufsicht.',
];
let fortuneIndex = 0;
byId('next-fortune').addEventListener('click', () => {
  if (Math.random() < 1 / 50) {
    byId('fortune').textContent = 'Systemfehler 418 - die Lehrkraft ist alle. Bitte Kaffee nachfüllen.';
    return;
  }
  fortuneIndex = (fortuneIndex + 1) % fortunes.length;
  byId('fortune').textContent = '„' + fortunes[fortuneIndex] + '“';
});

const papers = [...byId('paperwork').querySelectorAll('li')];
const resetPapers = byId('paper-reset');
function updatePaperStatus() {
  const shredded = papers.filter(paper => paper.classList.contains('shredded')).length;
  byId('paper-status').textContent = shredded + ' von ' + papers.length + ' Zetteln geschreddert.';
  resetPapers.disabled = shredded === 0;
}
papers.forEach((paper, index) => {
  const button = paper.querySelector('button');
  button.setAttribute('aria-label', paper.querySelector('span').textContent + ' schreddern');
  button.addEventListener('click', () => {
    paper.classList.add('shredded');
    button.disabled = true;
    button.textContent = 'Geschreddert';
    const next = [...papers.slice(index + 1), ...papers.slice(0, index)]
      .find(item => !item.querySelector('button').disabled);
    updatePaperStatus();
    (next?.querySelector('button') ?? resetPapers).focus();
  });
});
resetPapers.addEventListener('click', () => {
  for (const paper of papers) {
    paper.classList.remove('shredded');
    const button = paper.querySelector('button');
    button.disabled = false;
    button.textContent = 'Schreddern';
  }
  updatePaperStatus();
  papers[0].querySelector('button').focus();
});

const dogs = byId('dogs');
const bedMessages = [
  '0 Hunde · Platz für beide.',
  '1 Hund · Natürlich in der Mitte.',
  '2 Hunde · Die Menschen rücken zusammen.',
  '3 Hunde · Die Decke ist offiziell Hundebesitz.',
  '4 Hunde · Die Menschen schlafen quer.',
  '5 Hunde · Die Menschen könnten alternativ das Körbchen benutzen.',
];
function arrangeDogs() {
  const count = dogs.valueAsNumber;
  byId('dog-icons').textContent = '🐶'.repeat(count);
  byId('dog-result').textContent = bedMessages[count];
}
dogs.addEventListener('input', arrangeDogs);
arrangeDogs();

const room = byId('rain-room');
const stop = byId('stop');
const audioButton = byId('rain-audio');
const rainStatus = byId('rain-status');
let audio;

function stopRain() {
  const context = audio;
  audio = undefined;
  audioButton.textContent = 'Regengeräusch einschalten';
  audioButton.setAttribute('aria-pressed', 'false');
  if (context && context.state !== 'closed') context.close().catch(() => {});
}

stop.addEventListener('click', () => room.showModal());
room.addEventListener('close', () => {
  stopRain();
  rainStatus.textContent = '';
  stop.focus();
});
audioButton.addEventListener('click', async () => {
  rainStatus.textContent = '';
  if (audio) {
    stopRain();
    return;
  }
  let context;
  try {
    context = new AudioContext();
    audio = context;
    await context.resume();
    if (audio !== context || !room.open) return;
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1250;
    const volume = context.createGain();
    volume.gain.value = .10;
    source.connect(filter).connect(volume).connect(context.destination);
    source.start();
    audioButton.textContent = 'Regengeräusch ausschalten';
    audioButton.setAttribute('aria-pressed', 'true');
  } catch {
    if (audio === context && room.open) {
      stopRain();
      rainStatus.textContent = 'Regengeräusch ist in diesem Browser gerade nicht verfügbar.';
    }
  }
});
