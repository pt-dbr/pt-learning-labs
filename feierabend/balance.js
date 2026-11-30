const phrases = {
  aufgabe: {
    freundlich: 'Ich helfe gern, wenn wir gemeinsam Platz dafür schaffen. Welche meiner bisherigen Aufgaben kann dafür warten?',
    sachlich: 'Meine Aufgaben für heute sind eingeplant. Wenn die neue Aufgabe Vorrang hat, müssen wir gemeinsam festlegen, was zurückgestellt wird.',
    bestimmt: 'Ich kann die Aufgabe heute nicht zusätzlich übernehmen. Wenn sie dringend ist, brauche ich eine Entscheidung darüber, welche andere Aufgabe entfällt.',
  },
  mail: {
    freundlich: 'Vielen Dank für Ihre Nachricht. Ich melde mich während meiner regulären Arbeitszeit bei Ihnen.',
    sachlich: 'Ich bearbeite Nachrichten während meiner regulären Arbeitszeit. In diesem Rahmen antworte ich auf Ihr Anliegen.',
    bestimmt: 'Außerhalb meiner vereinbarten Arbeitszeit bin ich nicht erreichbar. Ich bearbeite Ihre Nachricht zum nächsten möglichen Arbeitszeitpunkt.',
  },
  gespraech: {
    freundlich: 'Ich möchte Ihr Anliegen verstehen. Können wir bitte ruhig und respektvoll weiterreden?',
    sachlich: 'Ich bespreche das Anliegen gern. Dafür brauchen wir einen respektvollen Gesprächston.',
    bestimmt: 'Ich unterbreche das Gespräch, wenn es bei persönlichen Angriffen bleibt. Wir können zu einem späteren Zeitpunkt weiterreden.',
  },
  entlastung: {
    freundlich: 'Können wir uns gemeinsam ansehen, was mich gerade besonders beansprucht? Ich würde gern überlegen, wo Unterstützung möglich ist.',
    sachlich: 'Ich möchte einen Termin vereinbaren, um die aktuelle Belastung und konkrete Möglichkeiten zur Entlastung zu besprechen.',
    bestimmt: 'Die derzeitige Aufgabenverteilung ist für mich so nicht tragbar. Ich bitte um ein Gespräch und eine konkrete Vereinbarung zur Entlastung.',
  },
};
const byId = id => document.getElementById(id);
const situation = byId('situation');
const tone = byId('tone');
const phrase = byId('phrase');
const status = byId('copy-status');

function showPhrase() {
  phrase.textContent = phrases[situation.value][tone.value];
  status.textContent = '';
}
situation.addEventListener('change', showPhrase);
tone.addEventListener('change', showPhrase);
byId('copy-phrase').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(phrase.textContent);
    status.textContent = 'Formulierung kopiert.';
  } catch {
    status.textContent = 'Markiere den Text und kopiere ihn über dein Gerät.';
    phrase.focus();
  }
});
showPhrase();
byId('phrasing').hidden = false;

const finish = byId('finish');
const closing = byId('closing');
finish.hidden = false;
finish.addEventListener('click', () => {
  closing.hidden = !closing.hidden;
  finish.setAttribute('aria-expanded', String(!closing.hidden));
  finish.textContent = closing.hidden ? 'Für heute abschließen' : 'Abschlusstext ausblenden';
});
const tracks = {
  piano: ['meditation-impromptu-02.mp3', 'USUAN1100162', 'Meditation Impromptu 02'],
  soaring: ['soaring.mp3', 'USUAN1600040', 'Soaring'],
  ethereal: ['ethereal-relaxation.mp3', 'USUAN2100031', 'Ethereal Relaxation'],
};
const morning = byId('morning-room');
const openMorning = byId('open-morning');
const morningSettings = byId('morning-settings');
const toggleMorningSettings = byId('toggle-morning-settings');
const morningTone = byId('morning-tone');
const brightness = byId('morning-brightness');
const track = byId('morning-track');
const audio = byId('morning-audio');
const credit = byId('morning-credit');
const source = byId('morning-source');
const duration = byId('morning-duration');
const morningStatus = byId('morning-status');
let morningTimer;
audio.volume = .35;

function scheduleMorningEnd() {
  window.clearTimeout(morningTimer);
  const minutes = Number(duration.value);
  morningStatus.textContent = minutes ? 'Der Ruhemodus endet ab jetzt in ' + minutes + ' Minuten.' : '';
  if (minutes) morningTimer = window.setTimeout(() => morning.close(), minutes * 60_000);
}

openMorning.hidden = false;
openMorning.addEventListener('click', () => {
  setMorningSettings(true);
  morning.showModal();
  scheduleMorningEnd();
});
function setMorningSettings(expanded) {
  morningSettings.hidden = !expanded;
  toggleMorningSettings.setAttribute('aria-expanded', String(expanded));
  toggleMorningSettings.textContent = expanded ? 'Bedienung ausblenden' : 'Bedienung einblenden';
}
toggleMorningSettings.addEventListener('click', () => setMorningSettings(morningSettings.hidden));
morningTone.addEventListener('change', () => { morning.dataset.tone = morningTone.value; });
brightness.addEventListener('input', () => {
  morning.style.setProperty('--scene-light', String(brightness.valueAsNumber / 100));
});
duration.addEventListener('change', scheduleMorningEnd);
track.addEventListener('change', () => {
  audio.pause();
  const selected = tracks[track.value];
  audio.hidden = credit.hidden = !selected;
  if (selected) {
    const [file, isrc, title] = selected;
    audio.src = 'audio/' + file;
    source.href = 'https://incompetech.com/music/royalty-free/index.html?isrc=' + isrc;
    source.textContent = title;
  } else {
    audio.removeAttribute('src');
    audio.load();
  }
});
morning.addEventListener('close', () => {
  window.clearTimeout(morningTimer);
  audio.pause();
  openMorning.focus();
});
