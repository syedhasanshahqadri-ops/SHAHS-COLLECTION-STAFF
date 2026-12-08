/* =====================================================================
   Firebase settings - Shahs' Collection (staff site)
   Use EXACTLY the same values as the customer site.
   Filled in with the hasan-mart project. If apiKey ever says PASTE_..., the panel falls back to demo mode.
   ===================================================================== */
window.SHAHS_FIREBASE = {
  apiKey: "AIzaSyBLUDWy2bmUzDFocGVXpaAXZR4j6zvDVCk",
  authDomain: "hasan-mart.firebaseapp.com",
  projectId: "hasan-mart",
  storageBucket: "hasan-mart.firebasestorage.app",
  messagingSenderId: "32699160135",
  appId: "1:32699160135:web:93c4af828693b5adc68362"
};
window.SHAHS_COLLECTIONS = { orders: "shahsOrders", products: "shahsProducts" };
// Only this account may sign in to the staff panel (must match firestore.rules)
window.SHAHS_ADMIN_EMAIL = "syedhasanshahqadri@gmail.com";
