const menuToggle = document.querySelector('.nav-toggle');
const bar = menuToggle.closest('.bar');
bar.classList.add('nav-ready');

function closeMenu() {
  menuToggle.setAttribute('aria-expanded', 'false');
}

menuToggle.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!open));
});

document.addEventListener('click', event => {
  if (!bar.contains(event.target) || event.target.closest('a')) closeMenu();
});
bar.addEventListener('focusout', event => {
  if (!bar.contains(event.relatedTarget)) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuToggle.focus();
  }
});
window.matchMedia('(max-width: 680px)').addEventListener('change', closeMenu);
window.addEventListener('pageshow', closeMenu);
