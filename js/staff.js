/* Shahs' Collection - staff panel */
(() => {
  'use strict';
  const CFG = window.SHAHS_STAFF_CONFIG, DB = window.DB;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ic = (n, c = '') => `<svg class="ico ${c}" aria-hidden="true"><use href="#i-${n}"></use></svg>`;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => `${CFG.currency} ${Number(n) === 0 ? '0000' : Number(n).toLocaleString('en-PK')}`;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  const fdate = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const STATUS = [['new', 'New'], ['confirmed', 'Confirmed'], ['dispatched', 'Dispatched'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
  const SLABEL = Object.fromEntries(STATUS);
  const NEXT = { new: ['confirmed', 'Confirm order'], confirmed: ['dispatched', 'Mark as dispatched'], dispatched: ['delivered', 'Mark as delivered'] };
  const CATS = [['attars', 'Attars'], ['perfumes', 'Perfumes'], ['watches', 'Watches']];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const waPhone = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '92' + d.slice(1); return d; };

  /* Every attar is sold in these sizes, each with its own price */
  const SIZES = ['3', '6', '12'];
  const isSized = p => !!(p && p.prices);
  const normalize = p => { if (p.category === 'attars' && !p.prices) { const b = Number(p.price || 0); p.prices = { 3: b, 6: b, 12: b }; } return p; };
  const S = { orders: [], products: [], view: 'dashboard', ofilter: 'all', oq: '', pcat: 'attars', knownNew: null };

  /* ---------------- theme ---------------- */
  const root = document.documentElement;
  function setTheme(t) { root.dataset.theme = t; try { localStorage.setItem('shahs_staff_theme', t); } catch (e) {} }
  $$('.theme-toggle').forEach(b => b.addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark')));

  /* ---------------- toast ---------------- */
  let toastEl, toastT;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.append(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
  }

  /* ---------------- overlays ---------------- */
  let lastFocus = null;
  function openOverlay(el) { lastFocus = document.activeElement; el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; setTimeout(() => { const f = $('[data-autofocus]', el) || $('input, button', el); f && f.focus({ preventScroll: true }); }, 80); }
  function closeOverlay(el) { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); if (!$$('.overlay.open').length) document.body.style.overflow = ''; lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true }); }
  function makeOverlay(cls, label) {
    const el = document.createElement('div'); el.className = `overlay ${cls}`; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="scrim" data-close></div><div class="panel" role="dialog" aria-modal="true" aria-label="${esc(label)}"></div>`;
    el.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeOverlay(el); });
    el.addEventListener('keydown', e => { if (e.key === 'Escape') closeOverlay(el); });
    document.body.append(el); return el;
  }

  /* ---------------- login / session ---------------- */
  const loginEl = $('#login'), appEl = $('#app');
  function showApp() { loginEl.hidden = true; appEl.hidden = false; start(); }
  function showLogin() { appEl.hidden = true; loginEl.hidden = false; }
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, err = $('#loginErr'), btn = $('button[type=submit]', f); err.textContent = ''; btn.disabled = true;
    try { await DB.signIn(f.elements.email.value, f.elements.password.value); showApp(); }
    catch (ex) { err.textContent = ex.message || 'Could not sign in.'; f.elements.password.select(); }
    btn.disabled = false;
  });
  $$('[data-logout]').forEach(b => b.addEventListener('click', () => { DB.signOut(); stop(); showLogin(); }));

  /* ---------------- routing ---------------- */
  const VIEWS = ['dashboard', 'orders', 'products'];
  function route() {
    const h = (location.hash || '#dashboard').slice(1); S.view = VIEWS.includes(h) ? h : 'dashboard';
    $$('[data-tab]').forEach(a => { const on = a.dataset.tab === S.view; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    render(); window.scrollTo(0, 0);
  }
  addEventListener('hashchange', () => { if (!appEl.hidden) route(); });

  /* ---------------- data lifecycle ---------------- */
  let unwatch = null, started = false;
  async function start() {
    S.products = (await DB.getProducts()).map(normalize);
    if (!started) { started = true; }
    if (unwatch) unwatch();
    unwatch = DB.watchOrders(list => {
      const newCount = list.filter(o => o.status === 'new').length;
      if (S.knownNew !== null && newCount > S.knownNew) { toast('A new order has arrived'); beep(); }
      S.knownNew = newCount; S.orders = list; updateBadges();
      if (!appEl.hidden && !$('.overlay.open')) render(true);
    });
    route();
  }
  function stop() { if (unwatch) unwatch(); unwatch = null; S.knownNew = null; }
  function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.08, a.currentTime); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + .4); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + .4); } catch (e) {} }
  function updateBadges() {
    const n = S.orders.filter(o => o.status === 'new').length;
    $$('.new-badge').forEach(b => { b.textContent = n; b.classList.toggle('on', n > 0); });
  }
  async function reloadOrders() { S.orders = await DB.getOrders(); updateBadges(); }

  /* ---------------- rendering ---------------- */
  const main = $('#view');
  function render() {
    if (S.view === 'dashboard') renderDashboard();
    else if (S.view === 'orders') renderOrders();
    else renderProducts();
  }

  const stChip = s => `<span class="st" data-st="${s}">${SLABEL[s] || s}</span>`;
  const itemsText = o => o.items.map(i => `${i.name}${i.size ? ' (' + i.size + ')' : ''} x${i.qty}`).join(', ');

  /* ---- dashboard ---- */
  function renderDashboard() {
    const O = S.orders, c = s => O.filter(o => s.includes(o.status)).length;
    const revenue = O.filter(o => o.status === 'delivered').reduce((t, o) => t + Number(o.total || 0), 0);
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); return d; });
    const counts = days.map(d => O.filter(o => { const x = new Date(o.createdAt); return x >= d && x < new Date(d.getTime() + 864e5); }).length);
    const max = Math.max(1, ...counts);
    main.innerHTML = `
      <div class="page-head"><div><h1>Dashboard</h1><p>Orders at a glance.</p></div>
        <div class="actions"><a class="btn btn-primary" href="#orders">View all orders</a></div></div>
      <div class="stats">
        <div class="stat"><span class="k">New orders</span><b>${c(['new'])}</b><small>Waiting for confirmation</small></div>
        <div class="stat"><span class="k">In progress</span><b>${c(['confirmed', 'dispatched'])}</b><small>Confirmed or dispatched</small></div>
        <div class="stat"><span class="k">Delivered</span><b>${c(['delivered'])}</b><small>Completed orders</small></div>
        <div class="stat"><span class="k">Cash collected</span><b class="sm">${money(revenue)}</b><small>From delivered orders</small></div>
      </div>
      <div class="two">
        <section class="card"><h2>Last 7 days</h2>
          <div class="bars" role="img" aria-label="Orders per day for the last 7 days">${counts.map((n, i) => `<div class="bar"><span class="v">${n}</span><i style="--h:${Math.round(n / max * 100)}%"></i><span class="d">${days[i].toLocaleDateString('en-GB', { weekday: 'short' })}</span></div>`).join('')}</div>
        </section>
        <section class="card"><div class="card-head"><h2>Latest orders</h2><a class="link" href="#orders">See all</a></div>
          ${O.length ? `<div class="mini-list">${O.slice(0, 5).map(o => `<button class="mini" data-open="${esc(o.id)}"><span><b>${esc(o.customer.name)}</b><small>${esc(o.id)} &middot; ${fdate(o.createdAt)}</small></span>${stChip(o.status)}</button>`).join('')}</div>` : emptyOrders()}
        </section>
      </div>`;
    bindOpen();
    bindDemo();
  }
  function emptyOrders() {
    return `<div class="empty"><p>No orders yet. New orders from the customer site will appear here.</p>${CFG.demoTools && !DB.live ? `<button class="btn btn-outline btn-sm" data-demo>Load sample orders</button>` : ''}</div>`;
  }
  function bindDemo() { $$('[data-demo]').forEach(b => b.addEventListener('click', async () => { await DB.addDemoOrders(S.products); await reloadOrders(); toast('Sample orders added'); render(); })); }
  function bindOpen() { $$('[data-open]').forEach(b => b.addEventListener('click', () => openOrder(b.dataset.open))); }

  /* ---- orders ---- */
  function renderOrders() {
    const counts = { all: S.orders.length }; STATUS.forEach(([k]) => counts[k] = S.orders.filter(o => o.status === k).length);
    const q = S.oq.toLowerCase();
    const list = S.orders.filter(o => (S.ofilter === 'all' || o.status === S.ofilter) && (!q || (o.id + ' ' + o.customer.name + ' ' + o.customer.phone + ' ' + o.customer.city).toLowerCase().includes(q)));
    main.innerHTML = `
      <div class="page-head"><div><h1>Orders</h1><p>${S.orders.length} in total</p></div>
        <div class="actions"><button class="btn btn-outline btn-sm" id="csv">${ic('file')} Export CSV</button></div></div>
      <div class="tools">
        <label class="search"><span class="sr">Search orders</span>${ic('search')}<input id="oq" type="search" placeholder="Search name, phone, city or order ID" value="${esc(S.oq)}" autocomplete="off"></label>
        <div class="chips" role="group" aria-label="Filter by status">
          <button class="chip" data-f="all" aria-pressed="${S.ofilter === 'all'}">All <em>${counts.all}</em></button>
          ${STATUS.map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${S.ofilter === k}">${l} <em>${counts[k]}</em></button>`).join('')}
        </div>
      </div>
      <div class="olist">${list.length ? list.map(o => `
        <button class="orow" data-open="${esc(o.id)}">
          <span class="c-id"><b>${esc(o.id)}</b><small>${fdate(o.createdAt)}</small></span>
          <span class="c-cust"><b>${esc(o.customer.name)}</b><small>${esc(o.customer.city)} &middot; ${esc(o.customer.phone)}</small></span>
          <span class="c-items">${esc(itemsText(o))}</span>
          <span class="c-total">${money(o.total)}</span>
          <span class="c-ch"><span class="chan">${o.channel === 'whatsapp' ? 'WhatsApp' : 'Website'}</span>${stChip(o.status)}</span>
        </button>`).join('') : (S.orders.length ? '<div class="empty"><p>No orders match this filter.</p></div>' : emptyOrders())}</div>`;
    $('#oq').addEventListener('input', e => { S.oq = e.target.value; const p = e.target.selectionStart; renderOrders(); const i = $('#oq'); i.focus(); i.setSelectionRange(p, p); });
    $$('.chip[data-f]').forEach(c => c.addEventListener('click', () => { S.ofilter = c.dataset.f; renderOrders(); }));
    $('#csv').addEventListener('click', exportCsv);
    bindOpen(); bindDemo();
  }
  function exportCsv() {
    const rows = [['Order ID', 'Date', 'Status', 'Channel', 'Name', 'Phone', 'City', 'Address', 'Items', 'Total', 'Payment', 'Notes', 'Map link']];
    S.orders.forEach(o => rows.push([o.id, o.createdAt, o.status, o.channel, o.customer.name, o.customer.phone, o.customer.city, o.customer.address, itemsText(o), o.total, o.payment, o.customer.notes || '', (o.location && o.location.mapsUrl) || '']));
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = `shahs-orders-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---- order drawer ---- */
  let odrawer;
  function openOrder(id) {
    const o = S.orders.find(x => x.id === id); if (!o) return;
    if (!odrawer) { odrawer = makeOverlay('drawer', 'Order details'); }
    const nx = NEXT[o.status], wa = waPhone(o.customer.phone);
    const p = $('.panel', odrawer);
    p.innerHTML = `
      <div class="panel-head"><div><h2>${esc(o.id)}</h2><small>${fdate(o.createdAt)} &middot; ${o.channel === 'whatsapp' ? 'Sent on WhatsApp' : 'Placed on website'}</small></div><button class="icon-btn" data-close aria-label="Close">${ic('close')}</button></div>
      <div class="panel-body">
        <div class="row-between">${stChip(o.status)}<span class="paytag">${esc(o.payment || 'Cash on delivery')}</span></div>
        <h3 class="sub">Customer</h3>
        <div class="kv"><b>${esc(o.customer.name)}</b><span>${esc(o.customer.phone)}</span><span>${esc(o.customer.city)}</span><span>${esc(o.customer.address)}</span>${o.customer.notes ? `<span class="note-box">Note: ${esc(o.customer.notes)}</span>` : ''}</div>
        ${o.location && o.location.mapsUrl ? `<div class="btnrow"><a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${esc(o.location.mapsUrl)}">${ic('pin')} Open customer location in Maps</a></div>` : ''}
        <div class="btnrow"><a class="btn btn-outline btn-sm" href="tel:${esc(o.customer.phone)}">${ic('phone')} Call</a><a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(`Hello ${o.customer.name}, this is Shahs' Collection about your order ${o.id}.`)}">${ic('whatsapp', 'ico-fill')} WhatsApp</a></div>
        <h3 class="sub">Items</h3>
        <div class="items">${o.items.map(i => `<div><span>${esc(i.name)}${i.size ? ` <em class="isz">${esc(i.size)}</em>` : ''} &times; ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join('')}<div class="tot"><span>Total (cash on delivery)</span><span>${money(o.total)}</span></div></div>
      </div>
      <div class="panel-foot">
        <div class="stack">
          ${nx ? `<button class="btn btn-primary btn-block" id="oNext">${nx[1]}</button>` : ''}
          <div class="btnrow">
            ${o.status !== 'cancelled' && o.status !== 'delivered' ? `<button class="btn btn-outline btn-sm" id="oCancel">Cancel order</button>` : ''}
            ${o.status === 'cancelled' ? `<button class="btn btn-outline btn-sm" id="oReopen">Reopen as new</button>` : ''}
            <button class="btn btn-outline btn-sm" id="oPrint">${ic('print')} Print slip</button>
            <button class="btn btn-outline btn-sm danger" id="oDel">${ic('trash')} Delete</button>
          </div>
        </div>
      </div>`;
    const setSt = async st => { await DB.updateOrder(o.id, { status: st }); await reloadOrders(); toast(`${o.id} is now ${SLABEL[st].toLowerCase()}`); render(); openOrder(o.id); };
    $('#oNext', p) && $('#oNext', p).addEventListener('click', () => setSt(nx[0]));
    $('#oCancel', p) && $('#oCancel', p).addEventListener('click', () => setSt('cancelled'));
    $('#oReopen', p) && $('#oReopen', p).addEventListener('click', () => setSt('new'));
    $('#oPrint', p).addEventListener('click', () => printSlip(o));
    const del = $('#oDel', p); let armed = false;
    del.addEventListener('click', async () => {
      if (!armed) { armed = true; del.textContent = 'Press again to delete'; setTimeout(() => { armed = false; del.innerHTML = ic('trash') + ' Delete'; }, 3000); return; }
      await DB.deleteOrder(o.id); await reloadOrders(); closeOverlay(odrawer); toast('Order deleted'); render();
    });
    openOverlay(odrawer);
  }
  function printSlip(o) {
    const w = window.open('', '_blank', 'width=420,height=640'); if (!w) { toast('Allow pop-ups to print'); return; }
    w.document.write(`<!doctype html><title>${esc(o.id)}</title><style>body{font:14px/1.5 system-ui,sans-serif;padding:18px;color:#111}h1{font-size:18px;margin:0}hr{border:0;border-top:1px dashed #888;margin:10px 0}.r{display:flex;justify-content:space-between;gap:12px}</style>
      <h1>Shahs' Collection</h1><div>Order ${esc(o.id)}<br>${fdate(o.createdAt)}</div><hr>
      <b>${esc(o.customer.name)}</b><br>${esc(o.customer.phone)}<br>${esc(o.customer.address)}, ${esc(o.customer.city)}${o.customer.notes ? `<br><i>Note: ${esc(o.customer.notes)}</i>` : ''}<hr>
      ${o.items.map(i => `<div class="r"><span>${esc(i.name)}${i.size ? ' (' + esc(i.size) + ')' : ''} x ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join('')}<hr>
      <div class="r"><b>Total to collect</b><b>${money(o.total)}</b></div><div>Payment: Cash on delivery</div>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 250);
  }

  /* ---- products ---- */
  function renderProducts() {
    const list = S.products.filter(p => p.category === S.pcat);
    main.innerHTML = `
      <div class="page-head"><div><h1>Products</h1><p>Edit prices, stock and descriptions.</p></div>
        <div class="actions"><button class="btn btn-primary" id="addP">${ic('plus')} Add product</button></div></div>
      <div class="tools"><div class="chips" role="group" aria-label="Category">${CATS.map(([k, l]) => `<button class="chip" data-c="${k}" aria-pressed="${S.pcat === k}">${l} <em>${S.products.filter(p => p.category === k).length}</em></button>`).join('')}</div></div>
      <div class="plist">${list.length ? list.map(p => `
        <article class="prow" data-id="${esc(p.id)}">
          <div class="pth" style="--tint:${esc(p.tint || '#dea10d')}"><img src="${esc(p.image)}" alt="" loading="lazy"></div>
          <div class="pinfo"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div>
          ${isSized(p)
            ? `<div class="psizes" role="group" aria-label="Prices by size">${SIZES.map(z => `<label class="pprice sm"><span class="mlt">${z} ml</span><em>${esc(CFG.currency)}</em><input type="number" min="0" step="1" inputmode="numeric" value="${Number(p.prices[z] || 0)}" data-psize="${z}" aria-label="${esc(p.name)} ${z} ml price"></label>`).join('')}</div>`
            : `<label class="pprice"><span class="sr">Price</span><em>${esc(CFG.currency)}</em><input type="number" min="0" step="1" inputmode="numeric" value="${Number(p.price || 0)}" data-price aria-label="Price of ${esc(p.name)}"></label>`}
          <label class="sw"><input type="checkbox" data-stock ${p.inStock === false ? '' : 'checked'}><span class="track"></span><span class="lbl">${p.inStock === false ? 'Out of stock' : 'In stock'}</span></label>
          <button class="icon-btn sm" data-edit aria-label="Edit ${esc(p.name)}">${ic('edit')}</button>
        </article>`).join('') : `<div class="empty"><p>No ${S.pcat} yet. Add the first one.</p></div>`}</div>`;
    $$('.chip[data-c]').forEach(c => c.addEventListener('click', () => { S.pcat = c.dataset.c; renderProducts(); }));
    $('#addP').addEventListener('click', () => openProduct());
    $$('.prow').forEach(r => {
      const p = S.products.find(x => x.id === r.dataset.id);
      const one = $('[data-price]', r);
      if (one) one.addEventListener('change', async e => { p.price = Math.max(0, Number(e.target.value) || 0); await save(p); toast(`${p.name} price saved`); });
      $$('[data-psize]', r).forEach(inp => inp.addEventListener('change', async e => {
        p.prices = { ...p.prices, [inp.dataset.psize]: Math.max(0, Number(e.target.value) || 0) }; p.price = Number(p.prices['6'] || 0);
        await save(p); toast(`${p.name} ${inp.dataset.psize} ml price saved`);
      }));
      $('[data-stock]', r).addEventListener('change', async e => { p.inStock = e.target.checked; $('.lbl', r).textContent = p.inStock ? 'In stock' : 'Out of stock'; await save(p); toast(`${p.name} marked ${p.inStock ? 'in stock' : 'out of stock'}`); });
      $('[data-edit]', r).addEventListener('click', () => openProduct(p.id));
    });
  }
  async function save(p) { try { await DB.saveProduct(p); } catch (e) { toast(e.message); } }

  let pmodal;
  function openProduct(id) {
    const p = id ? S.products.find(x => x.id === id) : null;
    if (!pmodal) pmodal = makeOverlay('modal narrow', 'Product');
    let img = p ? { image: p.image, imageLarge: p.imageLarge || p.image } : null;
    const pn = $('.panel', pmodal);
    pn.innerHTML = `
      <div class="panel-head"><h2>${p ? 'Edit product' : 'Add product'}</h2><button class="icon-btn" data-close aria-label="Close">${ic('close')}</button></div>
      <form class="panel-body" id="pForm" novalidate>
        <div class="field"><label for="pc">Category</label><select id="pc" name="category">${CATS.map(([k, l]) => `<option value="${k}" ${(p ? p.category : S.pcat) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label for="pn">Name</label><input id="pn" name="name" value="${esc(p?.name)}" data-autofocus><div class="err">Enter a name.</div></div>
        <div class="field"><label for="pd">One-line description</label><input id="pd" name="desc" value="${esc(p?.desc)}"><div class="err">Enter a short description.</div></div>
        <div class="field" id="priceOne" ${(p ? p.category : S.pcat) === 'attars' ? 'hidden' : ''}><label for="pp">Price (${esc(CFG.currency)})</label><input id="pp" name="price" type="number" min="0" step="1" inputmode="numeric" value="${Number(p?.price || 0)}"></div>
        <div class="field" id="priceSizes" ${(p ? p.category : S.pcat) === 'attars' ? '' : 'hidden'}><label>Price for each size (${esc(CFG.currency)})</label>
          <div class="three-f">${SIZES.map(z => `<label class="sizein"><span>${z} ml</span><input name="ps${z}" type="number" min="0" step="1" inputmode="numeric" value="${Number(p?.prices?.[z] ?? p?.price ?? 0)}" aria-label="Price for ${z} ml"></label>`).join('')}</div>
        </div>
        <div class="field"><label for="pt">Filter tag (optional)</label><input id="pt" name="tags" placeholder="oud, rose or musk" value="${esc((p?.tags || []).join(', '))}"></div>
        <div class="field"><label>Photo</label>
          <div class="upl"><div class="pth big" id="pPrev">${img ? `<img src="${esc(img.image)}" alt="">` : '<span>No photo</span>'}</div>
          <div><input type="file" id="pFile" accept="image/*" class="sr"><label for="pFile" class="btn btn-outline btn-sm">${ic('plus')} Choose photo</label><small>Portrait photos on a white background look best.</small></div></div>
        </div>
        <label class="sw inline"><input type="checkbox" name="inStock" ${p?.inStock === false ? '' : 'checked'}><span class="track"></span><span class="lbl">In stock</span></label>
        <div class="btnrow" style="margin-top:1.4rem"><button class="btn btn-primary" type="submit">Save product</button>${p ? `<button class="btn btn-outline danger" type="button" id="pDel">${ic('trash')} Delete</button>` : ''}</div>
      </form>`;
    $('#pc', pn).addEventListener('change', e => { const a = e.target.value === 'attars'; $('#priceSizes', pn).hidden = !a; $('#priceOne', pn).hidden = a; });
    $('#pFile', pn).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const d = await resizeImage(f); img = { image: d, imageLarge: d }; $('#pPrev', pn).innerHTML = `<img src="${d}" alt="">`; } catch (ex) { toast('That image could not be read.'); }
    });
    $('#pForm', pn).addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target; let ok = true;
      ['name', 'desc'].forEach(k => { const bad = f.elements[k].value.trim().length < 2; f.elements[k].closest('.field').classList.toggle('bad', bad); if (bad) ok = false; });
      if (!ok) return;
      const name = f.elements.name.value.trim();
      const np = {
        id: p ? p.id : uniqueId(name), category: f.elements.category.value, name, desc: f.elements.desc.value.trim(),
        tags: f.elements.tags.value.split(',').map(t => t.trim().toLowerCase()).filter(Boolean), price: Math.max(0, Number(f.elements.price.value) || 0),
        inStock: f.elements.inStock.checked, image: img ? img.image : '', imageLarge: img ? img.imageLarge : '', tint: p?.tint || '#c0a24a'
      };
      if (p && p.sort !== undefined) np.sort = p.sort;
      if (np.category === 'attars') { // attars are sold in 3, 6 and 12 ml, each with its own price
        np.prices = Object.fromEntries(SIZES.map(z => [z, Math.max(0, Number(f.elements['ps' + z].value) || 0)])); np.price = np.prices['6'];
      }
      try { await DB.saveProduct(np); } catch (ex) { toast(ex.message); return; }
      S.products = (await DB.getProducts()).map(normalize); S.pcat = np.category; closeOverlay(pmodal); toast(`${np.name} saved`); render();
    });
    const del = $('#pDel', pn);
    if (del) { let armed = false; del.addEventListener('click', async () => { if (!armed) { armed = true; del.textContent = 'Press again to delete'; setTimeout(() => { armed = false; del.innerHTML = ic('trash') + ' Delete'; }, 3000); return; } await DB.deleteProduct(p.id); S.products = (await DB.getProducts()).map(normalize); closeOverlay(pmodal); toast('Product deleted'); render(); }); }
    openOverlay(pmodal);
  }
  const uniqueId = name => { const b = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'; let id = b, n = 2; while (S.products.some(p => p.id === id)) id = `${b}-${n++}`; return id; };
  function resizeImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const W = 600, H = 800, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); const s = Math.min(W / im.width, H / im.height); const w = im.width * s, h = im.height * s; x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
        URL.revokeObjectURL(url); let d = cv.toDataURL('image/webp', .8); if (!d.startsWith('data:image/webp')) d = cv.toDataURL('image/jpeg', .82); res(d);
      };
      im.onerror = rej; im.src = url;
    });
  }

  /* ---------------- install (PWA) ---------------- */
  let deferred = null, howto;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  addEventListener('appinstalled', () => { $$('[data-install]').forEach(b => b.hidden = true); toast('App installed'); });
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $$('[data-install]').forEach(b => b.hidden = true);
  $$('[data-install]').forEach(b => b.addEventListener('click', async () => {
    if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!howto) { howto = makeOverlay('modal narrow howto', 'Install the app'); }
    $('.panel', howto).innerHTML = `<div class="panel-head"><h2>Install staff app</h2><button class="icon-btn" data-close aria-label="Close">${ic('close')}</button></div><div class="panel-body"><p>Add this panel to your home screen to open it like an app.</p><ol>${ios ? '<li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose &ldquo;Add to Home Screen&rdquo;.</li>' : '<li>Open your browser menu.</li><li>Choose &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;.</li><li>Confirm.</li>'}</ol><button class="btn btn-primary" data-close style="margin-top:1rem">Got it</button></div>`;
    openOverlay(howto);
  }));
  if ('serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  /* ---------------- boot ---------------- */
  Promise.resolve(DB.isSignedIn()).then(ok => ok ? showApp() : showLogin());
})();
