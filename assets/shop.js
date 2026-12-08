const products = [
  { id: 'gengar', name: 'Gengar GAN V100', price: 85, stock: 4 },
  { id: 'sprigatito', name: 'Sprigatito GAN 356 ME', price: 45, stock: 2 },
  { id: 'pikachu', name: 'Pikachu GAN 356 ME', price: 45, stock: 2 },
  { id: 'umbreon', name: 'Umbreon GAN Swift Block', price: 35, stock: 3 }
];
const money = value => '$' + value;
const storageKey = 'chunkford.cube-cart.v1';
const catalog = document.querySelector('#products');
const dialog = document.querySelector('#cart');
const lines = document.querySelector('#cart-lines');
const openCart = document.querySelector('#open-cart');
const announcement = document.querySelector('#announcement');
let quantities = {};

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    quantities = {};
    for (const { id, stock } of products) {
      if (Number.isInteger(saved?.[id])) quantities[id] = Math.max(0, Math.min(saved[id], stock));
    }
  } catch {
    quantities = {};
  }
}

for (const product of products) {
  const card = document.createElement('article');
  card.className = 'product';
  card.innerHTML = `<img class="product-photo" src="/assets/products/${product.id}.jpg" alt="${product.name} Pokémon edition" decoding="async">
    <h3>${product.name}</h3><p class="price">${money(product.price)}</p>
    <div class="product-bottom"><p class="availability"></p>
    <button class="button primary add" data-id="${product.id}" data-action="add">Add to cart</button></div>`;
  catalog.append(card);
}

function renderCart() {
  const active = document.activeElement;
  const lostFocus = lines.contains(active);
  let itemCount = 0, subtotal = 0;
  const rows = [];
  for (const product of products) {
    const quantity = quantities[product.id] || 0;
    const remaining = product.stock - quantity;
    const add = catalog.querySelector(`[data-id="${product.id}"]`);
    add.parentElement.querySelector('.availability').textContent = remaining + ' available';
    add.disabled = remaining === 0;
    add.textContent = remaining ? 'Add to cart' : 'All in cart';
    add.setAttribute('aria-label', `${add.textContent} · ${product.name}`);
    if (!quantity) continue;
    itemCount += quantity;
    const lineTotal = product.price * quantity;
    subtotal += lineTotal;
    rows.push(`<article class="cart-line" data-id="${product.id}">
      <div class="line-top"><h3>${product.name}</h3><strong>${money(lineTotal)}</strong></div>
      <div class="line-controls"><div class="stepper">
      <button data-action="decrease" aria-label="Decrease ${product.name} quantity">−</button>
      <span aria-label="Quantity">${quantity}</span>
      <button data-action="add" aria-label="Increase ${product.name} quantity" ${remaining ? '' : 'disabled'}>+</button></div>
      <button class="remove" data-action="remove" aria-label="Remove ${product.name}">Remove</button></div></article>`);
  }
  const focusedId = lostFocus && active.closest('[data-id]')?.dataset.id;
  lines.innerHTML = rows.join('') || '<p class="empty">Your cart is empty.</p>';
  openCart.textContent = `View cart (${itemCount})`;
  document.querySelector('#subtotal').textContent = money(subtotal);
  if (lostFocus) {
    const line = lines.querySelector(`[data-id="${focusedId}"]`);
    const match = line?.querySelector(`[data-action="${active.dataset.action}"]:enabled`);
    (match || line?.querySelector('button') || lines.querySelector('button') || document.querySelector('#continue')).focus();
  }
}

function changeCart(event) {
  const control = event.target.closest('button[data-action]');
  if (!control) return;
  const id = control.closest('[data-id]').dataset.id;
  const product = products.find(item => item.id === id);
  const before = quantities[id] || 0;
  const action = control.dataset.action;
  let quantity = action === 'add' ? before + 1 : before - 1;
  if (action === 'remove') quantity = 0;
  quantities[id] = Math.max(0, Math.min(product.stock, quantity));
  try {
    localStorage.setItem(storageKey, JSON.stringify(quantities));
  } catch {
    // The cart still works for this visit when the browser blocks storage.
  }
  renderCart();
  if (catalog.contains(control) && control.disabled) openCart.focus();
  announcement.textContent = `${product.name}: ${quantities[id]} in cart.`;
}

catalog.addEventListener('click', changeCart);
lines.addEventListener('click', changeCart);
openCart.addEventListener('click', () => dialog.showModal());
document.querySelector('#close-cart').addEventListener('click', () => dialog.close());
document.querySelector('#continue').addEventListener('click', () => dialog.close());
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) {
    readCart();
    renderCart();
  }
});
readCart();
renderCart();
