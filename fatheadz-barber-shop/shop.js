const menu = document.querySelector('#menu');
const toggle = document.querySelector('#toggle');
const booking = document.querySelector('#booking');
const filters = document.querySelectorAll('[data-filter]');
const instagram = document.querySelector('#instagram');
document.documentElement.classList.add('ready');

function closeMenu() {
  menu.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
}
toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(menu.classList.toggle('open'))));
menu.addEventListener('click', closeMenu);
document.addEventListener('click', event => { if (!event.target.closest('.mast')) closeMenu(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.classList.contains('open')) { closeMenu(); toggle.focus(); }
});

for (const link of document.querySelectorAll('[data-book]')) {
  link.addEventListener('click', event => {
    if (!booking.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    closeMenu();
    booking.showModal();
  });
}
booking.querySelector('.close').addEventListener('click', () => booking.close());
booking.addEventListener('click', event => {
  if (event.target === booking && !booking.matches(':hover')) booking.close();
});

function showGallery(filter) {
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  for (const cut of document.querySelectorAll('[data-artist]')) cut.hidden = filter !== 'All' && cut.dataset.artist !== filter;
  instagram.hidden = filter !== 'Instagram';
  if (!instagram.hidden) {
    for (const frame of instagram.querySelectorAll('iframe:not([src])')) frame.src = frame.dataset.src;
  }
}
for (const button of filters) button.addEventListener('click', () => showGallery(button.dataset.filter));
for (const link of document.querySelectorAll('[data-portfolio]')) link.addEventListener('click', () => showGallery(link.dataset.portfolio));
