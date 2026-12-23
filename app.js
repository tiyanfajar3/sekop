import { db, auth } from "./firebase-config.js";
import {
  signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, updateDoc, deleteDoc, doc, getDoc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DEFAULT_MENU = [
  { name: "Kopi Susu Gula Aren", category: "White Coffee", price: 18000 },
  { name: "Americano", category: "Black Coffee", price: 15000 },
  { name: "Matcha Latte", category: "Non-Coffee", price: 20000 },
  { name: "Cokelat Hangat", category: "Non-Coffee", price: 17000 }
];

let currentRole = null; // "owner" | "kasir"
let unsubs = [];
let menus = [];
let openBills = [];
let transactions = [];
let shifts = [];
let activeCategory = "Semua";
let cart = [];

const fmt = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");
const todayKey = () => {
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
};

// Tabs
document.querySelectorAll(".tab[data-tab]").forEach(btn => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    if (target === "menu" && currentRole !== "owner") return;
    document.querySelectorAll(".tab[data-tab]").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    ["kasir", "openbill", "menu", "shift"].forEach(id => {
      document.getElementById(`tab-${id}`).classList.toggle("hidden", id !== target);
    });
  });
});

// Login & Logout
const loginScreen = document.getElementById("loginScreen");
const appShell = document.getElementById("appShell");
const loginError = document.getElementById("loginError");

document.querySelectorAll(".role-hint").forEach(btn => {
  btn.onclick = () => {
    document.getElementById("loginEmail").placeholder =
      btn.dataset.role === "owner" ? "Email Owner" : "Email Kasir";
  };
});

document.getElementById("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  loginError.textContent = "";
  const email = document.getElementById("loginEmail").value.trim();
  const pass = document.getElementById("loginPassword").value;
  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch {
    loginError.textContent = "Login gagal: periksa email atau password.";
  }
};

document.getElementById("logoutBtn").onclick = () => signOut(auth);

function applyRolePermissions(role) {
  currentRole = role;
  const isOwner = role === "owner";
  document.querySelectorAll(".owner-only").forEach(el => {
    el.classList.toggle("hidden", !isOwner);
  });
  const activeTab = document.querySelector(".tab[data-tab].active")?.dataset.tab;
  if (!isOwner && activeTab === "menu") {
    document.querySelector('.tab[data-tab="kasir"]').click();
  }
}

function stopListeners() {
  unsubs.forEach(fn => fn());
  unsubs = [];
}

onAuthStateChanged(auth, async (user) => {
  stopListeners();
  if (!user) {
    currentRole = null;
    appShell.classList.add("hidden");
    loginScreen.classList.remove("hidden");
    return;
  }

  let role = "kasir";
  try {
    const userSnap = await getDoc(doc(db, "users", user.uid));
    if (userSnap.exists() && userSnap.data().role === "owner") {
      role = "owner";
    }
  } catch (err) {
    console.error("Gagal membaca role user:", err);
  }

  loginScreen.classList.add("hidden");
  appShell.classList.remove("hidden");
  applyRolePermissions(role);
  document.getElementById("syncStatus").textContent = `Login sebagai ${role.toUpperCase()} (${user.email})`;

  startFirestoreListeners();
});

function startFirestoreListeners() {
  const onErr = (err) => {
    console.error(err);
    document.getElementById("syncStatus").textContent = "Cek Firestore Rules / koneksi";
  };

  unsubs.push(
    onSnapshot(query(collection(db, "menus"), orderBy("name")), (snap) => {
      menus = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderCategories();
      renderMenuGrid();
      renderManageMenu();
    }, onErr),
    onSnapshot(query(collection(db, "open_bills"), orderBy("createdAt", "desc")), (snap) => {
      openBills = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      document.getElementById("openBillCount").textContent = openBills.length;
      renderOpenBills();
    }, onErr),
    onSnapshot(query(collection(db, "transactions"), orderBy("createdAt", "desc")), (snap) => {
      transactions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderStats();
      renderTransactions();
    }, onErr),
    onSnapshot(query(collection(db, "shifts"), orderBy("createdAt", "desc")), (snap) => {
      shifts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderShifts();
    }, onErr)
  );
}

