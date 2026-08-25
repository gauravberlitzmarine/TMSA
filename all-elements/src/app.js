// ============================================================================
// TMSA Preparation — All Elements
// Plain React, no build step. Multiple named documents/responses, each fully
// independent (287 KPIs across 14 elements), stored in this browser's local
// storage. No backend, no external requests.
// ============================================================================

const { useState, useEffect, useMemo, useRef } = React;

const SEED = window.TMSA_AE_DATA;
const STORAGE_KEY = "tmsa_ae_responses_v1";
const SCHEMA_VERSION = 1;

const TONES = {
  rose: { bg: "var(--rose-soft)", fg: "var(--rose)" },
  amber: { bg: "var(--amber-soft)", fg: "var(--amber)" },
  emerald: { bg: "var(--emerald-soft)", fg: "var(--emerald)" },
  blue: { bg: "var(--blue-soft)", fg: "var(--blue)" },
  accent: { bg: "var(--accent-soft)", fg: "var(--accent)" },
  muted: { bg: "var(--border-soft)", fg: "var(--text-muted)" },
};
const COMPLIANCE_OPTIONS = ["", "Yes", "No", "In Progress"];
const COMPLIANCE_TONE = { Yes: "emerald", No: "rose", "In Progress": "amber", "": "muted" };

function clone(x) { return JSON.parse(JSON.stringify(x)); }
function num(v, fb = 0) { const n = Number(v); return Number.isFinite(n) ? n : fb; }
function round1(n) { return Math.round(n * 10) / 10; }
function uid(prefix) { return prefix + "_" + Math.random().toString(36).slice(2, 10); }
function todayISO() { return new Date().toISOString().slice(0, 10); }
function safeFileSlug(s) { return (s || "untitled").replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "untitled"; }
function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function ragTone(pct) { return pct >= 80 ? "emerald" : pct >= 50 ? "amber" : "rose"; }
function ragLabel(pct) { return pct >= 80 ? "GREEN" : pct >= 50 ? "AMBER" : "RED"; }
function kpiSubsection(code) { return code.split(".").slice(0, 2).join("."); }

// ---------------------------------------------------------------------------
// Response CRUD
// ---------------------------------------------------------------------------
function buildEmptyKpiTracking() {
  const tracking = {};
  SEED.elements.forEach((el) => el.kpis.forEach((k) => {
    tracking[k.code] = {
      complianceCode: "", latestEvidenceDate: "", hyperlink: "", parked: false,
      stageDeclaration: !!k.stageDeclaration,
      extRefs: k.extRefs.join("\n"), intRefs: k.intRefs.join("\n"),
    };
  }));
  return tracking;
}
function newResponse(name) {
  return {
    id: uid("doc"), name: name || "New Document",
    companyVessel: "", oilMajor: "", assessmentDate: todayISO(), period: "",
    tmsaReview: "", preparedBy: "", reviewedBy: "", nextReviewDate: "",
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    kpis: buildEmptyKpiTracking(),
  };
}
function loadAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { schemaVersion: SCHEMA_VERSION, activeId: null, responses: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION || !parsed.responses) {
      return { schemaVersion: SCHEMA_VERSION, activeId: null, responses: {} };
    }
    return parsed;
  } catch (e) {
    console.error("Failed to load saved responses, starting fresh.", e);
    return { schemaVersion: SCHEMA_VERSION, activeId: null, responses: {} };
  }
}

