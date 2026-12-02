const navigationLinks = [...document.querySelectorAll('.site-header nav a')];

function openLinkedMenu(hash) {
  const section = document.getElementById(hash.slice(1));
  if (section?.classList.contains('portal-menu')) section.open = true;
}

function setCurrentSection() {
  openLinkedMenu(location.hash);
  const target = navigationLinks.find(link => link.hash === location.hash) ?? navigationLinks[0];
  for (const link of navigationLinks) {
    if (link === target) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

for (const link of navigationLinks) {
  link.addEventListener('click', () => openLinkedMenu(link.hash));
}

window.addEventListener('hashchange', setCurrentSection);
setCurrentSection();