function renderCategories() {
  const source = menus.length ? menus : DEFAULT_MENU;
  const cats = ["Semua", ...new Set(source.map(m => m.category || "Umum"))];
  const el = document.getElementById("catList");
  el.innerHTML = cats.map(c => `
    <button class="chip ${c === activeCategory ? "active" : ""}" data-cat="${c}" type="button">${c}</button>
  `).join("");
  el.querySelectorAll(".chip").forEach(chip => {
    chip.onclick = () => { activeCategory = chip.dataset.cat; renderCategories(); renderMenuGrid(); };
  });
}

function renderMenuGrid() {
  const source = menus.length ? menus : DEFAULT_MENU;
  const filtered = activeCategory === "Semua" ? source : source.filter(m => (m.category || "Umum") === activeCategory);
  const el = document.getElementById("menuGrid");
  el.innerHTML = filtered.map(m => `
    <button class="menu-card" data-name="${m.name}" data-price="${m.price}" type="button">
      <div class="badge">${m.category || "Umum"}</div>
      <div style="font-weight:700; margin-top:6px;">${m.name}</div>
      <div style="color:#5c4332; font-weight:700; margin-top:4px;">${fmt(m.price)}</div>
    </button>
  `).join("");
  el.querySelectorAll(".menu-card").forEach(btn => {
    btn.onclick = () => addToCart({ name: btn.dataset.name, price: Number(btn.dataset.price) });
  });
}

function addToCart(item) {
  const existing = cart.find(c => c.name === item.name && c.temp === "Iced" && c.sugar === "Normal" && !c.note);
  if (existing) existing.qty += 1;
  else cart.push({ ...item, qty: 1, temp: "Iced", sugar: "Normal", note: "" });
  renderCart();
}

function renderCart() {
  const el = document.getElementById("cartItems");
  if (!cart.length) {
    el.innerHTML = '<div class="muted">Belum ada item dipilih.</div>';
    document.getElementById("cartTotal").textContent = "Rp0";
    updateChange();
    return;
  }
  el.innerHTML = cart.map((c, idx) => `
    <div class="card" style="padding:10px; margin-bottom:8px;">
      <div class="row" style="border:0; padding:0;">
        <strong>${c.name}</strong>
        <strong>${fmt(c.price * c.qty)}</strong>
      </div>
      <div class="two" style="margin-top:6px;">
        <select data-idx="${idx}" data-field="temp">
          <option ${c.temp === "Iced" ? "selected" : ""}>Iced</option>
          <option ${c.temp === "Hot" ? "selected" : ""}>Hot</option>
        </select>
        <select data-idx="${idx}" data-field="sugar">
          <option ${c.sugar === "Normal" ? "selected" : ""}>Normal</option>
          <option ${c.sugar === "Less Sugar" ? "selected" : ""}>Less Sugar</option>
          <option ${c.sugar === "No Sugar" ? "selected" : ""}>No Sugar</option>
        </select>
      </div>
      <div class="row" style="border:0; padding-bottom:0; margin-top:6px;">
        <input data-idx="${idx}" data-field="note" value="${c.note}" placeholder="Catatan (extra shot, dll)" />
        <button class="btn btn-soft" data-dec="${idx}" type="button">-</button>
        <strong>${c.qty}</strong>
        <button class="btn btn-soft" data-inc="${idx}" type="button">+</button>
      </div>
    </div>
  `).join("");

  el.querySelectorAll("select, input[data-field='note']").forEach(input => {
    input.onchange = (e) => {
      const i = Number(e.target.dataset.idx);
      cart[i][e.target.dataset.field] = e.target.value;
    };
  });
  el.querySelectorAll("[data-inc]").forEach(b => b.onclick = () => { cart[b.dataset.inc].qty++; renderCart(); });
  el.querySelectorAll("[data-dec]").forEach(b => {
    b.onclick = () => {
      const i = b.dataset.dec;
      if (cart[i].qty > 1) cart[i].qty--;
      else cart.splice(i, 1);
      renderCart();
    };
  });

  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  document.getElementById("cartTotal").textContent = fmt(total);
  updateChange();
}

function updateChange() {
  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const method = document.getElementById("payMethod").value;
  const received = Number(document.getElementById("cashReceived").value || 0);
  const change = method === "Tunai" && received > total ? received - total : 0;
  document.getElementById("changeText").textContent = fmt(change);
}

document.getElementById("payMethod").onchange = updateChange;
document.getElementById("cashReceived").oninput = updateChange;
document.getElementById("clearCartBtn").onclick = () => { cart = []; renderCart(); };

