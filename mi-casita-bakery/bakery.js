const form = document.querySelector('#inquiry');
const nav = document.querySelector('#nav');
const hamburger = document.querySelector('.hamburger');
const send = document.querySelector('#send');
const status = document.querySelector('#status');
const gallery = [...document.querySelectorAll('.design')];
const photos = form.elements.photos;
const previews = document.querySelector('#previews');
const endpoint = '/api/mi-casita-inquiry';
const previewUrls = [];
let design = null;
let language = 'es';
let available = false;
let busy = false;
let message = '';
const messages = {
  files: ['Choose up to three JPG, PNG, or WebP photos, up to 3 MB combined.', 'Elige hasta tres fotos JPG, PNG o WebP, con un máximo total de 3 MB.'],
  sending: ['Sending your inquiry…', 'Enviando tu consulta…'],
  success: ['Your inquiry was sent. The bakery will follow up about pricing and availability.', 'Tu consulta se envió. La panadería te contactará para confirmar precio y disponibilidad.'],
  failed: ['Delivery could not be confirmed. Please retry or call the bakery.', 'No se pudo confirmar el envío. Intenta de nuevo o llama a la panadería.'],
  details: ['Please check your contact details, event date, servings, and cake idea.', 'Revisa tus datos de contacto, la fecha, las porciones y tu idea.'],
  prepared: ['Your inquiry is ready to print or save as a PDF. Call the bakery to arrange your order.', 'Tu consulta está lista para imprimir o guardar en PDF. Llama a la panadería para coordinar tu pedido.']
};
const offline = document.createElement('p');
const print = document.createElement('button');
print.type = 'button';
print.className = 'button outline';
print.hidden = true;
status.after(print);
form.insertBefore(offline, send);
const langText = (en, es) => language === 'es' ? es : en;

function updateStatus() {
  status.textContent = message ? messages[message][language === 'es' ? 1 : 0] : '';
  print.hidden = message !== 'prepared';
  print.textContent = langText('Print or save inquiry', 'Imprimir o guardar consulta');
  offline.hidden = available;
  offline.replaceChildren(document.createTextNode(langText('For pickup inquiries, call ', 'Para consultas de recogida, llama al ')));
  const phone = document.createElement('a');
  phone.href = 'tel:+12053314282';
  phone.textContent = '(205) 331-4282';
  offline.append(phone, langText(' or prepare a copy to bring in.', ' o prepara una copia para llevar.'));
  send.textContent = available ? langText('Send cake inquiry','Enviar consulta') : langText('Prepare cake inquiry','Preparar consulta');
  const chosen = document.querySelector('#chosen');
  chosen.hidden = !design;
  chosen.textContent = design ? langText('Selected design: ', 'Diseño seleccionado: ') + design.querySelector('span').textContent : '';
}

function applyLanguage(lang) {
  language = lang === 'en' ? 'en' : 'es';
  document.documentElement.lang = language;
  for (const el of document.querySelectorAll('[data-en]')) {
    el.dataset.es ??= el.textContent;
    el.textContent = el.dataset[language];
  }
  for (const attr of ['alt', 'placeholder', 'aria-label']) {
    for (const el of document.querySelectorAll('[data-en-' + attr + ']')) {
      if (!el.hasAttribute('data-es-' + attr)) el.setAttribute('data-es-' + attr, el.getAttribute(attr));
      el.setAttribute(attr, el.getAttribute('data-' + language + '-' + attr));
    }
  }
  for (const button of document.querySelectorAll('.languages button')) button.setAttribute('aria-pressed', String(button.lang === language));
  validatePhotos();
  updateStatus();
}
for (const button of document.querySelectorAll('.languages button')) {
  button.addEventListener('click', () => applyLanguage(button.lang));
}

function closeMenu() {
  nav.classList.remove('open');
  hamburger.setAttribute('aria-expanded', 'false');
}
hamburger.addEventListener('click', () => hamburger.setAttribute('aria-expanded', String(nav.classList.toggle('open'))));
nav.addEventListener('click', closeMenu);
document.addEventListener('click', event => {if (!event.target.closest('.bar')) closeMenu();});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {closeMenu(); hamburger.focus();}
});
document.querySelector('.mast').classList.add('ready');
for (const button of gallery) {
  button.addEventListener('click', () => {
    design = design === button ? null : button;
    for (const item of gallery) item.setAttribute('aria-pressed', String(item === design));
    message = '';
    updateStatus();
  });
}

function validatePhotos() {
  const files = [...photos.files];
  const valid = files.length <= 3 && files.every(f => ['image/jpeg','image/png','image/webp'].includes(f.type) && f.size > 0)
    && files.reduce((n, f) => n + f.size, 0) <= 3000000;
  photos.setCustomValidity(valid ? '' : messages.files[language === 'es' ? 1 : 0]);
  return valid;
}

function refreshPreviews() {
  previews.replaceChildren();
  previewUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  if (!validatePhotos()) {photos.reportValidity(); return;}
  for (const file of photos.files) {
    const img = document.createElement('img');
    img.src = URL.createObjectURL(file);
    img.alt = file.name;
    previewUrls.push(img.src);
    previews.append(img);
  }
}
photos.addEventListener('change', refreshPreviews);
form.addEventListener('input', () => {message = ''; updateStatus();});
print.addEventListener('click', () => window.print());
form.elements.date.min = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Chicago'}).format(new Date());

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !validatePhotos() || !form.reportValidity()) return;
  if (!available) {message = 'prepared'; updateStatus(); return;}
  busy = true;
  send.disabled = true;
  message = 'sending';
  updateStatus();
  const data = new FormData(form);
  try {
    const payload = {
      name: data.get('name').trim(), email: data.get('email').trim(), date: data.get('date'),
      servings: Number(data.get('servings')), details: data.get('details').trim(), language,
      design: design?.dataset.design || '', photos: await Promise.all([...photos.files].map(readPhoto))
    };
    const response = await fetch(endpoint, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
    const result = await response.json();
    if (response.ok && result.accepted) {
      message = 'success';
      form.reset();
      design = null;
      gallery.forEach(button => button.setAttribute('aria-pressed','false'));
      refreshPreviews();
    } else {
      message = result.error === 'photos' ? 'files' : result.error === 'details' ? 'details' : 'failed';
      if (response.status === 503) available = false;
    }
  } catch {message = 'failed';}
  finally {busy = false; send.disabled = false; updateStatus();}
});
applyLanguage('es');
send.disabled = false;
fetch(endpoint).then(async response => {
  if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
    available = (await response.json()).available === true;
    updateStatus();
  }
}).catch(() => {});