function computeMetrics(resp) {
  let yes = 0, no = 0, inProgress = 0, notAssessed = 0, parked = 0, stageDeclared = 0, notDeclared = 0, total = 0;
  const byElement = {};
  SEED.elements.forEach((el) => {
    const e = { elementNo: el.elementNo, elementName: el.elementName, total: 0, yes: 0, no: 0, inProgress: 0, notAssessed: 0, parked: 0, stageDeclared: 0, notDeclared: 0 };
    el.kpis.forEach((k) => {
      const t = resp.kpis[k.code] || {};
      total++; e.total++;
      if (t.parked) { parked++; e.parked++; }
      if (t.stageDeclaration) { stageDeclared++; e.stageDeclared++; } else { notDeclared++; e.notDeclared++; }
      if (t.complianceCode === "Yes") { yes++; e.yes++; }
      else if (t.complianceCode === "No") { no++; e.no++; }
      else if (t.complianceCode === "In Progress") { inProgress++; e.inProgress++; }
      else { notAssessed++; e.notAssessed++; }
    });
    byElement[el.elementNo] = e;
  });
  const compliancePct = total ? (yes / total) * 100 : 0;
  const elementBreakdown = Object.values(byElement).sort((a, b) => a.elementNo - b.elementNo).map((e) => ({
    ...e, stageDeclPct: e.total ? (e.stageDeclared / e.total) * 100 : 0, compliancePct: e.total ? (e.yes / e.total) * 100 : 0,
  }));
  return { total, yes, no, inProgress, notAssessed, parked, stageDeclared, notDeclared, stageDeclPct: total ? (stageDeclared / total) * 100 : 0, compliancePct, elementBreakdown };
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------
function Icon({ name, size = 16, className = "", style = {} }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", className, style };
  switch (name) {
    case "dashboard": return <svg {...p}><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>;
    case "layers": return <svg {...p}><path d="M12 3l9 5-9 5-9-5 9-5Z"/><path d="M3 13l9 5 9-5"/></svg>;
    case "download": return <svg {...p}><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17"/></svg>;
    case "upload": return <svg {...p}><path d="M12 21V9m0 0l-4 4m4-4l4 4"/><path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17"/></svg>;
    case "search": return <svg {...p}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>;
    case "x": return <svg {...p}><path d="M18 6L6 18M6 6l12 12"/></svg>;
    case "plus": return <svg {...p}><path d="M12 5v14M5 12h14"/></svg>;
    case "trash": return <svg {...p}><path d="M4 7h16M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7m2 0v13a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 20V7h10Z"/></svg>;
    case "menu": return <svg {...p}><path d="M4 6h16M4 12h16M4 18h16"/></svg>;
    case "check": return <svg {...p}><path d="M20 6L9 17l-5-5"/></svg>;
    case "sun": return <svg {...p}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>;
    case "moon": return <svg {...p}><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/></svg>;
    case "externalLink": return <svg {...p}><path d="M14 4h6v6M20 4L10 14M18 13v6.5A1.5 1.5 0 0 1 16.5 21h-11A1.5 1.5 0 0 1 4 19.5v-11A1.5 1.5 0 0 1 5.5 7H12"/></svg>;
    case "list": return <svg {...p}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>;
    case "chevronDown": return <svg {...p}><path d="M6 9l6 6 6-6"/></svg>;
    case "chevronRight": return <svg {...p}><path d="M9 6l6 6-6 6"/></svg>;
    default: return null;
  }
}

// ---------------------------------------------------------------------------
// Shared UI
// ---------------------------------------------------------------------------
function Badge({ text, tone = "muted" }) { const t = TONES[tone] || TONES.muted; return <span className="badge" style={{ background: t.bg, color: t.fg }}>{text}</span>; }
function StatCard({ label, value, tone = "accent" }) {
  const t = TONES[tone] || TONES.accent;
  return (
    <div className="panel p-4 flex flex-col gap-1.5 min-w-0">
      <span className="text-[11px] uppercase tracking-wide font-display font-semibold" style={{ color: "var(--text-muted)" }}>{label}</span>
      <div className="font-display font-bold text-2xl truncate" style={{ color: t.fg }}>{value}</div>
    </div>
  );
}
function TextField({ value, onChange, placeholder = "" }) { return <input type="text" className="cell-input" value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />; }
function DateField({ value, onChange }) { return <input type="date" className="cell-input font-mono" value={value || ""} onChange={(e) => onChange(e.target.value)} />; }
function Field({ label, children }) { return <label className="block"><div className="text-[11px] uppercase tracking-wide font-display font-semibold mb-1" style={{ color: "var(--text-muted)" }}>{label}</div>{children}</label>; }
function EmptyState({ title, sub }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 gap-2">
      <div style={{ color: "var(--text-muted)" }}><Icon name="search" size={26} /></div>
      <div className="font-display font-semibold" style={{ color: "var(--text-secondary)" }}>{title}</div>
      {sub && <div className="text-xs max-w-sm" style={{ color: "var(--text-muted)" }}>{sub}</div>}
    </div>
  );
}
function ToastStack({ toasts }) {
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 items-end">
      {toasts.map((t) => (
        <div key={t.id} className="fade-in panel px-4 py-2.5 text-sm flex items-center gap-2 shadow-lg" style={{ borderColor: TONES[t.tone || "accent"].fg }}>
          <span style={{ color: TONES[t.tone || "accent"].fg }}><Icon name={t.tone === "rose" ? "x" : "check"} size={14} /></span>{t.msg}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI card — tabbed (Guidance / References / Tracking), all fields editable
// and stored per response (nothing shared globally in this simplified tool).
// ---------------------------------------------------------------------------
const KPI_TABS = ["Guidance", "References", "Tracking"];

function KpiCard({ kpi, tracking, onChange }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("Guidance");
  const t = tracking || { complianceCode: "", latestEvidenceDate: "", hyperlink: "", parked: false, stageDeclaration: false, extRefs: "", intRefs: "" };
  const set = (field) => (val) => onChange(kpi.code, { ...t, [field]: val });
  return (
    <div className="panel overflow-hidden">
      <div className="flex items-start gap-3 p-3 cursor-pointer" onClick={() => setOpen((o) => !o)}>
        <span style={{ color: "var(--text-muted)", marginTop: 2 }}><Icon name={open ? "chevronDown" : "chevronRight"} size={15} /></span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs" style={{ color: "var(--accent)" }}>{kpi.code}</span>
            {t.complianceCode && <Badge text={t.complianceCode} tone={COMPLIANCE_TONE[t.complianceCode]} />}
            {t.stageDeclaration && <Badge text="Stage Declared" tone="blue" />}
            {t.parked && <Badge text="Parked" tone="muted" />}
          </div>
          <div className={"text-sm mt-0.5" + (open ? "" : " truncate-2")}>{kpi.coreQuestion}</div>
        </div>
      </div>
      {open && (
        <div className="px-3 pb-4 pt-1" style={{ borderTop: "1px solid var(--border-soft)" }}>
          <div className="flex gap-1 mt-3 mb-3">
            {KPI_TABS.map((tb) => (
              <button key={tb} onClick={() => setTab(tb)} className="text-xs px-2.5 py-1 rounded-md font-medium" style={tab === tb ? { background: "var(--accent-soft)", color: "var(--accent)" } : { color: "var(--text-muted)" }}>{tb}</button>
            ))}
          </div>
          {tab === "Guidance" && (
            <div className="flex flex-col gap-3">
              {kpi.guidance.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide font-display font-semibold mb-1.5" style={{ color: "var(--text-muted)" }}>Best Practice Guidance</div>
                  <ul className="flex flex-col gap-1">{kpi.guidance.map((g, i) => <li key={i} className="text-xs flex gap-2" style={{ color: "var(--text-secondary)" }}><span style={{ color: "var(--accent)" }}>·</span><span>{g}</span></li>)}</ul>
                </div>
              )}
              {kpi.evidence.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide font-display font-semibold mb-1.5" style={{ color: "var(--text-muted)" }}>Suggested Evidence</div>
                  <ul className="flex flex-col gap-1">{kpi.evidence.map((g, i) => <li key={i} className="text-xs flex gap-2" style={{ color: "var(--text-secondary)" }}><span style={{ color: "var(--blue)" }}>·</span><span>{g}</span></li>)}</ul>
                </div>
              )}
            </div>
          )}
          {tab === "References" && (
            <div className="flex flex-col gap-3">
              <Field label="External References"><textarea className="cell-input w-full resize-y" rows={3} style={{ border: "1px solid var(--border)" }} value={t.extRefs} onChange={(e) => set("extRefs")(e.target.value)} placeholder="One reference per line" /></Field>
              <Field label="Internal References"><textarea className="cell-input w-full resize-y" rows={3} style={{ border: "1px solid var(--border)" }} value={t.intRefs} onChange={(e) => set("intRefs")(e.target.value)} placeholder="One reference per line" /></Field>
            </div>
          )}
          {tab === "Tracking" && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Compliance Code">
                  <select className="cell-select" value={t.complianceCode} onChange={(e) => set("complianceCode")(e.target.value)}>
                    <option value="">— Not assessed —</option><option value="Yes">Yes</option><option value="No">No</option><option value="In Progress">In Progress</option>
                  </select>
                </Field>
                <Field label="Latest Evidence Date"><DateField value={t.latestEvidenceDate} onChange={set("latestEvidenceDate")} /></Field>
              </div>
              <Field label="Hyperlink / Evidence Reference"><TextField value={t.hyperlink} onChange={set("hyperlink")} placeholder="Link or file reference" /></Field>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: "var(--text-secondary)" }}><input type="checkbox" checked={!!t.parked} onChange={(e) => set("parked")(e.target.checked)} /> Parked</label>
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: "var(--text-secondary)" }}><input type="checkbox" checked={!!t.stageDeclaration} onChange={(e) => set("stageDeclaration")(e.target.checked)} /> Stage Declaration</label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------
function DashboardView({ resp, onJumpToElement }) {
  const m = useMemo(() => computeMetrics(resp), [resp]);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display font-bold text-xl">Dashboard</h1>
        <p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>Compliance overview for <span className="font-semibold" style={{ color: "var(--accent)" }}>{resp.name}</span></p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Total KPIs" value={m.total} tone="blue" />
        <StatCard label="Stage Declared" value={m.stageDeclared + " (" + round1(m.stageDeclPct) + "%)"} tone="accent" />
        <StatCard label="Compliant (Yes)" value={m.yes} tone="emerald" />
        <StatCard label="In Progress" value={m.inProgress} tone="amber" />
        <StatCard label="Not Assessed" value={m.notAssessed} tone="muted" />
        <StatCard label="% Compliance" value={round1(m.compliancePct) + "%"} tone={ragTone(m.compliancePct)} />
      </div>
      <div className="panel p-5">
        <div className="font-display font-semibold text-sm mb-3">Document Info</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Company / Vessel Name"><TextField value={resp.companyVessel} onChange={(v) => onJumpToElement.updateHeader("companyVessel", v)} /></Field>
          <Field label="Oil Major"><TextField value={resp.oilMajor} onChange={(v) => onJumpToElement.updateHeader("oilMajor", v)} /></Field>
          <Field label="Reviewed By"><TextField value={resp.reviewedBy} onChange={(v) => onJumpToElement.updateHeader("reviewedBy", v)} /></Field>
          <Field label="Period"><TextField value={resp.period} onChange={(v) => onJumpToElement.updateHeader("period", v)} placeholder="e.g. Annual" /></Field>
          <Field label="TMSA / TMSA Review"><TextField value={resp.tmsaReview} onChange={(v) => onJumpToElement.updateHeader("tmsaReview", v)} /></Field>
          <Field label="Next Review Date"><DateField value={resp.nextReviewDate} onChange={(v) => onJumpToElement.updateHeader("nextReviewDate", v)} /></Field>
        </div>
      </div>
      <div className="panel p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="font-display font-semibold text-sm">Stage Declaration &amp; Compliance — by Element</div>
          <Badge text={ragLabel(m.compliancePct)} tone={ragTone(m.compliancePct)} />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>El.</th><th>Element</th><th>Total</th><th>Stage Decl.</th><th>Decl. %</th><th>Yes</th><th>No</th><th>In Prog.</th><th>Not Assessed</th><th>Parked</th><th>Compliance</th></tr></thead>
            <tbody>
              {m.elementBreakdown.map((e) => (
                <tr key={e.elementNo} className="cursor-pointer" onClick={() => onJumpToElement(e.elementNo)}>
                  <td className="font-mono" style={{ color: "var(--text-muted)" }}>E{e.elementNo}</td>
                  <td className="max-w-[280px]">{e.elementName}</td>
                  <td className="font-mono">{e.total}</td>
                  <td className="font-mono">{e.stageDeclared}</td>
                  <td className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>{round1(e.stageDeclPct)}%</td>
                  <td className="font-mono" style={{ color: "var(--emerald)" }}>{e.yes}</td>
                  <td className="font-mono" style={{ color: "var(--rose)" }}>{e.no}</td>
                  <td className="font-mono" style={{ color: "var(--amber)" }}>{e.inProgress}</td>
                  <td className="font-mono" style={{ color: "var(--text-muted)" }}>{e.notAssessed}</td>
                  <td className="font-mono" style={{ color: "var(--text-muted)" }}>{e.parked}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-20 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--border-soft)" }}>
                        <div className="h-full rounded-full" style={{ width: Math.min(100, e.compliancePct) + "%", background: `var(--${ragTone(e.compliancePct)})` }} />
                      </div>
                      <span className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>{round1(e.compliancePct)}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ElementGuidanceView({ resp, updateKpiTracking, initialElementNo, onConsumeInitialElement }) {
  const [elementNo, setElementNo] = useState(initialElementNo || 1);
  const [search, setSearch] = useState("");
  const [complianceFilter, setComplianceFilter] = useState("All");
  const [hideParked, setHideParked] = useState(false);

  useEffect(() => { if (initialElementNo) { setElementNo(initialElementNo); onConsumeInitialElement(); } }, [initialElementNo]);

  const element = SEED.elements.find((e) => e.elementNo === elementNo);
  const m = useMemo(() => computeMetrics(resp), [resp]);
  const elStats = m.elementBreakdown.find((e) => e.elementNo === elementNo) || { total: 0, yes: 0, no: 0, inProgress: 0, notAssessed: 0 };

  const kpis = useMemo(() => {
    if (!element) return [];
    return element.kpis.filter((k) => {
      const t = resp.kpis[k.code] || {};
      if (hideParked && t.parked) return false;
      if (complianceFilter !== "All") { const want = complianceFilter === "Not assessed" ? "" : complianceFilter; if ((t.complianceCode || "") !== want) return false; }
      if (search) { const q = search.toLowerCase(); if (!`${k.code} ${k.coreQuestion} ${k.guidance.join(" ")}`.toLowerCase().includes(q)) return false; }
      return true;
    });
  }, [element, resp.kpis, search, complianceFilter, hideParked]);

  const grouped = useMemo(() => {
    const g = {};
    kpis.forEach((k) => { const sec = kpiSubsection(k.code); if (!g[sec]) g[sec] = []; g[sec].push(k); });
    return Object.entries(g).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [kpis]);

  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="font-display font-bold text-xl">Element Guidance</h1><p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>287 KPIs across all 14 elements, for <span className="font-semibold" style={{ color: "var(--accent)" }}>{resp.name}</span></p></div>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="panel p-2 flex flex-col gap-1 lg:col-span-1 h-fit">
          {SEED.elements.map((el) => {
            const st = m.elementBreakdown.find((e) => e.elementNo === el.elementNo);
            const pct = st && st.total ? Math.round((st.yes / st.total) * 100) : 0;
            return (
              <div key={el.elementNo} className={"nav-item" + (elementNo === el.elementNo ? " active" : "")} onClick={() => setElementNo(el.elementNo)}>
                <span className="font-mono text-xs shrink-0" style={{ color: "var(--text-muted)" }}>E{el.elementNo}</span>
                <span className="flex-1 truncate">{el.elementName}</span>
                <span className="text-[10px] font-mono shrink-0" style={{ color: "var(--text-muted)" }}>{pct}%</span>
              </div>
            );
          })}
        </div>
        <div className="lg:col-span-3 flex flex-col gap-3">
          <div className="panel p-4">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
              <div>
                <div className="font-display font-semibold text-sm">E{elementNo} · {element?.elementName}</div>
                <div className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{elStats.total} KPIs · {elStats.yes} compliant · {elStats.inProgress} in progress · {elStats.no} non-compliant · {elStats.notAssessed} not assessed</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }}><Icon name="search" size={14} /></span>
                <input className="cell-input pl-8 w-full" style={{ border: "1px solid var(--border)" }} placeholder="Search this element's KPIs…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select className="cell-select" style={{ border: "1px solid var(--border)" }} value={complianceFilter} onChange={(e) => setComplianceFilter(e.target.value)}>
                <option>All</option><option>Yes</option><option>No</option><option>In Progress</option><option>Not assessed</option>
              </select>
              <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none" style={{ color: "var(--text-secondary)" }}><input type="checkbox" checked={hideParked} onChange={(e) => setHideParked(e.target.checked)} /> Hide parked</label>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            {grouped.map(([sec, items]) => (
              <div key={sec} className="flex flex-col gap-2">
                <div className="text-[11px] uppercase tracking-wide font-display font-semibold px-1" style={{ color: "var(--text-muted)" }}>Section {sec}</div>
                <div className="flex flex-col gap-2">{items.map((k) => <KpiCard key={k.code} kpi={k} tracking={resp.kpis[k.code]} onChange={updateKpiTracking} />)}</div>
              </div>
            ))}
            {kpis.length === 0 && <EmptyState title="No KPIs match these filters" sub="Try clearing the search or filter." />}
          </div>
        </div>
      </div>
    </div>
  );
}

function AllResponsesView({ responses, activeId, setActiveId, deleteResponse, setView }) {
  const rows = Object.values(responses).map((r) => ({ r, m: computeMetrics(r) })).sort((a, b) => (b.r.updatedAt || "").localeCompare(a.r.updatedAt || ""));
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="font-display font-bold text-xl">All Responses</h1><p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>{rows.length} saved document{rows.length === 1 ? "" : "s"}</p></div>
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Document Name</th><th>Company / Vessel</th><th>Assessment Date</th><th>Compliance</th><th>Not Assessed</th><th>Last Updated</th><th></th></tr></thead>
            <tbody>
              {rows.map(({ r, m }) => (
                <tr key={r.id}>
                  <td className="font-medium">{r.name}{r.id === activeId && <span className="ml-2"><Badge text="Active" tone="accent" /></span>}</td>
                  <td className="text-xs" style={{ color: "var(--text-secondary)" }}>{r.companyVessel || "—"}</td>
                  <td className="font-mono text-xs">{r.assessmentDate || "—"}</td>
                  <td><Badge text={round1(m.compliancePct) + "%"} tone={ragTone(m.compliancePct)} /></td>
                  <td>{m.notAssessed}</td>
                  <td className="text-xs" style={{ color: "var(--text-muted)" }}>{(r.updatedAt || "").slice(0, 10)}</td>
                  <td className="flex items-center gap-1.5">
                    <button className="text-xs px-2 py-1 rounded-md font-medium" style={{ color: "var(--accent)", border: "1px solid var(--accent-dim)" }} onClick={() => { setActiveId(r.id); setView("dashboard"); }}>Open</button>
                    <button className="p-1.5 rounded-md" style={{ color: "var(--rose)" }} onClick={() => deleteResponse(r.id)} title="Delete"><Icon name="trash" size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState title="No documents yet" sub="Click New Response in the top bar to start one." />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Export helpers
// ---------------------------------------------------------------------------
function exportResponseExcel(resp) {
  const wb = XLSX.utils.book_new();
  const m = computeMetrics(resp);
  const dash = [
    { Field: "Document Name", Value: resp.name }, { Field: "Company / Vessel Name", Value: resp.companyVessel },
    { Field: "Oil Major", Value: resp.oilMajor }, { Field: "Assessment Date", Value: resp.assessmentDate },
    { Field: "Period", Value: resp.period }, { Field: "TMSA / TMSA Review", Value: resp.tmsaReview },
    { Field: "Prepared By", Value: resp.preparedBy }, { Field: "Reviewed By", Value: resp.reviewedBy },
    { Field: "Next Review Date", Value: resp.nextReviewDate }, { Field: "Total KPIs", Value: m.total },
    { Field: "Stage Declared", Value: m.stageDeclared }, { Field: "Compliant (Yes)", Value: m.yes },
    { Field: "% Compliance", Value: round1(m.compliancePct) }, { Field: "RAG Status", Value: ragLabel(m.compliancePct) },
    { Field: "Exported", Value: new Date().toISOString() },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dash), "Dashboard");

  const elementRows = m.elementBreakdown.map((e) => ({
    "Element No.": e.elementNo, "Element Name": e.elementName, "Total KPIs": e.total, "Stage Declared": e.stageDeclared,
    "Not Declared": e.notDeclared, "Stage Decl. %": round1(e.stageDeclPct), "Yes": e.yes, "No": e.no,
    "In Progress": e.inProgress, "Not Assessed": e.notAssessed, "Parked": e.parked, "% Compliance": round1(e.compliancePct), "RAG Status": ragLabel(e.compliancePct),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(elementRows), "Element Summary");

  const kpiRows = [];
  SEED.elements.forEach((el) => el.kpis.forEach((k) => {
    const t = resp.kpis[k.code] || {};
    kpiRows.push({
      "KPI Code": k.code, "Element No.": k.elementNo, "Element": el.elementName, "Core Question": k.coreQuestion,
      "Best Practice Guidance": k.guidance.join(" | "), "Suggested Evidence": k.evidence.join(" | "),
      "External References": t.extRefs || "", "Internal References": t.intRefs || "",
      "Stage Declaration": t.stageDeclaration ? "Yes" : "No", "Compliance Code": t.complianceCode || "",
      "Latest Evidence Date": t.latestEvidenceDate || "", "Hyperlink": t.hyperlink || "", "Parked": t.parked ? "Yes" : "No",
    });
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), "Element Guidance");

  XLSX.writeFile(wb, `TMSA_AllElements_${safeFileSlug(resp.name)}_${resp.assessmentDate || todayISO()}.xlsx`);
}
function exportResponseJSON(resp) {
  const blob = new Blob([JSON.stringify(resp, null, 2)], { type: "application/json" });
  downloadBlob(`TMSA_AllElements_${safeFileSlug(resp.name)}_${resp.assessmentDate || todayISO()}.json`, blob);
}
function exportAllExcel(responses) {
  const wb = XLSX.utils.book_new();
  const summary = Object.values(responses).map((r) => { const m = computeMetrics(r); return { "Document Name": r.name, "Company / Vessel": r.companyVessel, "Assessment Date": r.assessmentDate, "% Compliance": round1(m.compliancePct), "RAG": ragLabel(m.compliancePct), "Stage Declared": m.stageDeclared, "Not Assessed": m.notAssessed, "Last Updated": (r.updatedAt || "").slice(0, 10) }; });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), "All Responses");
  XLSX.writeFile(wb, `TMSA_AllElements_AllResponses_${todayISO()}.xlsx`);
}

// ---------------------------------------------------------------------------
// App shell
// ---------------------------------------------------------------------------
const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", icon: "dashboard" },
  { key: "library", label: "Element Guidance", icon: "layers" },
  { key: "responses", label: "All Responses", icon: "list" },
];

function App() {
  const [store, setStore] = useState(loadAll);
  const [view, setView] = useState("dashboard");
  const [libraryInitialElement, setLibraryInitialElement] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem("tmsa_ae_theme") || "dark");
  const [toasts, setToasts] = useState([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const fileInputJSON = useRef(null);

  useEffect(() => { document.documentElement.classList.toggle("light", theme === "light"); localStorage.setItem("tmsa_ae_theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); }, [store]);

  const addToast = (msg, tone = "accent") => { const id = Math.random().toString(36).slice(2); setToasts((t) => [...t, { id, msg, tone }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200); };

  const activeId = store.activeId;
  const resp = activeId ? store.responses[activeId] : null;
  const touch = (updated) => setStore((s) => ({ ...s, responses: { ...s.responses, [updated.id]: { ...updated, updatedAt: new Date().toISOString() } } }));

  const createResponse = () => {
    const r = newResponse("New Document");
    setStore((s) => ({ ...s, activeId: r.id, responses: { ...s.responses, [r.id]: r } }));
    setView("dashboard");
    addToast("New document created — set its name below", "accent");
  };
  const setActiveId = (id) => setStore((s) => ({ ...s, activeId: id }));
  const deleteResponse = (id) => {
    if (!window.confirm("Delete this document? This cannot be undone.")) return;
    setStore((s) => { const responses = { ...s.responses }; delete responses[id]; const activeId = s.activeId === id ? (Object.keys(responses)[0] || null) : s.activeId; return { ...s, responses, activeId }; });
    addToast("Document deleted", "rose");
  };
  const updateHeader = (field, value) => resp && touch({ ...resp, [field]: value });
  const updateKpiTracking = (code, updated) => resp && touch({ ...resp, kpis: { ...resp.kpis, [code]: updated } });

  const jumpToElementHelper = Object.assign((n) => { setLibraryInitialElement(n); setView("library"); }, { updateHeader });

  const onImportJSON = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.kpis || !parsed.name) throw new Error("Unrecognised file shape");
        const r = { ...parsed, id: uid("doc"), updatedAt: new Date().toISOString() };
        setStore((s) => ({ ...s, activeId: r.id, responses: { ...s.responses, [r.id]: r } }));
        addToast(`Imported "${r.name}"`, "emerald");
      } catch (err) { console.error(err); addToast("Could not read that JSON file", "rose"); }
    };
    reader.readAsText(file); e.target.value = "";
  };

  let content = null;
  if (view === "responses") content = <AllResponsesView responses={store.responses} activeId={activeId} setActiveId={setActiveId} deleteResponse={deleteResponse} setView={setView} />;
  else if (!resp) content = <EmptyState title="No document selected" sub={'Click "New Response" above to start a document, or open one from All Responses.'} />;
  else if (view === "dashboard") content = <DashboardView resp={resp} onJumpToElement={jumpToElementHelper} />;
  else if (view === "library") content = <ElementGuidanceView resp={resp} updateKpiTracking={updateKpiTracking} initialElementNo={libraryInitialElement} onConsumeInitialElement={() => setLibraryInitialElement(null)} />;

  return (
    <div className="min-h-screen flex" style={{ background: "var(--bg)" }}>
      <aside className={"fixed md:static z-40 top-0 left-0 h-full w-64 shrink-0 flex flex-col p-4 transition-transform " + (mobileNavOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0")} style={{ background: "var(--bg-elevated)", borderRight: "1px solid var(--border-soft)" }}>
        <div className="flex items-center gap-2 px-2 mb-1">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "var(--accent-soft)" }}><Icon name="layers" size={17} style={{ color: "var(--accent)" }} /></div>
          <div><div className="font-display font-bold text-sm leading-tight">TMSA Prep</div><div className="text-[10px]" style={{ color: "var(--text-muted)" }}>All Elements</div></div>
          <button className="ml-auto md:hidden" onClick={() => setMobileNavOpen(false)} style={{ color: "var(--text-muted)" }}><Icon name="x" size={18} /></button>
        </div>
        <nav className="flex flex-col gap-1 mt-4">
          {NAV_ITEMS.map((item) => (
            <div key={item.key} className={"nav-item" + (view === item.key ? " active" : "")} onClick={() => { setView(item.key); setMobileNavOpen(false); }}>
              <Icon name={item.icon} size={16} /> {item.label}
            </div>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-2 pt-4" style={{ borderTop: "1px solid var(--border-soft)" }}>
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="nav-item"><Icon name={theme === "dark" ? "sun" : "moon"} size={16} /> {theme === "dark" ? "Light mode" : "Dark mode"}</button>
          <a href="../tanker-operator/" className="nav-item"><Icon name="externalLink" size={16} /> Tanker Operator tool</a>
          <a href="../" className="nav-item"><Icon name="externalLink" size={16} /> Tools home</a>
        </div>
      </aside>
      {mobileNavOpen && <div className="fixed inset-0 bg-black/70 z-30 md:hidden" onClick={() => setMobileNavOpen(false)} />}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="flex flex-col gap-2 px-4 sm:px-6 py-3 sticky top-0 z-20" style={{ background: "var(--bg)", borderBottom: "1px solid var(--border-soft)" }}>
          <div className="flex items-center gap-3">
            <button className="md:hidden" onClick={() => setMobileNavOpen(true)} style={{ color: "var(--text-secondary)" }}><Icon name="menu" size={20} /></button>
            <div className="flex-1" />
            <input ref={fileInputJSON} type="file" accept="application/json" className="hidden" onChange={onImportJSON} />
            <button onClick={createResponse} className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Icon name="plus" size={14} /> New Response</button>
            <button onClick={() => fileInputJSON.current.click()} className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-medium" style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}><Icon name="upload" size={14} /> <span className="hidden sm:inline">Import</span></button>
            {resp && <button onClick={() => { exportResponseJSON(resp); addToast("JSON downloaded", "emerald"); }} className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-medium" style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}><Icon name="download" size={14} /> <span className="hidden sm:inline">JSON</span></button>}
            {resp && <button onClick={() => { exportResponseExcel(resp); addToast("Excel downloaded", "emerald"); }} className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Icon name="download" size={14} /> Excel</button>}
            {Object.keys(store.responses).length > 0 && <button onClick={() => { exportAllExcel(store.responses); addToast("Combined Excel downloaded", "emerald"); }} className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-medium" style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}>All</button>}
          </div>
          {resp && (
            <div className="flex flex-wrap items-center gap-2 pb-1">
              <input className="cell-input font-display font-semibold text-sm" style={{ border: "1px solid var(--border)", minWidth: 220 }} value={resp.name} onChange={(e) => updateHeader("name", e.target.value)} placeholder="Document Name" />
              <DateField value={resp.assessmentDate} onChange={(v) => updateHeader("assessmentDate", v)} />
              <input className="cell-input" style={{ border: "1px solid var(--border)" }} value={resp.preparedBy} onChange={(e) => updateHeader("preparedBy", e.target.value)} placeholder="Prepared by" />
            </div>
          )}
        </header>
        <main className="flex-1 p-4 sm:p-6">{content}</main>
        <footer className="px-6 py-4 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
          Neutral TMSA-style preparation tool · not an official OCIMF checklist · all data stays in this browser
        </footer>
      </div>
      <ToastStack toasts={toasts} />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
