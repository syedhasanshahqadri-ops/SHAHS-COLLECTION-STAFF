/* =====================================================================
   DATABASE ADAPTER (staff site)
   - With real Firebase settings in js/firebase-config.js -> Firestore + Firebase Auth.
   - Without them (PASTE_ still in the file) -> demo mode kept in this browser.
   Collections: shahsOrders (read / update / delete), shahsProducts (read / write).
   Only SHAHS_ADMIN_EMAIL can sign in (firestore.rules enforces it too).
   ===================================================================== */
window.DB = (() => {
  const CFG = window.SHAHS_STAFF_CONFIG;
  const FB = window.SHAHS_FIREBASE || {}, COL = window.SHAHS_COLLECTIONS || { orders: 'shahsOrders', products: 'shahsProducts' };
  const ADMIN = (window.SHAHS_ADMIN_EMAIL || '').toLowerCase();
  const live = !!(window.firebase && FB.apiKey && !String(FB.apiKey).startsWith('PASTE'));
  let fs = null, auth = null;
  if (live) { try { if (!firebase.apps.length) firebase.initializeApp(FB); fs = firebase.firestore(); auth = firebase.auth(); } catch (e) { console.error('Firebase could not start', e); } }
  const niceErr = e => { const c = e && e.code || ''; if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return 'Email or password is not correct.'; if (/too-many/.test(c)) return 'Too many attempts. Try again in a few minutes.'; if (/network/.test(c)) return 'No internet connection.'; return e.message || 'Could not sign in.'; };
  const K = { orders: 'shahs_demo_orders', products: 'shahs_staff_products', session: 'shahs_staff_session' };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { throw new Error('Storage is full. Use smaller product photos.'); } };

  /* ---------- Auth (demo) ---------- */
  async function signIn(email, password) {
    if (auth) {
      try { const c = await auth.signInWithEmailAndPassword(email.trim(), password);
        if (ADMIN && (c.user.email || '').toLowerCase() !== ADMIN) { await auth.signOut(); throw new Error('This account is not allowed to use the staff panel.'); }
        return true; } catch (e) { throw new Error(niceErr(e)); }
    }
    const d = CFG.demoLogin;
    if (email.trim().toLowerCase() === d.email.toLowerCase() && password === d.password) { write(K.session, { email, at: Date.now() }); return true; }
    throw new Error('Email or password is not correct.');
  }
  function signOut() { if (auth) { auth.signOut(); return; } try { localStorage.removeItem(K.session); } catch (e) {} }
  // returns a Promise<boolean> in Firebase mode (the login state loads asynchronously)
  function isSignedIn() {
    if (auth) return new Promise(res => { const off = auth.onAuthStateChanged(u => { off(); res(!!u && (!ADMIN || (u.email || '').toLowerCase() === ADMIN)); }); });
    return !!read(K.session, null);
  }

  /* ---------- Orders ---------- */
  async function getOrders() {
    if (fs) { const snap = await fs.collection(COL.orders).orderBy('createdAt', 'desc').get(); return snap.docs.map(d => d.data()); }
    return read(K.orders, []).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
  async function updateOrder(id, patch) {
    if (fs) { await fs.collection(COL.orders).doc(id).update(patch); return { id, ...patch }; }
    const list = read(K.orders, []); const o = list.find(x => x.id === id); if (!o) throw new Error('Order not found');
    Object.assign(o, patch); write(K.orders, list); return o;
  }
  async function deleteOrder(id) { if (fs) { await fs.collection(COL.orders).doc(id).delete(); return; } write(K.orders, read(K.orders, []).filter(o => o.id !== id)); }
  function watchOrders(cb) {
    if (fs) return fs.collection(COL.orders).orderBy('createdAt', 'desc').onSnapshot(snap => cb(snap.docs.map(d => d.data())), e => console.error('Orders listener stopped', e));
    // Demo: re-reads local storage. A real database should push changes (e.g. Firestore onSnapshot).
    let last = '';
    const tick = async () => { const raw = localStorage.getItem(K.orders) || '[]'; if (raw !== last) { last = raw; cb(await getOrders()); } };
    tick(); const t = setInterval(tick, 4000); addEventListener('storage', tick);
    return () => clearInterval(t);
  }
  async function addDemoOrders(products) {
    if (fs) throw new Error('Sample orders are only for demo mode.');
    const names = [['Ayesha Khan', '0300 1112233', 'Karachi', 'Block 5, Clifton'], ['Bilal Ahmed', '0321 4455667', 'Lahore', 'Model Town, Street 9'], ['Sana Malik', '0333 7788990', 'Islamabad', 'F-10 Markaz'], ['Usman Ali', '0345 2233445', 'Hyderabad', 'Latifabad Unit 6'], ['Hira Fatima', '0312 9988776', 'Karachi', 'Gulshan-e-Iqbal'], ['Zain Raza', '0301 5566778', 'Multan', 'Cantt, House 21']];
    const sts = ['new', 'new', 'confirmed', 'dispatched', 'delivered', 'cancelled'];
    const pool = products.length ? products : [{ id: 'x', name: 'Sample attar', price: 0 }];
    const list = read(K.orders, []);
    names.forEach((n, i) => {
      const items = [0, 1].slice(0, 1 + (i % 2)).map(j => { const p = pool[(i * 3 + j * 5) % pool.length]; const z = ['3', '6', '12'][(i + j) % 3]; return { id: p.id, name: p.name, size: p.prices ? z + ' ml' : '', price: Number(p.prices ? p.prices[z] : p.price || 0), qty: 1 + ((i + j) % 2) }; });
      list.push({ id: 'SC-DEMO' + (i + 1), createdAt: new Date(Date.now() - i * 8.5 * 3600e3).toISOString(), status: sts[i], channel: i % 2 ? 'whatsapp' : 'website', payment: 'Cash on delivery',
        customer: { name: n[0], phone: n[1], city: n[2], address: n[3], notes: i === 1 ? 'Please call before delivery' : '' }, location: i % 2 ? undefined : { source: 'gps', lat: 24.8607, lng: 67.0011, mapsUrl: 'https://www.google.com/maps?q=24.8607,67.0011' }, items, total: items.reduce((s, x) => s + x.price * x.qty, 0) });
    });
    write(K.orders, list);
  }

  /* ---------- Products ---------- */
  async function getProducts() {
    if (fs) {
      const snap = await fs.collection(COL.products).get(); let list = snap.docs.map(d => d.data());
      if (!list.length) { // first run: copy the built-in attars into the database so the customer site can read them
        const b = fs.batch(); list = (window.SHAHS_PRODUCTS || []).map((p, i) => ({ ...p, sort: i })); list.forEach(p => b.set(fs.collection(COL.products).doc(p.id), p)); await b.commit();
      }
      return list.sort((a, b) => (a.sort ?? 1e15) - (b.sort ?? 1e15));
    }
    let list = read(K.products, null);
    if (!list) { list = (window.SHAHS_PRODUCTS || []).map(p => ({ ...p })); write(K.products, list); }
    return list;
  }
  async function saveProduct(p) {
    if (fs) {
      if (p.sort === undefined) p.sort = Date.now();
      if (JSON.stringify(p).length > 900000) throw new Error('The photo is too large. Choose a smaller one.');
      await fs.collection(COL.products).doc(p.id).set(p); return p;
    }
    const list = await getProducts(); const i = list.findIndex(x => x.id === p.id);
    if (i >= 0) list[i] = p; else list.push(p); write(K.products, list); return p;
  }
  async function deleteProduct(id) { if (fs) { await fs.collection(COL.products).doc(id).delete(); return; } write(K.products, (await getProducts()).filter(p => p.id !== id)); }

  return { live: !!fs, signIn, signOut, isSignedIn, getOrders, updateOrder, deleteOrder, watchOrders, addDemoOrders, getProducts, saveProduct, deleteProduct };
})();
