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
