(() => {
  const catalog = window.products;
  const teams = window.teamShops;
  const byId = id => document.getElementById(id);
  const money = value => value.toLocaleString('en-US', {style: 'currency', currency: 'USD'});
  const panel = byId('panel');
  const content = byId('panel-content');
  const categories = ['Featured', 'Swimwear', 'Goggles', 'Training', 'Accessories'];
  const bagKey = 'texas-swim-shop-demo-bag-v1';
  let bag = readBag();
  let activeFilter = 'Featured';

  function readBag() {
    try {
      const entries = JSON.parse(localStorage.getItem(bagKey) || '[]');
      return entries.filter(entry => catalog.some(product => product.id === entry.id && product.options.includes(entry.option)) && Number.isInteger(entry.qty) && entry.qty > 0 && entry.qty <= 99);
    } catch { return []; }
  }
  function saveBag() {
    try { localStorage.setItem(bagKey, JSON.stringify(bag)); } catch { /* The bag also works within this visit. */ }
    updateCount();
  }
  function updateCount() {
    const total = bag.reduce((sum, item) => sum + item.qty, 0);
    byId('count').textContent = total;
    document.querySelector('[data-bag]').setAttribute('aria-label', 'Open demo bag, ' + total + ' items');
  }
  function openPanel(title, html) {
    byId('panel-title').textContent = title;
    content.innerHTML = html;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    (content.querySelector('input') || panel.querySelector('[data-close]')).focus();
  }
  function showGrid(filter) {
    activeFilter = filter;
    const list = filter === 'All gear' ? catalog : filter === 'Featured' ? catalog.slice(0, 4) : catalog.filter(p => p.category === filter);
    byId('filters').innerHTML = categories.map(name => '<button class="chip" aria-pressed="' + (filter === name) + '" data-filter="' + name + '">' + name + '</button>').join('');
    byId('products').innerHTML = list.map(p => '<button class="product" data-product="' + p.id + '" aria-label="View ' + p.name + '"><span class="photo"><img src="' + p.image + '" alt="" loading="lazy"><span class="plus" aria-hidden="true">+</span></span><span class="meta">' + p.category + '</span><span class="name">' + p.name + '</span><span class="price">' + money(p.price) + '</span></button>').join('');
    byId('result-status').textContent = filter + ', ' + list.length + ' products';
    byId('browse').textContent = filter === 'All gear' ? 'Show featured' : 'Browse all gear';
  }
  function showSearch(isTeam) {
    openPanel(isTeam ? 'Find your team shop' : 'Search swim gear', '<label for="query">' + (isTeam ? 'Team or school name' : 'Product, brand or category') + '</label><input type="text" inputmode="search" id="query" autocomplete="off"><p id="matches" role="status"></p><ul class="result-list" id="results"></ul>');
    const input = byId('query');
    function refresh() {
      const query = input.value.trim().toLowerCase();
      const rows = isTeam
        ? teams.filter(([name]) => name.toLowerCase().includes(query)).map(([name, url]) => '<li><a href="' + url + '">' + name + '<small>Team store</small></a></li>')
        : catalog.filter(p => [p.name, p.brand, p.category].join(' ').toLowerCase().includes(query)).map(p => '<li><button data-product="' + p.id + '">' + p.name + '<small>' + money(p.price) + '</small></button></li>');
      byId('results').innerHTML = rows.join('');
      byId('matches').textContent = rows.length ? rows.length + (isTeam ? ' team stores' : ' products') : 'No matches. Try another name.';
    }
    input.addEventListener('input', refresh);
    refresh();
  }
  function enablePhotoZoom(button) {
    const pointers = new Map();
    let scale = 1;
    let pinchStart = 0;
    let pinchScale = 1;
    let suppressClick = false;
    let startPoint;

    function magnify(value) {
      scale = Math.min(4, Math.max(1, value));
      button.style.setProperty('--magnification', scale);
      button.setAttribute('aria-pressed', String(scale > 1));
      button.setAttribute('aria-label', scale > 1 ? 'Reduce product image' : 'Enlarge product image');
    }
    function focusAt(x, y) {
      const frame = button.getBoundingClientRect();
      const percent = fraction => Math.min(100, Math.max(0, fraction * 100)) + '%';
      button.style.setProperty('--focus-x', percent((x - frame.left) / frame.width));
      button.style.setProperty('--focus-y', percent((y - frame.top) / frame.height));
    }
    function pinchDistance() {
      const [a, b] = pointers.values();
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    }
    button.onpointerdown = event => {
      pointers.set(event.pointerId, event);
      button.setPointerCapture(event.pointerId);
      if (pointers.size === 1) {
        startPoint = event;
        suppressClick = false;
      } else if (pointers.size === 2) {
        pinchStart = Math.max(1, pinchDistance());
        pinchScale = scale;
        const [a, b] = pointers.values();
        focusAt((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
        suppressClick = true;
      }
    };
    button.onpointermove = event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, event);
      if (pointers.size === 2) {
        magnify(pinchScale * pinchDistance() / pinchStart);
      } else if (scale > 1 && Math.hypot(event.clientX - startPoint.clientX, event.clientY - startPoint.clientY) > 5) {
        focusAt(event.clientX, event.clientY);
        suppressClick = true;
      }
    };
    button.onlostpointercapture = event => pointers.delete(event.pointerId);
    button.onclick = event => {
      if (event.detail && suppressClick) return;
      if (event.detail) focusAt(event.clientX, event.clientY);
      else {
        button.style.removeProperty('--focus-x');
        button.style.removeProperty('--focus-y');
      }
      magnify(scale > 1 ? 1 : 2);
    };
  }
  function showProduct(id) {
    const p = catalog.find(product => product.id === id);
    const choices = p.options.map(option => '<option>' + option + '</option>').join('');
    const placeholder = p.options.length > 1 ? '<option value="">Choose ' + p.optionLabel.toLowerCase() + '</option>' : '';
    openPanel(p.name, '<div class="detail"><figure><button type="button" id="zoom" aria-pressed="false" aria-label="Enlarge product image"><img src="' + p.image + '" alt="' + p.name + '"></button><figcaption>Tap or pinch the photo to zoom</figcaption></figure><div class="meta">' + p.brand + ' · ' + p.category + '</div><span class="price">' + money(p.price) + '</span><p>' + p.description + '</p><form id="variant"><label for="option">' + p.optionLabel + '</label><select id="option" required>' + placeholder + choices + '</select><button class="btn lime full">Add to demo bag</button></form><div class="links"><a href="' + p.source + '">Live product listing</a><a href="https://www.texasswimshop.com/returns-and-exchanges/">Return policy</a></div></div>');
    enablePhotoZoom(byId('zoom'));
    byId('variant').onsubmit = event => {
      event.preventDefault();
      const option = byId('option').value;
      const item = bag.find(entry => entry.id === id && entry.option === option);
      if (item) item.qty = Math.min(99, item.qty + 1);
      else bag.push({id, option, qty: 1});
      saveBag();
      showBag();
    };
  }
  function showBag() {
    const rows = bag.map((item, index) => {
      const p = catalog.find(product => product.id === item.id);
      return '<div class="bag-item"><img src="' + p.image + '" alt=""><div><strong>' + p.name + '</strong><small>' + item.option + ' · ' + money(p.price) + ' each</small></div><div class="qty"><button data-item="' + index + '" data-change="-1" aria-label="Decrease quantity of ' + p.name + '">−</button><span>' + item.qty + '</span><button data-item="' + index + '" data-change="1" aria-label="Increase quantity of ' + p.name + '"' + (item.qty >= 99 ? ' disabled' : '') + '>+</button></div></div>';
    }).join('');
    const total = bag.reduce((sum, item) => sum + item.qty * catalog.find(p => p.id === item.id).price, 0);
    openPanel('Your demo bag', rows ? rows + '<div class="total"><span>Subtotal</span><span>' + money(total) + '</span></div><p>This preview saves your selections on this device. For current availability and checkout, visit the original store.</p><a class="btn lime full" href="https://www.texasswimshop.com/shop/">Visit the original store</a>' : '<p>Your bag is empty. Explore the collection and choose a product to get started.</p><button class="btn lime full" data-shop>Explore gear</button>');
  }
  document.addEventListener('click', event => {
    const el = event.target.closest('button,a');
    if (!el) return;
    if (el.hasAttribute('data-close')) panel.close();
    else if (el.hasAttribute('data-search')) showSearch(false);
    else if (el.hasAttribute('data-teams')) showSearch(true);
    else if (el.hasAttribute('data-bag')) showBag();
    else if (el.hasAttribute('data-product')) showProduct(el.dataset.product);
    else if (el.hasAttribute('data-filter')) {
      showGrid(el.dataset.filter);
      byId('filters').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    } else if (el.id === 'browse') showGrid(activeFilter === 'All gear' ? 'Featured' : 'All gear');
    else if (el.hasAttribute('data-shop')) {
      panel.close();
      const gear = byId('gear');
      if (location.hash !== '#gear') history.pushState(null, '', '#gear');
      gear.scrollIntoView({behavior: 'instant', block: 'start'});
      gear.focus({preventScroll: true});
    }
    else if (el.hasAttribute('data-menu')) openPanel('Navigation', '<div class="menu-list"><button data-shop>Shop gear</button><button data-teams>Team shops</button><a href="#visit" data-close>Visit the showroom</a></div>');
    else if (el.hasAttribute('data-change')) {
      const index = Number(el.dataset.item);
      bag[index].qty += Number(el.dataset.change);
      if (bag[index].qty === 0) bag.splice(index, 1);
      saveBag(); showBag();
      content.querySelector('[data-item="' + index + '"][data-change="' + el.dataset.change + '"]:not(:disabled)')?.focus();
    }
  });
  panel.addEventListener('click', event => {
    const bounds = panel.getBoundingClientRect();
    if (event.target === panel && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) panel.close();
  });
  updateCount(); showGrid('Featured');
})();