document.getElementById("saveOpenBillBtn").onclick = async () => {
  if (!cart.length) return;
  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  await addDoc(collection(db, "open_bills"), {
    label: document.getElementById("customerNote").value.trim() || "Tanpa Nama",
    items: cart,
    total,
    createdAt: serverTimestamp()
  });
  cart = [];
  document.getElementById("customerNote").value = "";
  renderCart();
};

function renderOpenBills() {
  const el = document.getElementById("openBillList");
  if (!openBills.length) {
    el.innerHTML = '<div class="muted">Belum ada open bill.</div>';
    return;
  }
  el.innerHTML = openBills.map(b => `
    <div class="card">
      <div class="row" style="border:0;">
        <div><strong>${b.label}</strong> · <span class="badge">${fmt(b.total)}</span></div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-soft" data-load="${b.id}" type="button">Muat ke Kasir</button>
          <button class="btn btn-warn" data-delbill="${b.id}" type="button">Hapus</button>
        </div>
      </div>
      <div class="muted">${(b.items || []).map(i => `${i.name} (${i.qty}, ${i.temp}, ${i.sugar})`).join(" · ")}</div>
    </div>
  `).join("");

  el.querySelectorAll("[data-load]").forEach(btn => {
    btn.onclick = async () => {
      const bill = openBills.find(x => x.id === btn.dataset.load);
      if (!bill) return;
      cart = bill.items || [];
      document.getElementById("customerNote").value = bill.label || "";
      await deleteDoc(doc(db, "open_bills", bill.id));
      renderCart();
      document.querySelector('.tab[data-tab="kasir"]').click();
    };
  });
  el.querySelectorAll("[data-delbill]").forEach(btn => {
    btn.onclick = () => deleteDoc(doc(db, "open_bills", btn.dataset.delbill));
  });
}

document.getElementById("checkoutBtn").onclick = async () => {
  if (!cart.length) return;
  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const method = document.getElementById("payMethod").value;
  await addDoc(collection(db, "transactions"), {
    dateKey: todayKey(),
    label: document.getElementById("customerNote").value.trim() || "Walk-in",
    method,
    total,
    status: "PAID",
    voidReason: "",
    items: cart,
    createdAt: serverTimestamp()
  });
  cart = [];
  document.getElementById("cashReceived").value = "";
  document.getElementById("customerNote").value = "";
  renderCart();
};

// Menu CRUD (Owner)
document.getElementById("saveMenuBtn").onclick = async () => {
  if (currentRole !== "owner") return;
  const id = document.getElementById("menuId").value;
  const name = document.getElementById("menuName").value.trim();
  const category = document.getElementById("menuCategory").value.trim() || "Umum";
  const price = Number(document.getElementById("menuPrice").value || 0);
  if (!name || !price) return;
  if (id) await updateDoc(doc(db, "menus", id), { name, category, price });
  else await addDoc(collection(db, "menus"), { name, category, price });
  resetMenuForm();
};

function resetMenuForm() {
  ["menuId", "menuName", "menuCategory", "menuPrice"].forEach(id => document.getElementById(id).value = "");
}
document.getElementById("resetMenuBtn").onclick = resetMenuForm;

function renderManageMenu() {
  const el = document.getElementById("manageMenuList");
  el.innerHTML = menus.map(m => `
    <div class="row">
      <div><strong>${m.name}</strong> <span class="badge">${m.category || "Umum"}</span><div class="muted">${fmt(m.price)}</div></div>
      <div style="display:flex; gap:6px;">
        <button class="btn btn-soft" data-edit="${m.id}" type="button">Edit</button>
        <button class="btn btn-warn" data-del="${m.id}" type="button">Hapus</button>
      </div>
    </div>
  `).join("");
  el.querySelectorAll("[data-edit]").forEach(b => {
    b.onclick = () => {
      const m = menus.find(x => x.id === b.dataset.edit);
      if (!m) return;
      document.getElementById("menuId").value = m.id;
      document.getElementById("menuName").value = m.name;
      document.getElementById("menuCategory").value = m.category || "";
      document.getElementById("menuPrice").value = m.price;
    };
  });
  el.querySelectorAll("[data-del]").forEach(b => {
    b.onclick = () => deleteDoc(doc(db, "menus", b.dataset.del));
  });
}

