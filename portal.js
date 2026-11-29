const filters = document.querySelector('#filters');
const subject = document.querySelector('#fach');
const status = document.querySelector('#status');
const entries = [...document.querySelectorAll('#catalog li')];
const noResults = document.querySelector('#no-results');
const filterCount = document.querySelector('#filter-count');

function filterCatalog() {
  let visible = 0;
  for (const entry of entries) {
    const matchesSubject = !subject.value || entry.dataset.fach.split(' ').includes(subject.value);
    const matchesStatus = !status.value || entry.dataset.status === status.value;
    entry.hidden = !(matchesSubject && matchesStatus);
    if (!entry.hidden) visible += 1;
  }
  noResults.hidden = visible > 0;
  filterCount.textContent = visible === 1 ? '1 Labor angezeigt' : `${visible} Labore angezeigt`;
}
filters.addEventListener('change', filterCatalog);
filters.hidden = false;
filterCatalog();

const navigationLinks = [...document.querySelectorAll('.site-header nav a')];
function setCurrentSection() {
  const target = navigationLinks.find(link => link.hash === location.hash) ?? navigationLinks[0];
  for (const link of navigationLinks) {
    if (link === target) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', setCurrentSection);
setCurrentSection();

const dogs = document.querySelector('#dogs');
const dogIcons = document.querySelector('#dog-icons');
const dogResult = document.querySelector('#dog-result');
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
  dogIcons.textContent = '🐶'.repeat(count);
  dogResult.textContent = bedMessages[count];
}
dogs.addEventListener('input', arrangeDogs);
arrangeDogs();
