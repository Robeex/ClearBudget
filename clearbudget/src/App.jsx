import { useState, useEffect, useCallback, useRef } from "react";

// ── Storage ───────────────────────────────────────────────────────────────────
const STORAGE_KEY = "clearbudget_v2";

const defaultData = () => ({
  monthlyIncome: 0,
  categories: [
    { id: "c1", name: "Housing",       envelope: 0, goal: 1200, color: "#6C9A8B", carryOver: true },
    { id: "c2", name: "Groceries",     envelope: 0, goal: 400,  color: "#E8A87C", carryOver: true },
    { id: "c3", name: "Transport",     envelope: 0, goal: 200,  color: "#85A3D6", carryOver: true },
    { id: "c4", name: "Health",        envelope: 0, goal: 100,  color: "#C3A6D9", carryOver: true },
    { id: "c5", name: "Entertainment", envelope: 0, goal: 150,  color: "#F4C95D", carryOver: false },
    { id: "c6", name: "Savings",       envelope: 0, goal: 500,  color: "#7EC8A4", carryOver: true },
  ],
  transactions: [],
  monthlyEnvelopes: {},
  accounts: [
    { id: "a1", name: "Checking",    type: "asset",     balance: 0, color: "#7EC8A4" },
    { id: "a2", name: "Savings",     type: "asset",     balance: 0, color: "#85A3D6" },
    { id: "a3", name: "Credit Card", type: "liability", balance: 0, color: "#E88080" },
  ],
  netWorthHistory: [],
});

const load = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const def = defaultData();
      return {
        ...def, ...p,
        monthlyEnvelopes: p.monthlyEnvelopes || {},
        accounts: p.accounts || def.accounts,
        netWorthHistory: p.netWorthHistory || [],
        categories: (p.categories || def.categories).map(c => ({ carryOver: true, ...c })),
      };
    }
    return defaultData();
  } catch { return defaultData(); }
};

const save = (d) => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); } catch {} };

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (n) => new Intl.NumberFormat("sv-SE", { style: "currency", currency: "SEK", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
const fmtFull = (n) => new Intl.NumberFormat("sv-SE", { style: "currency", currency: "SEK", minimumFractionDigits: 2 }).format(n);
const uid = () => Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const currentMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; };
const prevMonth = (ym) => { const [y,m] = ym.split("-").map(Number); const d = new Date(y,m-2,1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; };
const monthLabel = (ym) => { const [y,m] = ym.split("-").map(Number); return `${MONTHS[m-1]} ${y}`; };

// ── Carry-over ────────────────────────────────────────────────────────────────
function computeEffectiveEnvelopes(data, month, depth = 0) {
  if (depth > 12) return {};
  const snap = data.monthlyEnvelopes?.[month];
  const thisAlloc = {};
  data.categories.forEach(c => { thisAlloc[c.id] = snap ? (snap[c.id] ?? 0) : (c.envelope ?? 0); });
  const prev = prevMonth(month);
  const prevEff = computeEffectiveEnvelopes(data, prev, depth + 1);
  const prevSpent = {};
  data.transactions.filter(t => t.date.startsWith(prev)).forEach(t => { prevSpent[t.categoryId] = (prevSpent[t.categoryId] || 0) + t.amount; });
  const result = {};
  data.categories.forEach(c => {
    let base = thisAlloc[c.id] || 0;
    if (c.carryOver) { const lo = (prevEff[c.id] || 0) - (prevSpent[c.id] || 0); if (lo > 0) base += lo; }
    result[c.id] = base;
  });
  return result;
}

// ── Icons ─────────────────────────────────────────────────────────────────────
const Icon = ({ name, size = 22 }) => {
  const icons = {
    budget:   <><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></>,
    tx:       <><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></>,
    goal:     <><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></>,
    chart:    <><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></>,
    networth: <><path d="M3 3v18h18"/><path d="M7 16l4-4 4 4 4-4"/></>,
    plus:     <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    trash:    <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></>,
    edit:     <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
    income:   <><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></>,
    warning:  <><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>,
    check:    <><polyline points="20 6 9 17 4 12"/></>,
    x:        <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    move:     <><path d="M5 9l-3 3 3 3"/><path d="M19 9l3 3-3 3"/><line x1="2" y1="12" x2="22" y2="12"/></>,
    rollover: <><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></>,
    chevron:  <><polyline points="6 9 12 15 18 9"/></>,
    camera:   <><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {icons[name] || null}
    </svg>
  );
};

// ── Shared components ─────────────────────────────────────────────────────────
const ProgressBar = ({ value, max, color }) => {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  const over = max > 0 && value > max;
  return (
    <div style={{ background: "#1e2535", borderRadius: 6, height: 10, overflow: "hidden", width: "100%" }}>
      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 6, background: over ? "#EF4444" : color, transition: "width 0.4s cubic-bezier(.4,0,.2,1)", boxShadow: over ? `0 0 8px #EF444488` : `0 0 6px ${color}88` }} />
    </div>
  );
};