// Stats & History
function renderStats() {
  const validToday = transactions.filter(t => t.dateKey === todayKey() && t.status !== "VOID");
  const omzet = validToday.reduce((s, t) => s + Number(t.total || 0), 0);
  const cash = validToday.filter(t => t.method === "Tunai").reduce((s, t) => s + Number(t.total || 0), 0);
  const qris = validToday.filter(t => t.method === "QRIS").reduce((s, t) => s + Number(t.total || 0), 0);
  const half = Math.floor(omzet / 2);

  document.getElementById("statOmzet").textContent = fmt(omzet);
  document.getElementById("statTrx").textContent = validToday.length;
  document.getElementById("statSplitPay").textContent = `${fmt(cash)} / ${fmt(qris)}`;
  document.getElementById("statHalf").textContent = `${fmt(half)} / ${fmt(half)}`;
  calcShiftPreview(cash);
}

function renderTransactions() {
  const el = document.getElementById("trxHistory");
  el.innerHTML = transactions.slice(0, 40).map(t => `
    <div class="row">
      <div>
        <strong>${t.label || "Walk-in"}</strong> · <span class="badge">${t.method}</span>
        ${t.status === "VOID" ? '<span class="badge" style="background:#fee2e2;color:#991b1b;">VOID</span>' : ""}
        <div class="muted">${(t.items || []).map(i => `${i.name} x${i.qty}`).join(", ")}</div>
      </div>
      <div style="text-align:right;">
        <strong>${fmt(t.total)}</strong>
        ${t.status !== "VOID" && currentRole === "owner"
          ? `<div><button class="btn btn-warn" style="padding:4px 8px;font-size:12px;" data-void="${t.id}" type="button">Void</button></div>`
          : ""}
      </div>
    </div>
  `).join("");

  el.querySelectorAll("[data-void]").forEach(btn => {
    btn.onclick = async () => {
      if (currentRole !== "owner") return;
      const reason = prompt("Alasan void transaksi?");
      if (!reason) return;
      await updateDoc(doc(db, "transactions", btn.dataset.void), { status: "VOID", voidReason: reason });
    };
  });
}

// Shift & Export CSV
function calcShiftPreview(cashSalesOverride) {
  const modal = Number(document.getElementById("modalAwal").value || 0);
  const actual = Number(document.getElementById("actualCash").value || 0);
  const cashSales = typeof cashSalesOverride === "number"
    ? cashSalesOverride
    : transactions.filter(t => t.dateKey === todayKey() && t.status !== "VOID" && t.method === "Tunai")
        .reduce((s, t) => s + Number(t.total || 0), 0);
  const expected = modal + cashSales;
  document.getElementById("shiftPreview").textContent = `Ekspektasi Tunai: ${fmt(expected)} | Selisih: ${fmt(actual - expected)}`;
}
document.getElementById("modalAwal").oninput = () => calcShiftPreview();
document.getElementById("actualCash").oninput = () => calcShiftPreview();

document.getElementById("closeShiftBtn").onclick = async () => {
  const modal = Number(document.getElementById("modalAwal").value || 0);
  const actual = Number(document.getElementById("actualCash").value || 0);
  const cashSales = transactions.filter(t => t.dateKey === todayKey() && t.status !== "VOID" && t.method === "Tunai")
    .reduce((s, t) => s + Number(t.total || 0), 0);
  const expected = modal + cashSales;
  await addDoc(collection(db, "shifts"), {
    dateKey: todayKey(), modal, cashSales, expected, actual, diff: actual - expected, createdAt: serverTimestamp()
  });
  alert("Tutup shift tersimpan ke Firebase.");
};

function renderShifts() {
  const el = document.getElementById("shiftHistory");
  el.innerHTML = shifts.slice(0, 10).map(s => `
    <div class="row"><span>${s.dateKey} · Ekspektasi ${fmt(s.expected)}</span><strong>Selisih ${fmt(s.diff)}</strong></div>
  `).join("");
}

document.getElementById("exportCsvBtn").onclick = () => {
  const rows = [["Tanggal", "Pelanggan", "Metode", "Status", "Total", "Item"]];
  transactions.filter(t => t.dateKey === todayKey()).forEach(t => {
    rows.push([
      t.dateKey,
      t.label || "",
      t.method || "",
      t.status || "",
      t.total || 0,
      (t.items || []).map(i => `${i.name} (${i.qty})`).join("; ")
    ]);
  });
  const csv = rows.map(r => r.map(v => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `sekop-${todayKey()}.csv`;
  a.click();
};