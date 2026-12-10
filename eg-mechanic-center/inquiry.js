const form = document.querySelector('#inquiry');
const button = document.querySelector('#submit');
const statusText = document.querySelector('#status');
const notes = document.querySelector('#notes');
const service = form.elements.service;
const endpoint = '/api/eg-service-request';
let online = false;
let sending = false;

const category = new URLSearchParams(location.search).get('service');
if ([...service.options].some(option => option.value === category)) service.value = category;
form.elements.year.max = new Date().getFullYear() + 1;
button.disabled = false;

async function checkAvailability() {
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
    if (response.ok && (await response.json()).available === true && notes.hidden) {
      online = true;
      document.querySelector('#mode').textContent = 'Send your details to request a call from the shop.';
      button.firstChild.textContent = 'Send service request ';
    }
  } catch {
    // Call notes work even when the delivery service is offline.
  }
}
checkAvailability();

function showNotes(data) {
  document.querySelector('#summary').textContent = [
    [data.year, data.make, data.model].join(' '), service.selectedOptions[0].text,
    data.details, 'Contact: ' + data.name + ' · ' + data.phone
  ].join('\n');
  notes.hidden = false;
}

form.addEventListener('input', event => {
  event.target.setCustomValidity('');
  notes.hidden = true;
  statusText.textContent = '';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending) return;
  const data = Object.fromEntries(new FormData(form));
  for (const key of ['make', 'model', 'details', 'name']) {
    data[key] = data[key].trim();
    if (!data[key]) form.elements[key].setCustomValidity('Please enter a value.');
  }
  if (!/^[\d() .+-]+$/.test(data.phone) || data.phone.replace(/\D/g, '').length < 7) {
    form.elements.phone.setCustomValidity('Enter a callback number with its area code.');
  }
  if (!form.reportValidity()) return;
  data.year = Number(data.year);
  if (!online) {
    showNotes(data);
    statusText.textContent = 'Your notes are ready. Call to arrange a drop-off time.';
    return;
  }
  sending = true;
  button.disabled = true;
  statusText.textContent = 'Sending your request…';
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data), signal: AbortSignal.timeout(18000)
    });
    if (!response.ok || !(await response.json()).accepted) throw new Error('Delivery unavailable');
    form.reset();
    notes.hidden = true;
    statusText.textContent = 'Request sent. Wait for the shop to confirm a time before bringing the car in.';
  } catch {
    showNotes(data);
    statusText.textContent = 'We couldn’t confirm your request went through. Try again or call with the notes below.';
  } finally {
    sending = false;
    button.disabled = false;
  }
});