// Bottom sheet modal — slides up from the bottom on mobile
const Modal = ({ title, onClose, children }) => {
  const ref = useRef();
  // Close on backdrop tap
  return (
    <div
      ref={ref}
      onClick={e => { if (e.target === ref.current) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 1000, animation: "fadeIn .15s ease" }}
    >
      <div style={{ background: "#141b2d", borderRadius: "20px 20px 0 0", padding: "0 0 max(20px, env(safe-area-inset-bottom)) 0", width: "min(540px, 100vw)", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 -8px 40px rgba(0,0,0,.5)", animation: "slideUp .25s cubic-bezier(.32,1,.32,1)" }}>
        {/* Drag handle */}
        <div style={{ display: "flex", justifyContent: "center", padding: "12px 0 0" }}>
          <div style={{ width: 40, height: 4, borderRadius: 2, background: "#2a3654" }} />
        </div>
        <div style={{ padding: "16px 22px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <h3 style={{ margin: 0, color: "#e8edf5", fontSize: 19, fontFamily: "'Playfair Display', serif" }}>{title}</h3>
            <button onClick={onClose} style={{ background: "#1a2340", border: "none", color: "#8899bb", cursor: "pointer", padding: 8, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", minWidth: 36, minHeight: 36 }}>
              <Icon name="x" size={18} />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
};

const Input = ({ label, ...props }) => (
  <div style={{ marginBottom: 16 }}>
    {label && <label style={{ display: "block", color: "#8899bb", fontSize: 12, marginBottom: 6, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>{label}</label>}
    <input {...props} style={{ width: "100%", background: "#1a2340", border: "1px solid #2a3654", borderRadius: 12, color: "#e8edf5", padding: "14px 16px", fontSize: 16, outline: "none", boxSizing: "border-box", transition: "border-color .2s", WebkitAppearance: "none", ...(props.style || {}) }}
      onFocus={e => e.target.style.borderColor = "#4f7cf7"} onBlur={e => e.target.style.borderColor = "#2a3654"} />
  </div>
);

const Select = ({ label, children, ...props }) => (
  <div style={{ marginBottom: 16 }}>
    {label && <label style={{ display: "block", color: "#8899bb", fontSize: 12, marginBottom: 6, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>{label}</label>}
    <select {...props} style={{ width: "100%", background: "#1a2340", border: "1px solid #2a3654", borderRadius: 12, color: "#e8edf5", padding: "14px 16px", fontSize: 16, outline: "none", boxSizing: "border-box", WebkitAppearance: "none", appearance: "none" }}>{children}</select>
  </div>
);

const Btn = ({ children, onClick, variant = "primary", style: s = {}, disabled, fullWidth }) => {
  const styles = {
    primary: { background: "linear-gradient(135deg,#4f7cf7,#7c3aed)", color: "#fff", border: "none" },
    success: { background: "linear-gradient(135deg,#10b981,#059669)", color: "#fff", border: "none" },
    danger:  { background: "linear-gradient(135deg,#ef4444,#b91c1c)", color: "#fff", border: "none" },
    ghost:   { background: "transparent", color: "#8899bb", border: "1px solid #2a3654" },
  };
  return (
    <button onClick={onClick} disabled={disabled} style={{ padding: "13px 20px", borderRadius: 12, cursor: disabled ? "not-allowed" : "pointer", fontSize: 15, fontWeight: 700, letterSpacing: ".03em", transition: "all .15s", opacity: disabled ? .5 : 1, width: fullWidth ? "100%" : undefined, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, ...styles[variant], ...s }}
      onMouseOver={e => !disabled && (e.currentTarget.style.opacity = ".85")} onMouseOut={e => !disabled && (e.currentTarget.style.opacity = "1")}
    >{children}</button>
  );
};

const Toggle = ({ value, onChange }) => (
  <div onClick={() => onChange(!value)} style={{ width: 48, height: 28, borderRadius: 14, background: value ? "#4f7cf7" : "#2a3654", position: "relative", transition: "background .2s", flexShrink: 0, cursor: "pointer", boxShadow: value ? "0 0 8px #4f7cf744" : "none" }}>
    <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#fff", position: "absolute", top: 3, left: value ? 23 : 3, transition: "left .2s", boxShadow: "0 1px 4px rgba(0,0,0,.3)" }} />
  </div>
);

// Touch-friendly icon button
const IconBtn = ({ name, onClick, color = "#6b7fa3", size = 20 }) => (
  <button onClick={onClick} style={{ background: "none", border: "none", color, cursor: "pointer", padding: 10, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, minWidth: 44, minHeight: 44, WebkitTapHighlightColor: "transparent" }}>
    <Icon name={name} size={size} />
  </button>
);

function MonthPicker({ value, onChange }) {
  return (
    <div style={{ position: "relative" }}>
      <select value={value} onChange={e => onChange(e.target.value)} style={{ background: "#1a2340", border: "1px solid #2a3654", borderRadius: 10, color: "#e8edf5", padding: "10px 36px 10px 14px", fontSize: 14, cursor: "pointer", outline: "none", WebkitAppearance: "none", appearance: "none" }}>
        {Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() - i); const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; return <option key={key} value={key}>{MONTHS[d.getMonth()]} {d.getFullYear()}</option>; })}
      </select>
      <div style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#6b7fa3" }}><Icon name="chevron" size={16} /></div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// MAIN APP
// ════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [data, setData] = useState(load);
  const [tab, setTab] = useState("budget");
  const [modal, setModal] = useState(null);
  const [filterMonth, setFilterMonth] = useState(currentMonth());

  useEffect(() => { save(data); }, [data]);

  const update = useCallback((fn) => setData(d => { const next = JSON.parse(JSON.stringify(d)); fn(next); return next; }), []);

  const effectiveEnvelopes = computeEffectiveEnvelopes(data, filterMonth);
  const allocated = data.categories.reduce((s, c) => s + (c.envelope || 0), 0);
  const toBudget = (data.monthlyIncome || 0) - allocated;
  const monthTx = data.transactions.filter(t => t.date.startsWith(filterMonth));
  const spentByCat = {};
  monthTx.forEach(t => { spentByCat[t.categoryId] = (spentByCat[t.categoryId] || 0) + t.amount; });

  const prev = prevMonth(filterMonth);
  const prevEff = computeEffectiveEnvelopes(data, prev);
  const carryOverByCat = {};
  data.categories.forEach(c => {
    if (!c.carryOver) return;
    const ps = data.transactions.filter(t => t.date.startsWith(prev) && t.categoryId === c.id).reduce((s, t) => s + t.amount, 0);
    const lo = (prevEff[c.id] || 0) - ps;
    if (lo > 0) carryOverByCat[c.id] = lo;
  });

  const addTransaction = (tx) => update(d => { d.transactions = [{ id: uid(), ...tx }, ...d.transactions]; });
  const deleteTransaction = (id) => update(d => { d.transactions = d.transactions.filter(t => t.id !== id); });
  const addCategory = (cat) => update(d => { d.categories = [...d.categories, { id: uid(), ...cat }]; });
  const updateCategory = (id, ch) => update(d => { d.categories = d.categories.map(c => c.id === id ? { ...c, ...ch } : c); });
  const deleteCategory = (id) => update(d => { d.categories = d.categories.filter(c => c.id !== id); d.transactions = d.transactions.filter(t => t.categoryId !== id); });
  const moveEnvelope = (fId, tId, amt) => update(d => { d.categories = d.categories.map(c => c.id === fId ? { ...c, envelope: (c.envelope||0)-amt } : c.id === tId ? { ...c, envelope: (c.envelope||0)+amt } : c); });
  const addAccount = (acc) => update(d => { d.accounts = [...(d.accounts||[]), { id: uid(), ...acc }]; });
  const updateAccount = (id, ch) => update(d => { d.accounts = d.accounts.map(a => a.id === id ? { ...a, ...ch } : a); });
  const deleteAccount = (id) => update(d => { d.accounts = d.accounts.filter(a => a.id !== id); });
  const saveNetWorthSnapshot = () => update(d => {
    const tA = (d.accounts||[]).filter(a=>a.type==="asset").reduce((s,a)=>s+(a.balance||0),0);
    const tL = (d.accounts||[]).filter(a=>a.type==="liability").reduce((s,a)=>s+(a.balance||0),0);
    const nw = tA - tL; const month = currentMonth();
    const idx = d.netWorthHistory.findIndex(h=>h.month===month);
    const entry = { month, netWorth: nw, assets: tA, liabilities: tL };
    if (idx >= 0) d.netWorthHistory[idx] = entry; else d.netWorthHistory.push(entry);
    d.netWorthHistory.sort((a,b)=>a.month.localeCompare(b.month));
  });

  const tabs = [
    { id: "budget",   label: "Budget",       icon: "budget" },
    { id: "transactions", label: "Spending",  icon: "tx" },
    { id: "goals",    label: "Goals",         icon: "goal" },
    { id: "reports",  label: "Reports",       icon: "chart" },
    { id: "networth", label: "Net Worth",     icon: "networth" },
  ];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Sans:wght@300;400;500;600;700&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; -webkit-font-smoothing: antialiased; }
        html { height: 100%; }
        body { background: #0c1120; color: #e8edf5; font-family: 'DM Sans', sans-serif; min-height: 100%; min-height: 100dvh; overscroll-behavior: none; }
        ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-thumb { background: #2a3654; border-radius: 2px; }
        @keyframes fadeIn  { from { opacity:0 } to { opacity:1 } }
        @keyframes slideUp { from { transform:translateY(60px);opacity:0 } to { transform:translateY(0);opacity:1 } }
        input, select, textarea { font-family: 'DM Sans', sans-serif; }
        button { -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
        /* Prevent double-tap zoom on buttons */
        button, a { touch-action: manipulation; }
      `}</style>

      <div style={{ display: "flex", flexDirection: "column", minHeight: "100dvh" }}>
        {/* Compact header */}
        <header style={{ background: "linear-gradient(90deg,#141b2d,#1a2340)", borderBottom: "1px solid #1e2d50", padding: "0 16px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 56, position: "sticky", top: 0, zIndex: 50, boxShadow: "0 2px 16px rgba(0,0,0,.4)", paddingTop: "env(safe-area-inset-top)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 32, height: 32, borderRadius: 9, background: "linear-gradient(135deg,#4f7cf7,#7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 800, color: "#fff" }}>₿</div>
            <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 18, fontWeight: 700, color: "#e8edf5" }}>ClearBudget</span>
          </div>
          <button onClick={() => setModal({ type: "income" })} style={{ background: "#1a2340", border: "1px solid #2a3654", borderRadius: 10, padding: "6px 12px", display: "flex", flexDirection: "column", alignItems: "flex-end", cursor: "pointer", minHeight: 44, justifyContent: "center", WebkitTapHighlightColor: "transparent" }}>
            <span style={{ fontSize: 9, color: "#6b7fa3", textTransform: "uppercase", letterSpacing: ".06em" }}>Ready</span>
            <span style={{ fontSize: 16, fontWeight: 700, color: toBudget < 0 ? "#ef4444" : "#7EC8A4", lineHeight: 1.2 }}>{fmt(toBudget)}</span>
          </button>
        </header>

        {/* Page content — padded from bottom nav */}
        <main style={{ flex: 1, overflowY: "auto", paddingBottom: "calc(72px + env(safe-area-inset-bottom))" }}>
          <div style={{ padding: "16px", maxWidth: 640, margin: "0 auto" }}>
            {tab === "budget"       && <BudgetTab data={data} spentByCat={spentByCat} effectiveEnvelopes={effectiveEnvelopes} carryOverByCat={carryOverByCat} toBudget={toBudget} filterMonth={filterMonth} setFilterMonth={setFilterMonth} setModal={setModal} updateCategory={updateCategory} deleteCategory={deleteCategory} />}
            {tab === "transactions" && <TransactionsTab data={data} filterMonth={filterMonth} setFilterMonth={setFilterMonth} setModal={setModal} deleteTransaction={deleteTransaction} monthTx={monthTx} />}
            {tab === "goals"        && <GoalsTab data={data} spentByCat={spentByCat} filterMonth={filterMonth} setFilterMonth={setFilterMonth} updateCategory={updateCategory} />}
            {tab === "reports"      && <ReportsTab data={data} filterMonth={filterMonth} setFilterMonth={setFilterMonth} spentByCat={spentByCat} effectiveEnvelopes={effectiveEnvelopes} />}
            {tab === "networth"     && <NetWorthTab data={data} updateAccount={updateAccount} deleteAccount={deleteAccount} saveNetWorthSnapshot={saveNetWorthSnapshot} setModal={setModal} />}
          </div>
        </main>

        {/* FAB — quick-add transaction (only on budget & transactions tabs) */}
        {(tab === "budget" || tab === "transactions") && (
          <button onClick={() => setModal({ type: "addTransaction" })} style={{ position: "fixed", right: 20, bottom: `calc(80px + env(safe-area-inset-bottom))`, width: 56, height: 56, borderRadius: "50%", background: "linear-gradient(135deg,#4f7cf7,#7c3aed)", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 20px #4f7cf766", zIndex: 40, WebkitTapHighlightColor: "transparent" }}>
            <Icon name="plus" size={26} />
          </button>
        )}

        {/* Bottom tab bar */}
        <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "#0f1628", borderTop: "1px solid #1e2d50", display: "flex", zIndex: 50, paddingBottom: "env(safe-area-inset-bottom)", boxShadow: "0 -4px 24px rgba(0,0,0,.4)" }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ flex: 1, background: "none", border: "none", cursor: "pointer", padding: "10px 4px 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, color: tab === t.id ? "#4f7cf7" : "#4a5a78", transition: "color .15s", WebkitTapHighlightColor: "transparent", minHeight: 60 }}>
              <div style={{ width: 32, height: 32, borderRadius: 10, background: tab === t.id ? "#4f7cf718" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", transition: "background .2s" }}>
                <Icon name={t.icon} size={20} />
              </div>
              <span style={{ fontSize: 10, fontWeight: tab === t.id ? 700 : 500, letterSpacing: ".02em" }}>{t.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Modals */}
      {modal?.type === "income"          && <IncomeModal income={data.monthlyIncome} onSave={v => { update(d => { d.monthlyIncome = v; }); setModal(null); }} onClose={() => setModal(null)} />}
      {modal?.type === "addTransaction"  && <AddTransactionModal categories={data.categories} onSave={tx => { addTransaction(tx); setModal(null); }} onClose={() => setModal(null)} />}
      {modal?.type === "addCategory"     && <AddCategoryModal onSave={cat => { addCategory(cat); setModal(null); }} onClose={() => setModal(null)} />}
      {modal?.type === "editCategory"    && <EditCategoryModal cat={modal.payload} onSave={ch => { updateCategory(modal.payload.id, ch); setModal(null); }} onClose={() => setModal(null)} />}
      {modal?.type === "moveEnvelope"    && <MoveEnvelopeModal categories={data.categories} from={modal.payload} onSave={(tId, amt) => { moveEnvelope(modal.payload.id, tId, amt); setModal(null); }} onClose={() => setModal(null)} />}
      {modal?.type === "addAccount"      && <AddAccountModal onSave={acc => { addAccount(acc); setModal(null); }} onClose={() => setModal(null)} />}
      {modal?.type === "editAccount"     && <EditAccountModal account={modal.payload} onSave={ch => { updateAccount(modal.payload.id, ch); setModal(null); }} onClose={() => setModal(null)} />}
    </>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// BUDGET TAB
// ════════════════════════════════════════════════════════════════════════════
function BudgetTab({ data, spentByCat, effectiveEnvelopes, carryOverByCat, toBudget, filterMonth, setFilterMonth, setModal, updateCategory, deleteCategory }) {
  const isCurrentMonth = filterMonth === currentMonth();

  return (
    <div style={{ animation: "fadeIn .2s ease" }}>
      {/* Month + title row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#e8edf5" }}>Envelopes</h2>
        <MonthPicker value={filterMonth} onChange={setFilterMonth} />
      </div>

      {/* Carry-over banner */}
      {Object.keys(carryOverByCat).length > 0 && (
        <div style={{ background: "#1a2d1a", border: "1px solid #2a5c2a", borderRadius: 12, padding: "12px 14px", marginBottom: 14, display: "flex", alignItems: "flex-start", gap: 10 }}>
          <Icon name="rollover" size={16} />
          <div>
            <div style={{ fontSize: 13, color: "#6ee7a0", fontWeight: 600, marginBottom: 5 }}>Carry-over from {monthLabel(prevMonth(filterMonth))}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {Object.entries(carryOverByCat).map(([catId, amt]) => {
                const cat = data.categories.find(c => c.id === catId);
                return cat ? <span key={catId} style={{ fontSize: 11, color: "#a7f3c0", background: "#1e4a1e", borderRadius: 5, padding: "2px 8px" }}>{cat.name}: +{fmt(amt)}</span> : null;
              })}
            </div>
          </div>
        </div>
      )}

      {toBudget !== 0 && isCurrentMonth && (
        <div style={{ background: toBudget < 0 ? "#2d1515" : "#152d1f", border: `1px solid ${toBudget < 0 ? "#6b2020" : "#1a5c35"}`, borderRadius: 12, padding: "12px 14px", marginBottom: 14, display: "flex", alignItems: "center", gap: 10 }}>
          <Icon name={toBudget < 0 ? "warning" : "check"} size={16} />
          <span style={{ fontSize: 13, color: toBudget < 0 ? "#f87171" : "#6ee7a0", flex: 1 }}>
            {toBudget < 0 ? `Over-allocated by ${fmt(Math.abs(toBudget))}` : `${fmt(toBudget)} left to allocate`}
          </span>
        </div>
      )}

      {/* Category cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
        {data.categories.map(cat => <EnvelopeCard key={cat.id} cat={cat} spent={spentByCat[cat.id] || 0} effective={effectiveEnvelopes[cat.id] || 0} carryAmt={carryOverByCat[cat.id] || 0} isCurrentMonth={isCurrentMonth} updateCategory={updateCategory} deleteCategory={deleteCategory} setModal={setModal} />)}
      </div>

      {isCurrentMonth && (
        <button onClick={() => setModal({ type: "addCategory" })} style={{ width: "100%", background: "none", border: "2px dashed #2a3654", borderRadius: 14, color: "#6b7fa3", cursor: "pointer", padding: "16px", fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "all .15s", minHeight: 52 }}
          onMouseOver={e => { e.currentTarget.style.borderColor = "#4f7cf7"; e.currentTarget.style.color = "#4f7cf7"; }}
          onMouseOut={e => { e.currentTarget.style.borderColor = "#2a3654"; e.currentTarget.style.color = "#6b7fa3"; }}>
          <Icon name="plus" size={16} /> Add Category
        </button>
      )}
    </div>
  );
}

// ── Envelope card (extracted for clarity) ────────────────────────────────────
function EnvelopeCard({ cat, spent, effective, carryAmt, isCurrentMonth, updateCategory, deleteCategory, setModal }) {
  const [editing, setEditing] = useState(false);
  const [envInput, setEnvInput] = useState("");
  const [expanded, setExpanded] = useState(false);
  const available = effective - spent;
  const isOver = available < 0;

  const commit = () => {
    const val = parseFloat(envInput);
    if (!isNaN(val)) updateCategory(cat.id, { envelope: Math.max(0, val) });
    setEditing(false);
  };

  return (
    <div style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 16, overflow: "hidden" }}>
      {/* Main row — tappable */}
      <button onClick={() => setExpanded(e => !e)} style={{ width: "100%", background: "none", border: "none", cursor: "pointer", padding: "14px 16px", display: "flex", alignItems: "center", gap: 12, textAlign: "left", WebkitTapHighlightColor: "transparent" }}>
        <div style={{ width: 12, height: 12, borderRadius: "50%", background: cat.color, boxShadow: `0 0 8px ${cat.color}88`, flexShrink: 0 }} />
        <span style={{ fontWeight: 600, fontSize: 15, color: "#e8edf5", flex: 1 }}>{cat.name}</span>
        {carryAmt > 0 && <span style={{ fontSize: 11, color: "#6ee7a0", background: "#1e4a1e", borderRadius: 5, padding: "2px 7px" }}>↩{fmt(carryAmt)}</span>}
        <span style={{ fontSize: 15, fontWeight: 700, color: isOver ? "#f87171" : "#6ee7a0" }}>{isOver ? `-${fmt(Math.abs(available))}` : fmt(available)}</span>
        <div style={{ color: "#4a5a78", transform: expanded ? "rotate(180deg)" : "none", transition: "transform .2s", flexShrink: 0 }}><Icon name="chevron" size={16} /></div>
      </button>

      {/* Progress bar — always visible */}
      <div style={{ padding: "0 16px 12px" }}>
        <ProgressBar value={spent} max={effective || 1} color={cat.color} />
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12, color: "#6b7fa3" }}>
          <span>Spent {fmt(spent)}</span>
          <span>of {fmt(effective)}</span>
        </div>
      </div>

      {/* Expanded section */}
      {expanded && (
        <div style={{ borderTop: "1px solid #1e2d50", padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Envelope amount editor */}
          {isCurrentMonth && (
            <div>
              <div style={{ fontSize: 12, color: "#8899bb", textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 8, fontWeight: 600 }}>Envelope Amount</div>
              {editing ? (
                <div style={{ display: "flex", gap: 8 }}>
                  <input autoFocus type="number" inputMode="decimal" value={envInput} onChange={e => setEnvInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
                    style={{ flex: 1, background: "#1a2340", border: "1px solid #4f7cf7", borderRadius: 10, color: "#e8edf5", padding: "12px 14px", fontSize: 16, outline: "none" }} />
                  <Btn onClick={commit} style={{ padding: "12px 14px" }}><Icon name="check" size={18} /></Btn>
                  <Btn onClick={() => setEditing(false)} variant="ghost" style={{ padding: "12px 14px" }}><Icon name="x" size={18} /></Btn>
                </div>
              ) : (
                <button onClick={() => { setEditing(true); setEnvInput(cat.envelope || 0); }} style={{ width: "100%", background: "#1a2340", border: "1px solid #2a3654", borderRadius: 10, color: "#4f7cf7", cursor: "pointer", padding: "12px 16px", fontSize: 16, fontWeight: 700, textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 48 }}>
                  {fmtFull(cat.envelope || 0)} <span style={{ fontSize: 13, color: "#6b7fa3" }}>tap to edit</span>
                </button>
              )}
            </div>
          )}

          {/* Carry-over toggle */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 14, color: "#c5cfe8", fontWeight: 600 }}>Roll over leftover</div>
              <div style={{ fontSize: 12, color: "#6b7fa3" }}>Carry unspent funds to next month</div>
            </div>
            <Toggle value={!!cat.carryOver} onChange={v => updateCategory(cat.id, { carryOver: v })} />
          </div>

          {/* Actions */}
          {isCurrentMonth && (
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setModal({ type: "moveEnvelope", payload: cat })} style={{ flex: 1, background: "#1a2340", border: "1px solid #2a3654", borderRadius: 10, color: "#8899bb", cursor: "pointer", padding: "11px", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44 }}>
                <Icon name="move" size={15} /> Move
              </button>
              <button onClick={() => setModal({ type: "editCategory", payload: cat })} style={{ flex: 1, background: "#1a2340", border: "1px solid #2a3654", borderRadius: 10, color: "#8899bb", cursor: "pointer", padding: "11px", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44 }}>
                <Icon name="edit" size={15} /> Edit
              </button>
              <button onClick={() => deleteCategory(cat.id)} style={{ background: "#2d1515", border: "1px solid #6b2020", borderRadius: 10, color: "#f87171", cursor: "pointer", padding: "11px 14px", fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 44 }}>
                <Icon name="trash" size={15} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// TRANSACTIONS TAB
// ════════════════════════════════════════════════════════════════════════════
function TransactionsTab({ data, filterMonth, setFilterMonth, setModal, deleteTransaction, monthTx }) {
  const catMap = Object.fromEntries(data.categories.map(c => [c.id, c]));
  const totalSpent = monthTx.reduce((s, t) => s + t.amount, 0);
  const [swipedId, setSwipedId] = useState(null);

  return (
    <div style={{ animation: "fadeIn .2s ease" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#e8edf5" }}>Spending</h2>
          <p style={{ color: "#6b7fa3", fontSize: 13 }}>{fmt(totalSpent)} this month</p>
        </div>
        <MonthPicker value={filterMonth} onChange={setFilterMonth} />
      </div>

      {monthTx.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 0", color: "#6b7fa3" }}>
          <div style={{ fontSize: 52, marginBottom: 12 }}>🧾</div>
          <p style={{ fontSize: 16, marginBottom: 6 }}>No transactions yet</p>
          <p style={{ fontSize: 13 }}>Tap + to add your first one</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {monthTx.map(tx => {
            const cat = catMap[tx.categoryId];
            const isOpen = swipedId === tx.id;
            return (
              <div key={tx.id} style={{ position: "relative", borderRadius: 14, overflow: "hidden" }}>
                {/* Delete reveal */}
                <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, background: "#2d1515", display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 16, borderRadius: 14 }}>
                  <button onClick={() => { deleteTransaction(tx.id); setSwipedId(null); }} style={{ background: "#ef4444", border: "none", color: "#fff", borderRadius: 10, padding: "10px 14px", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, minHeight: 44 }}>
                    <Icon name="trash" size={16} /> Delete
                  </button>
                </div>
                {/* Card */}
                <div onClick={() => setSwipedId(isOpen ? null : tx.id)} style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 14, padding: "14px 16px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer", position: "relative", zIndex: 1, transform: isOpen ? "translateX(-90px)" : "translateX(0)", transition: "transform .25s ease", WebkitTapHighlightColor: "transparent" }}>
                  <div style={{ width: 42, height: 42, borderRadius: 12, flexShrink: 0, background: cat ? `${cat.color}22` : "#2a3654", border: `1px solid ${cat ? cat.color : "#2a3654"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 700, color: cat ? cat.color : "#6b7fa3" }}>
                    {tx.payee?.[0]?.toUpperCase() || "?"}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: "#e8edf5", marginBottom: 3 }}>{tx.payee || "No payee"}</div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      {cat && <span style={{ fontSize: 11, color: cat.color, background: `${cat.color}18`, borderRadius: 4, padding: "1px 7px", fontWeight: 600 }}>{cat.name}</span>}
                      <span style={{ fontSize: 11, color: "#6b7fa3" }}>{tx.date}</span>
                      {tx.memo && <span style={{ fontSize: 11, color: "#8899bb", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 100 }}>{tx.memo}</span>}
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 16, color: "#f87171", flexShrink: 0 }}>-{fmt(tx.amount)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// GOALS TAB
// ════════════════════════════════════════════════════════════════════════════
function GoalsTab({ data, spentByCat, filterMonth, setFilterMonth, updateCategory }) {
  const [editing, setEditing] = useState(null);
  const [goalInput, setGoalInput] = useState("");

  return (
    <div style={{ animation: "fadeIn .2s ease" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#e8edf5" }}>Goals</h2>
        <MonthPicker value={filterMonth} onChange={setFilterMonth} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {data.categories.map(cat => {
          const spent = spentByCat[cat.id] || 0;
          const goal = cat.goal || 0;
          const pct = goal > 0 ? Math.min((spent / goal) * 100, 100) : 0;
          const status = goal === 0 ? "neutral" : spent > goal ? "over" : spent / goal > 0.8 ? "near" : "good";
          const sc = { good: "#6ee7a0", near: "#f4c95d", over: "#f87171", neutral: "#6b7fa3" };

          return (
            <div key={cat.id} style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 16, padding: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: cat.color, boxShadow: `0 0 6px ${cat.color}88`, flexShrink: 0 }} />
                <span style={{ fontWeight: 700, fontSize: 15, flex: 1, color: "#e8edf5" }}>{cat.name}</span>
                <span style={{ fontSize: 11, color: sc[status], fontWeight: 700, background: `${sc[status]}18`, borderRadius: 6, padding: "3px 9px" }}>
                  {status === "over" ? "Over" : status === "near" ? "Almost" : status === "good" ? "On track" : "No goal"}
                </span>
              </div>

              {/* Horizontal progress with percentage */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <div style={{ flex: 1 }}>
                  <ProgressBar value={spent} max={goal || 1} color={cat.color} />
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, color: sc[status], minWidth: 36, textAlign: "right" }}>{Math.round(pct)}%</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "#6b7fa3" }}>Spent <span style={{ color: "#e8edf5", fontWeight: 600 }}>{fmt(spent)}</span></span>
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontSize: 12, color: "#6b7fa3" }}>Goal: </span>
                  {editing === cat.id ? (
                    <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      <input autoFocus type="number" inputMode="decimal" value={goalInput} onChange={e => setGoalInput(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") { updateCategory(cat.id, { goal: parseFloat(goalInput)||0 }); setEditing(null); } if (e.key === "Escape") setEditing(null); }}
                        style={{ width: 90, background: "#1a2340", border: "1px solid #4f7cf7", borderRadius: 8, color: "#e8edf5", padding: "6px 10px", fontSize: 14, outline: "none" }} />
                      <button onClick={() => { updateCategory(cat.id, { goal: parseFloat(goalInput)||0 }); setEditing(null); }} style={{ background: "none", border: "none", color: "#6ee7a0", cursor: "pointer", padding: 6, minWidth: 36, minHeight: 36, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={16} /></button>
                    </span>
                  ) : (
                    <button onClick={() => { setEditing(cat.id); setGoalInput(cat.goal||0); }} style={{ background: "none", border: "none", color: "#4f7cf7", cursor: "pointer", fontWeight: 700, fontSize: 14, padding: "4px 2px", minHeight: 36, fontFamily: "DM Sans" }}>
                      {fmt(goal)} ✎
                    </button>
                  )}
                </div>
              </div>
              {goal > 0 && (
                <div style={{ fontSize: 12, color: "#6b7fa3", marginTop: 6, textAlign: "right" }}>
                  {spent > goal ? `${fmt(spent-goal)} over target` : `${fmt(goal-spent)} remaining`}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// REPORTS TAB
// ════════════════════════════════════════════════════════════════════════════
function ReportsTab({ data, filterMonth, setFilterMonth, spentByCat, effectiveEnvelopes }) {
  const totalSpent = Object.values(spentByCat).reduce((s, v) => s + v, 0);
  const monthHistory = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setMonth(d.getMonth() - (5-i));
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
    const spent = data.transactions.filter(t=>t.date.startsWith(key)).reduce((s,t)=>s+t.amount,0);
    return { key, label: MONTHS[d.getMonth()], spent };
  });
  const maxSpent = Math.max(...monthHistory.map(m=>m.spent), 1);

  return (
    <div style={{ animation: "fadeIn .2s ease" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#e8edf5" }}>Reports</h2>
        <MonthPicker value={filterMonth} onChange={setFilterMonth} />
      </div>

      {/* Summary pills */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 16 }}>
        {[
          { label: "Income", value: fmt(data.monthlyIncome||0), color: "#6ee7a0" },
          { label: "Spent", value: fmt(totalSpent), color: "#f87171" },
          { label: "Saved", value: fmt((data.monthlyIncome||0)-totalSpent), color: "#4f7cf7" },
        ].map(c => (
          <div key={c.label} style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 14, padding: "14px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#6b7fa3", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 4 }}>{c.label}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: c.color }}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* 6-month bar chart */}
      <div style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 16, padding: "16px", marginBottom: 16 }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, marginBottom: 16, color: "#c5cfe8" }}>6-Month Trend</h3>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 120, paddingBottom: 24, position: "relative" }}>
          {[0,0.5,1].map(f => <div key={f} style={{ position: "absolute", left: 0, right: 0, bottom: 24+f*96, borderTop: "1px dashed #1e2d50", pointerEvents: "none" }} />)}
          {monthHistory.map(m => {
            const h = (m.spent/maxSpent)*96; const isCur = m.key === filterMonth;
            return (
              <div key={m.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div title={fmtFull(m.spent)} style={{ width: "70%", height: h || 2, borderRadius: "4px 4px 0 0", background: isCur ? "linear-gradient(180deg,#4f7cf7,#7c3aed)" : "#2a3654", alignSelf: "flex-end", transition: "height .4s ease", boxShadow: isCur ? "0 0 10px #4f7cf744" : "none" }} />
                <span style={{ fontSize: 10, color: isCur ? "#4f7cf7" : "#6b7fa3", fontWeight: isCur ? 700 : 400 }}>{m.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Category breakdown */}
      <div style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 16, padding: "16px", marginBottom: 16 }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, marginBottom: 14, color: "#c5cfe8" }}>By Category</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {data.categories.filter(c=>(spentByCat[c.id]||0)>0).sort((a,b)=>(spentByCat[b.id]||0)-(spentByCat[a.id]||0)).map(cat => {
            const spent = spentByCat[cat.id]||0; const pct = totalSpent > 0 ? (spent/totalSpent)*100 : 0;
            return (
              <div key={cat.id}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#c5cfe8", display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: cat.color, display: "inline-block" }} />{cat.name}
                  </span>
                  <span style={{ color: cat.color, fontWeight: 600 }}>{fmt(spent)} <span style={{ color: "#6b7fa3", fontWeight: 400 }}>({pct.toFixed(0)}%)</span></span>
                </div>
                <div style={{ background: "#1e2535", borderRadius: 4, height: 6 }}><div style={{ width: `${pct}%`, height: "100%", borderRadius: 4, background: cat.color }} /></div>
              </div>
            );
          })}
          {totalSpent === 0 && <p style={{ color: "#6b7fa3", fontSize: 13, textAlign: "center", padding: "12px 0" }}>No spending recorded</p>}
        </div>
      </div>

      {/* Budget vs actual */}
      <div style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 16, padding: "16px" }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, marginBottom: 4, color: "#c5cfe8" }}>Budget vs. Actual</h3>
        <p style={{ fontSize: 11, color: "#6b7fa3", marginBottom: 14 }}>Incl. carry-over</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {data.categories.map(cat => {
            const spent = spentByCat[cat.id]||0; const env = effectiveEnvelopes[cat.id]||0; const max = Math.max(env, spent, 1);
            return (
              <div key={cat.id}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: "#c5cfe8", display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: cat.color, display: "inline-block" }} />{cat.name}
                  </span>
                  <span style={{ fontSize: 12 }}><span style={{ color: "#6b7fa3" }}>{fmt(spent)}</span><span style={{ color: "#2a3654" }}> / </span><span style={{ color: "#c5cfe8" }}>{fmt(env)}</span></span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <div style={{ background: "#1e2535", borderRadius: 3, height: 5 }}><div style={{ width: `${(env/max)*100}%`, height: "100%", borderRadius: 3, background: "#4f7cf766" }} /></div>
                  <div style={{ background: "#1e2535", borderRadius: 3, height: 5 }}><div style={{ width: `${Math.min((spent/max)*100,100)}%`, height: "100%", borderRadius: 3, background: spent > env ? "#ef4444" : cat.color }} /></div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 14, fontSize: 11, color: "#6b7fa3" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 20, height: 4, borderRadius: 2, background: "#4f7cf766", display: "inline-block" }} /> Budgeted</span>
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 20, height: 4, borderRadius: 2, background: "#7EC8A4", display: "inline-block" }} /> Actual</span>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// NET WORTH TAB
// ════════════════════════════════════════════════════════════════════════════
function NetWorthTab({ data, updateAccount, deleteAccount, saveNetWorthSnapshot, setModal }) {
  const accounts = data.accounts || [];
  const history = data.netWorthHistory || [];
  const assets = accounts.filter(a=>a.type==="asset");
  const liabilities = accounts.filter(a=>a.type==="liability");
  const tA = assets.reduce((s,a)=>s+(a.balance||0),0);
  const tL = liabilities.reduce((s,a)=>s+(a.balance||0),0);
  const nw = tA - tL;
  const latH = history[history.length-1];
  const prevH = history[history.length-2];
  const chg = latH && prevH ? latH.netWorth - prevH.netWorth : null;
  const maxAbsNW = Math.max(...history.map(h=>Math.abs(h.netWorth)), Math.abs(nw), 1);
  const chartH = 120;
  const [editingId, setEditingId] = useState(null);
  const [balInput, setBalInput] = useState("");
  const commit = (acc) => { const v = parseFloat(balInput); if (!isNaN(v)) updateAccount(acc.id, { balance: Math.max(0,v) }); setEditingId(null); };

  return (
    <div style={{ animation: "fadeIn .2s ease" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#e8edf5" }}>Net Worth</h2>
        <Btn onClick={saveNetWorthSnapshot} variant="success" style={{ padding: "10px 14px", fontSize: 13, minHeight: 44 }}>
          <Icon name="check" size={16} /> Snapshot
        </Btn>
      </div>

      {/* Hero */}
      <div style={{ background: "linear-gradient(135deg,#141b2d,#1a2340)", border: "1px solid #2a3654", borderRadius: 20, padding: "24px 20px", marginBottom: 16, textAlign: "center", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse at 50% 0%, ${nw>=0?"#4f7cf722":"#ef444422"}, transparent 70%)`, pointerEvents: "none" }} />
        <div style={{ fontSize: 12, color: "#6b7fa3", textTransform: "uppercase", letterSpacing: ".1em", marginBottom: 6 }}>Total Net Worth</div>
        <div style={{ fontSize: 40, fontWeight: 700, fontFamily: "'Playfair Display', serif", color: nw>=0?"#6ee7a0":"#f87171", marginBottom: 6, letterSpacing: "-.02em" }}>{fmt(nw)}</div>
        {chg !== null && <div style={{ fontSize: 13, color: chg>=0?"#6ee7a0":"#f87171" }}>{chg>=0?"▲":"▼"} {fmt(Math.abs(chg))} vs last</div>}
        <div style={{ display: "flex", justifyContent: "center", gap: 32, marginTop: 16 }}>
          <div><div style={{ fontSize: 10, color: "#6b7fa3", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 3 }}>Assets</div><div style={{ fontSize: 18, fontWeight: 700, color: "#6ee7a0" }}>{fmt(tA)}</div></div>
          <div style={{ width: 1, background: "#2a3654" }} />
          <div><div style={{ fontSize: 10, color: "#6b7fa3", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 3 }}>Liabilities</div><div style={{ fontSize: 18, fontWeight: 700, color: "#f87171" }}>{fmt(tL)}</div></div>
        </div>
      </div>

      {/* Accounts */}
      {[{ label: "Assets", items: assets, color: "#6ee7a0", total: tA }, { label: "Liabilities", items: liabilities, color: "#f87171", total: tL }].map(group => (
        <div key={group.label} style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 16, padding: "16px", marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: group.color }}>{group.label}</h3>
            <span style={{ fontWeight: 700, color: group.color }}>{fmt(group.total)}</span>
          </div>
          {group.items.length === 0 && <p style={{ color: "#6b7fa3", fontSize: 13, textAlign: "center", padding: "8px 0" }}>None added</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {group.items.map(acc => (
              <div key={acc.id} style={{ background: "#1a2340", borderRadius: 12, border: "1px solid #2a3654", padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: acc.color, boxShadow: `0 0 6px ${acc.color}88`, flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: 14, color: "#c5cfe8" }}>{acc.name}</span>
                {editingId === acc.id ? (
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input autoFocus type="number" inputMode="decimal" value={balInput} onChange={e => setBalInput(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") commit(acc); if (e.key === "Escape") setEditingId(null); }}
                      style={{ width: 110, background: "#0c1120", border: "1px solid #4f7cf7", borderRadius: 8, color: "#e8edf5", padding: "8px 10px", fontSize: 15, outline: "none", textAlign: "right" }} />
                    <button onClick={() => commit(acc)} style={{ background: "none", border: "none", color: "#6ee7a0", cursor: "pointer", padding: 8, minWidth: 36, minHeight: 36, display: "flex", alignItems: "center" }}><Icon name="check" size={16} /></button>
                    <button onClick={() => setEditingId(null)} style={{ background: "none", border: "none", color: "#6b7fa3", cursor: "pointer", padding: 8, minWidth: 36, minHeight: 36, display: "flex", alignItems: "center" }}><Icon name="x" size={16} /></button>
                  </div>
                ) : (
                  <button onClick={() => { setEditingId(acc.id); setBalInput(acc.balance||0); }} style={{ background: "none", border: "1px solid #2a3654", borderRadius: 8, color: acc.type==="asset"?"#6ee7a0":"#f87171", cursor: "pointer", padding: "7px 12px", fontSize: 14, fontWeight: 700, minHeight: 44, minWidth: 80, textAlign: "right" }}>
                    {fmt(acc.balance||0)}
                  </button>
                )}
                <button onClick={() => setModal({ type: "editAccount", payload: acc })} style={{ background: "none", border: "none", color: "#6b7fa3", cursor: "pointer", padding: 8, minWidth: 36, minHeight: 36, display: "flex", alignItems: "center" }}><Icon name="edit" size={15} /></button>
                <button onClick={() => deleteAccount(acc.id)} style={{ background: "none", border: "none", color: "#6b7fa3", cursor: "pointer", padding: 8, minWidth: 36, minHeight: 36, display: "flex", alignItems: "center" }}><Icon name="trash" size={15} /></button>
              </div>
            ))}
          </div>
          <button onClick={() => setModal({ type: "addAccount" })} style={{ width: "100%", background: "none", border: "1px dashed #2a3654", borderRadius: 10, color: "#6b7fa3", cursor: "pointer", padding: "11px", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10, minHeight: 44 }}>
            <Icon name="plus" size={14} /> Add account
          </button>
        </div>
      ))}

      {/* History chart */}
      <div style={{ background: "#141b2d", border: "1px solid #1e2d50", borderRadius: 16, padding: "16px" }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, marginBottom: 16, color: "#c5cfe8" }}>History</h3>
        {history.length < 2 ? (
          <div style={{ textAlign: "center", padding: "20px 0", color: "#6b7fa3" }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>📸</div>
            <p style={{ fontSize: 14 }}>Save a snapshot each month to track trends</p>
          </div>
        ) : (
          <>
            <div style={{ position: "relative", height: chartH + 32 }}>
              {[-1,-0.5,0,0.5,1].map(f => <div key={f} style={{ position: "absolute", left: 0, right: 0, top: chartH/2-f*(chartH/2-8), borderTop: f===0?"1px solid #4f7cf744":"1px dashed #1e2d50", pointerEvents: "none" }} />)}
              <div style={{ display: "flex", gap: 6, height: chartH, position: "absolute", left: 0, right: 0, top: 0 }}>
                {history.map(h => {
                  const bH = Math.abs(h.netWorth)/maxAbsNW*(chartH/2-10); const pos = h.netWorth>=0;
                  return (
                    <div key={h.month} title={`${monthLabel(h.month)}: ${fmtFull(h.netWorth)}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", height: chartH, justifyContent: "center", position: "relative" }}>
                      {pos
                        ? <div style={{ position: "absolute", bottom: chartH/2, width: "65%", height: bH, borderRadius: "4px 4px 0 0", background: "linear-gradient(180deg,#6ee7a0,#10b981)", boxShadow: "0 0 6px #6ee7a044" }} />
                        : <div style={{ position: "absolute", top: chartH/2, width: "65%", height: bH, borderRadius: "0 0 4px 4px", background: "linear-gradient(180deg,#ef4444,#b91c1c)", boxShadow: "0 0 6px #ef444444" }} />
                      }
                    </div>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 6, position: "absolute", bottom: 0, left: 0, right: 0 }}>
                {history.map(h => <div key={h.month} style={{ flex: 1, textAlign: "center", fontSize: 9, color: "#6b7fa3" }}>{monthLabel(h.month).replace(/ 20\d\d/,"")}</div>)}
              </div>
            </div>

            {/* Table */}
            <div style={{ marginTop: 16, borderTop: "1px solid #1e2d50", paddingTop: 12 }}>
              {[...history].reverse().map(h => (
                <div key={h.month} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, fontSize: 13, padding: "8px 0", borderBottom: "1px solid #1a2340" }}>
                  <span style={{ color: "#8899bb", fontSize: 12 }}>{monthLabel(h.month)}</span>
                  <span style={{ textAlign: "right", color: "#6ee7a0", fontSize: 12 }}>{fmt(h.assets||0)}</span>
                  <span style={{ textAlign: "right", color: h.netWorth>=0?"#6ee7a0":"#f87171", fontWeight: 700 }}>{fmt(h.netWorth)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// MODALS
// ════════════════════════════════════════════════════════════════════════════
function IncomeModal({ income, onSave, onClose }) {
  const [val, setVal] = useState(income||"");
  return (
    <Modal title="Monthly Income" onClose={onClose}>
      <Input label="Amount (SEK)" type="number" inputMode="decimal" value={val} onChange={e=>setVal(e.target.value)} placeholder="e.g. 35 000" />
      <div style={{ display: "flex", gap: 10, paddingBottom: 8 }}>
        <Btn variant="ghost" onClick={onClose} fullWidth>Cancel</Btn>
        <Btn onClick={() => onSave(parseFloat(val)||0)} fullWidth>Save</Btn>
      </div>
    </Modal>
  );
}

const COLORS = ["#6C9A8B","#E8A87C","#85A3D6","#C3A6D9","#F4C95D","#7EC8A4","#E88080","#80B4E8","#E8D080","#A0D6B4","#D4A5C9","#F08080"];

function ColorPicker({ value, onChange }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", color: "#8899bb", fontSize: 12, marginBottom: 8, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>Color</label>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {COLORS.map(c => (
          <button key={c} onClick={() => onChange(c)} style={{ width: 36, height: 36, borderRadius: "50%", background: c, border: value===c?"3px solid #fff":"3px solid transparent", cursor: "pointer", boxShadow: value===c?`0 0 0 2px ${c}`:undefined, transition: "all .15s", minWidth: 36, minHeight: 36 }} />
        ))}
      </div>
    </div>
  );
}

function AddCategoryModal({ onSave, onClose }) {
  const [name, setName] = useState(""); const [color, setColor] = useState(COLORS[0]); const [envelope, setEnvelope] = useState(""); const [goal, setGoal] = useState(""); const [carryOver, setCarryOver] = useState(true);
  return (
    <Modal title="Add Category" onClose={onClose}>
      <Input label="Name" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Dining Out" />
      <ColorPicker value={color} onChange={setColor} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Input label="Envelope (SEK)" type="number" inputMode="decimal" value={envelope} onChange={e=>setEnvelope(e.target.value)} placeholder="0" />
        <Input label="Goal (SEK)" type="number" inputMode="decimal" value={goal} onChange={e=>setGoal(e.target.value)} placeholder="0" />
      </div>
      <div style={{ background: "#1a2340", borderRadius: 12, padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 14, color: "#c5cfe8", fontWeight: 600 }}>Roll over leftover</div>
          <div style={{ fontSize: 12, color: "#6b7fa3", marginTop: 2 }}>Carry unspent to next month</div>
        </div>
        <Toggle value={carryOver} onChange={setCarryOver} />
      </div>
      <div style={{ display: "flex", gap: 10, paddingBottom: 8 }}>
        <Btn variant="ghost" onClick={onClose} fullWidth>Cancel</Btn>
        <Btn disabled={!name.trim()} onClick={() => onSave({ name:name.trim(), color, envelope:parseFloat(envelope)||0, goal:parseFloat(goal)||0, carryOver })} fullWidth>Add</Btn>
      </div>
    </Modal>
  );
}

function EditCategoryModal({ cat, onSave, onClose }) {
  const [name, setName] = useState(cat.name); const [color, setColor] = useState(cat.color); const [goal, setGoal] = useState(cat.goal||""); const [carryOver, setCarryOver] = useState(!!cat.carryOver);
  return (
    <Modal title="Edit Category" onClose={onClose}>
      <Input label="Name" value={name} onChange={e=>setName(e.target.value)} />
      <ColorPicker value={color} onChange={setColor} />
      <Input label="Goal (SEK)" type="number" inputMode="decimal" value={goal} onChange={e=>setGoal(e.target.value)} placeholder="0" />
      <div style={{ background: "#1a2340", borderRadius: 12, padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 14, color: "#c5cfe8", fontWeight: 600 }}>Roll over leftover</div>
          <div style={{ fontSize: 12, color: "#6b7fa3", marginTop: 2 }}>Carry unspent to next month</div>
        </div>
        <Toggle value={carryOver} onChange={setCarryOver} />
      </div>
      <div style={{ display: "flex", gap: 10, paddingBottom: 8 }}>
        <Btn variant="ghost" onClick={onClose} fullWidth>Cancel</Btn>
        <Btn onClick={() => onSave({ name:name.trim(), color, goal:parseFloat(goal)||0, carryOver })} fullWidth>Save</Btn>
      </div>
    </Modal>
  );
}

function AddTransactionModal({ categories, onSave, onClose }) {
  const [payee, setPayee] = useState(""); const [amount, setAmount] = useState(""); const [categoryId, setCategoryId] = useState(categories[0]?.id||""); const [date, setDate] = useState(today()); const [memo, setMemo] = useState("");
  return (
    <Modal title="Add Transaction" onClose={onClose}>
      <Input label="Amount (SEK)" type="number" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0" style={{ fontSize: 28, fontWeight: 700, textAlign: "center" }} />
      <Input label="Payee" value={payee} onChange={e=>setPayee(e.target.value)} placeholder="e.g. ICA Maxi" />
      <Select label="Category" value={categoryId} onChange={e=>setCategoryId(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select>
      <Input label="Date" type="date" value={date} onChange={e=>setDate(e.target.value)} />
      <Input label="Memo (optional)" value={memo} onChange={e=>setMemo(e.target.value)} placeholder="Notes..." />
      <div style={{ display: "flex", gap: 10, paddingBottom: 8 }}>
        <Btn variant="ghost" onClick={onClose} fullWidth>Cancel</Btn>
        <Btn disabled={!amount||parseFloat(amount)<=0} onClick={()=>onSave({ payee, amount:parseFloat(amount), categoryId, date, memo })} fullWidth>Add</Btn>
      </div>
    </Modal>
  );
}

function MoveEnvelopeModal({ categories, from, onSave, onClose }) {
  const [toId, setToId] = useState(categories.filter(c=>c.id!==from.id)[0]?.id||""); const [amount, setAmount] = useState("");
  const others = categories.filter(c=>c.id!==from.id);
  return (
    <Modal title={`Move from ${from.name}`} onClose={onClose}>
      <div style={{ background: "#1a2340", borderRadius: 12, padding: "12px 16px", marginBottom: 16, fontSize: 14, color: "#8899bb" }}>Available: <span style={{ color: "#e8edf5", fontWeight: 700 }}>{fmtFull(from.envelope||0)}</span></div>
      <Input label="Amount (SEK)" type="number" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0" />
      <Select label="Move to" value={toId} onChange={e=>setToId(e.target.value)}>{others.map(c=><option key={c.id} value={c.id}>{c.name} ({fmt(c.envelope||0)})</option>)}</Select>
      <div style={{ display: "flex", gap: 10, paddingBottom: 8 }}>
        <Btn variant="ghost" onClick={onClose} fullWidth>Cancel</Btn>
        <Btn disabled={!amount||parseFloat(amount)<=0||parseFloat(amount)>(from.envelope||0)} onClick={()=>onSave(toId,parseFloat(amount))} fullWidth>Move</Btn>
      </div>
    </Modal>
  );
}

const ACC_COLORS = ["#7EC8A4","#85A3D6","#6C9A8B","#F4C95D","#C3A6D9","#E88080","#80B4E8","#E8A87C"];

function AddAccountModal({ onSave, onClose }) {
  const [name, setName] = useState(""); const [type, setType] = useState("asset"); const [balance, setBalance] = useState(""); const [color, setColor] = useState(ACC_COLORS[0]);
  return (
    <Modal title="Add Account" onClose={onClose}>
      <Input label="Account Name" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Swedbank" />
      <Select label="Type" value={type} onChange={e=>setType(e.target.value)}>
        <option value="asset">Asset (savings, cash, investments)</option>
        <option value="liability">Liability (loan, credit card, debt)</option>
      </Select>
      <Input label="Balance (SEK)" type="number" inputMode="decimal" value={balance} onChange={e=>setBalance(e.target.value)} placeholder="0" />
      <div style={{ marginBottom: 16 }}>
        <label style={{ display: "block", color: "#8899bb", fontSize: 12, marginBottom: 8, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>Color</label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{ACC_COLORS.map(c=><button key={c} onClick={()=>setColor(c)} style={{ width: 36, height: 36, borderRadius: "50%", background: c, border: color===c?"3px solid #fff":"3px solid transparent", cursor: "pointer", transition: "all .15s" }} />)}</div>
      </div>
      <div style={{ display: "flex", gap: 10, paddingBottom: 8 }}>
        <Btn variant="ghost" onClick={onClose} fullWidth>Cancel</Btn>
        <Btn disabled={!name.trim()} onClick={()=>onSave({ name:name.trim(), type, balance:parseFloat(balance)||0, color })} fullWidth>Add</Btn>
      </div>
    </Modal>
  );
}

function EditAccountModal({ account, onSave, onClose }) {
  const [name, setName] = useState(account.name); const [type, setType] = useState(account.type); const [balance, setBalance] = useState(account.balance||""); const [color, setColor] = useState(account.color||ACC_COLORS[0]);
  return (
    <Modal title="Edit Account" onClose={onClose}>
      <Input label="Account Name" value={name} onChange={e=>setName(e.target.value)} />
      <Select label="Type" value={type} onChange={e=>setType(e.target.value)}>
        <option value="asset">Asset</option>
        <option value="liability">Liability</option>
      </Select>
      <Input label="Balance (SEK)" type="number" inputMode="decimal" value={balance} onChange={e=>setBalance(e.target.value)} />
      <div style={{ marginBottom: 16 }}>
        <label style={{ display: "block", color: "#8899bb", fontSize: 12, marginBottom: 8, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>Color</label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{ACC_COLORS.map(c=><button key={c} onClick={()=>setColor(c)} style={{ width: 36, height: 36, borderRadius: "50%", background: c, border: color===c?"3px solid #fff":"3px solid transparent", cursor: "pointer", transition: "all .15s" }} />)}</div>
      </div>
      <div style={{ display: "flex", gap: 10, paddingBottom: 8 }}>
        <Btn variant="ghost" onClick={onClose} fullWidth>Cancel</Btn>
        <Btn onClick={()=>onSave({ name:name.trim(), type, balance:parseFloat(balance)||0, color })} fullWidth>Save</Btn>
      </div>
    </Modal>
  );
}
