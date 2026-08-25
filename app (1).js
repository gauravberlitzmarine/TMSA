// ============================================================================
// TMSA Preparation — Tanker Operator
// Plain React, no build step (JSX transformed in-browser by Babel standalone).
// Multiple named responses (one per vessel/office), each fully independent,
// stored in this browser's local storage. No backend, no external requests.
// ============================================================================

const { useState, useEffect, useMemo, useRef } = React;

const SEED = window.TMSA_TO_DATA;
const STORAGE_KEY = "tmsa_to_responses_v1";
const SCHEMA_VERSION = 1;

const TONES = {
  rose: { bg: "var(--rose-soft)", fg: "var(--rose)" },
  amber: { bg: "var(--amber-soft)", fg: "var(--amber)" },
  emerald: { bg: "var(--emerald-soft)", fg: "var(--emerald)" },
  blue: { bg: "var(--blue-soft)", fg: "var(--blue)" },
  accent: { bg: "var(--accent-soft)", fg: "var(--accent)" },
  muted: { bg: "var(--border-soft)", fg: "var(--text-muted)" },
};
const RISK_TONE = { High: "rose", Medium: "amber", Low: "emerald" };
const COMPLIANCE_TONE = { Compliant: "emerald", Partial: "amber", "Non-Compliant": "rose" };
const ACTION_STATUS_TONE = { Open: "rose", "In Progress": "amber", Closed: "emerald", Deferred: "muted" };
const READINESS_TONE = { Ready: "emerald", Partial: "amber", "Not Ready": "rose" };

function clone(x) { return JSON.parse(JSON.stringify(x)); }
function num(v, fb = 0) { const n = Number(v); return Number.isFinite(n) ? n : fb; }
function round1(n) { return Math.round(n * 10) / 10; }
function isGap(row) { return row.applicability === "Applicable" && num(row.currentStage) < num(row.targetStage); }
function scorePct(row) { const t = num(row.targetStage); return t > 0 ? Math.min(100, (num(row.currentStage) / t) * 100) : 0; }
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

// ---------------------------------------------------------------------------
// Response CRUD
// ---------------------------------------------------------------------------
function newResponse(name) {
  return {
    id: uid("resp"), name: name || "New Vessel / Office",
    assessmentDate: todayISO(), preparedBy: "",
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    master: clone(SEED.masterTemplate), evidence: clone(SEED.evidenceTemplate),
    actions: clone(SEED.actionsTemplate), oilMajor: clone(SEED.oilMajorTemplate),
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
  const applicable = resp.master.filter((r) => r.applicability === "Applicable");
  const total = resp.master.length;
  const applicableCount = applicable.length;
  const gapsOpen = applicable.filter(isGap).length;
  const highRiskGaps = applicable.filter((r) => isGap(r) && r.riskLevel === "High").length;
  const avgCurrent = applicableCount ? applicable.reduce((s, r) => s + num(r.currentStage), 0) / applicableCount : 0;
  const avgTarget = applicableCount ? applicable.reduce((s, r) => s + num(r.targetStage), 0) / applicableCount : 0;
  const sumCurrent = applicable.reduce((s, r) => s + num(r.currentStage), 0);
  const sumTarget = applicable.reduce((s, r) => s + num(r.targetStage), 0);
  const readinessPct = sumTarget > 0 ? (sumCurrent / sumTarget) * 100 : 0;
  const openActions = resp.actions.filter((a) => a.status === "Open" || a.status === "In Progress").length;
  const byElement = {};
  applicable.forEach((r) => {
    if (!byElement[r.elementNo]) byElement[r.elementNo] = { elementNo: r.elementNo, element: r.element, currentSum: 0, targetSum: 0, count: 0, gaps: 0 };
    const e = byElement[r.elementNo];
    e.currentSum += num(r.currentStage); e.targetSum += num(r.targetStage); e.count += 1;
    if (isGap(r)) e.gaps += 1;
  });
  const elementBreakdown = Object.values(byElement).map((e) => ({
    elementNo: e.elementNo, element: e.element,
    avgCurrent: e.count ? e.currentSum / e.count : 0, avgTarget: e.count ? e.targetSum / e.count : 0,
    gaps: e.gaps, readinessPct: e.targetSum > 0 ? (e.currentSum / e.targetSum) * 100 : 0,
  })).sort((a, b) => a.elementNo - b.elementNo);
  return { total, applicableCount, gapsOpen, highRiskGaps, avgCurrent, avgTarget, readinessPct, openActions, elementBreakdown };
}

// ---------------------------------------------------------------------------
// Icons (small, hand-drawn, no external icon font)
// ---------------------------------------------------------------------------
function Icon({ name, size = 16, className = "", style = {} }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", className, style };
  switch (name) {
    case "dashboard": return <svg {...p}><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>;
    case "grid": return <svg {...p}><rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="18" height="4" rx="1"/></svg>;
    case "folder": return <svg {...p}><path d="M3 6.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h9A1.5 1.5 0 0 1 21 9v8.5A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-11Z"/></svg>;
    case "clipboard": return <svg {...p}><rect x="6" y="4" width="12" height="17" rx="1.5"/><rect x="9" y="2.5" width="6" height="3" rx="1"/><path d="M9 11.5l2 2 4-4.5"/></svg>;
    case "compass": return <svg {...p}><circle cx="12" cy="12" r="9"/><path d="M15 9l-2 6-4 2 2-6z"/></svg>;
    case "ship": return <svg {...p}><path d="M3 15l1.5 4.5a2 2 0 0 0 1.9 1.3h11.2a2 2 0 0 0 1.9-1.3L21 15"/><path d="M5 15l1-7h12l1 7"/><path d="M12 3v5M9 5h6"/></svg>;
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
    default: return null;
  }
}

// ---------------------------------------------------------------------------
// Small shared UI pieces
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
function Select({ value, onChange, options, className = "" }) {
  return <select className={"cell-select " + className} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
}
function TextField({ value, onChange, placeholder = "", className = "" }) {
  return <input type="text" className={"cell-input " + className} value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}
function DateField({ value, onChange }) {
  return <input type="date" className="cell-input font-mono" value={value || ""} onChange={(e) => onChange(e.target.value)} />;
}
function TextArea({ value, onChange, rows = 3 }) {
  return <textarea className="cell-input w-full resize-y" rows={rows} value={value || ""} onChange={(e) => onChange(e.target.value)} style={{ border: "1px solid var(--border)" }} />;
}
function Field({ label, children }) {
  return <label className="block"><div className="text-[11px] uppercase tracking-wide font-display font-semibold mb-1" style={{ color: "var(--text-muted)" }}>{label}</div>{children}</label>;
}
function EmptyState({ title, sub }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 gap-2">
      <div style={{ color: "var(--text-muted)" }}><Icon name="search" size={26} /></div>
      <div className="font-display font-semibold" style={{ color: "var(--text-secondary)" }}>{title}</div>
      {sub && <div className="text-xs max-w-sm" style={{ color: "var(--text-muted)" }}>{sub}</div>}
    </div>
  );
}
function useEscapeToClose(onClose) {
  useEffect(() => { const h = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);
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
// Checkpoint detail drawer
// ---------------------------------------------------------------------------
function CheckpointDrawer({ row, onChange, onClose }) {
  useEscapeToClose(onClose);
  if (!row) return null;
  const set = (f) => (v) => onChange({ ...row, [f]: v });
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="drawer-panel relative w-full sm:w-[480px] h-full overflow-y-auto p-5" style={{ background: "var(--bg-elevated)", borderLeft: "1px solid var(--border)" }}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="font-mono text-xs" style={{ color: "var(--accent)" }}>{row.checkpointRef}</div>
            <div className="font-display font-semibold text-base leading-snug mt-0.5">{row.checkpoint}</div>
            <div className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>Element {row.elementNo} · {row.element}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg" style={{ color: "var(--text-muted)" }}><Icon name="x" size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <Field label="Applicability"><Select value={row.applicability} onChange={set("applicability")} options={SEED.lists.applicability} /></Field>
          <Field label="Risk Level"><Select value={row.riskLevel} onChange={set("riskLevel")} options={SEED.lists.riskLevel} /></Field>
          <Field label="Current Stage"><Select value={String(row.currentStage)} onChange={(v) => set("currentStage")(Number(v))} options={SEED.lists.stage.map(String)} /></Field>
          <Field label="Target Stage"><Select value={String(row.targetStage)} onChange={(v) => set("targetStage")(Number(v))} options={SEED.lists.stage.map(String)} /></Field>
          <Field label="Compliance Status"><Select value={row.complianceStatus} onChange={set("complianceStatus")} options={SEED.lists.complianceStatus} /></Field>
          <Field label="Action Status"><Select value={row.actionStatus} onChange={set("actionStatus")} options={SEED.lists.actionStatus} /></Field>
        </div>
        <Field label="Required Evidence"><div className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{row.requiredEvidence}</div></Field>
        <div className="grid grid-cols-2 gap-3 my-4">
          <Field label="Evidence Available?"><Select value={row.evidenceAvailable} onChange={set("evidenceAvailable")} options={SEED.lists.evidenceAvailable} /></Field>
          <Field label="PIC"><TextField value={row.pic} onChange={set("pic")} /></Field>
        </div>
        <Field label="Evidence Location / Reference"><TextField value={row.evidenceLocation} onChange={set("evidenceLocation")} /></Field>
        <div className="grid grid-cols-2 gap-3 my-4">
          <Field label="Target Date"><DateField value={row.targetDate} onChange={set("targetDate")} /></Field>
          <Field label="Date Verified"><DateField value={row.dateVerified} onChange={set("dateVerified")} /></Field>
        </div>
        <Field label="Verified By"><TextField value={row.verifiedBy} onChange={set("verifiedBy")} /></Field>
        <div className="my-4"><Field label="Action Required"><TextArea value={row.actionRequired} onChange={set("actionRequired")} rows={2} /></Field></div>
        <div className="my-4"><Field label="Remarks / Gap Details"><TextArea value={row.remarks} onChange={set("remarks")} rows={3} /></Field></div>
        <Field label="Oil Major Focus Area"><TextField value={row.oilMajorFocusArea} onChange={set("oilMajorFocusArea")} /></Field>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Action detail drawer
// ---------------------------------------------------------------------------
function ActionDrawer({ row, checkpointOptions, onChange, onClose, onDelete }) {
  useEscapeToClose(onClose);
  if (!row) return null;
  const set = (f) => (v) => onChange({ ...row, [f]: v });
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="drawer-panel relative w-full sm:w-[480px] h-full overflow-y-auto p-5" style={{ background: "var(--bg-elevated)", borderLeft: "1px solid var(--border)" }}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="font-mono text-sm" style={{ color: "var(--accent)" }}>{row.id}</div>
          <button onClick={onClose} className="p-1.5 rounded-lg" style={{ color: "var(--text-muted)" }}><Icon name="x" size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <Field label="Source Checkpoint"><Select value={row.sourceCheckpoint || ""} onChange={set("sourceCheckpoint")} options={["", ...checkpointOptions]} /></Field>
          <Field label="Risk Level"><Select value={row.riskLevel} onChange={set("riskLevel")} options={SEED.lists.riskLevel} /></Field>
        </div>
        <div className="my-4"><Field label="Gap / Finding"><TextArea value={row.finding} onChange={set("finding")} rows={2} /></Field></div>
        <div className="my-4"><Field label="Corrective Action"><TextArea value={row.correctiveAction} onChange={set("correctiveAction")} rows={2} /></Field></div>
        <div className="my-4"><Field label="Preventive Action"><TextArea value={row.preventiveAction} onChange={set("preventiveAction")} rows={2} /></Field></div>
        <div className="grid grid-cols-2 gap-3 my-4">
          <Field label="PIC"><TextField value={row.pic} onChange={set("pic")} /></Field>
          <Field label="Target Date"><DateField value={row.targetDate} onChange={set("targetDate")} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3 my-4">
          <Field label="Status"><Select value={row.status} onChange={set("status")} options={SEED.lists.actionStatus} /></Field>
          <Field label="Close-out Date"><DateField value={row.closeoutDate} onChange={set("closeoutDate")} /></Field>
        </div>
        <Field label="Verification Evidence"><TextField value={row.verificationEvidence} onChange={set("verificationEvidence")} /></Field>
        <div className="my-4"><Field label="Remarks"><TextArea value={row.remarks} onChange={set("remarks")} rows={2} /></Field></div>
        <button onClick={() => { onDelete(row.id); onClose(); }} className="mt-2 text-xs flex items-center gap-1.5 px-3 py-2 rounded-lg" style={{ color: "var(--rose)", background: "var(--rose-soft)" }}>
          <Icon name="trash" size={13} /> Delete this action
        </button>
      </div>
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
        <p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>Readiness overview for <span className="font-semibold" style={{ color: "var(--accent)" }}>{resp.name}</span></p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <StatCard label="Total Checkpoints" value={m.total} tone="blue" />
        <StatCard label="Applicable" value={m.applicableCount} tone="accent" />
        <StatCard label="Gaps Open" value={m.gapsOpen} tone="amber" />
        <StatCard label="High Risk Gaps" value={m.highRiskGaps} tone="rose" />
        <StatCard label="Avg Current Stage" value={round1(m.avgCurrent)} tone="blue" />
        <StatCard label="Avg Target Stage" value={round1(m.avgTarget)} tone="muted" />
        <StatCard label="Overall Readiness" value={round1(m.readinessPct) + "%"} tone={ragTone(m.readinessPct)} />
      </div>
      <div className="panel p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="font-display font-semibold text-sm">Element Breakdown</div>
          <Badge text={ragLabel(m.readinessPct)} tone={ragTone(m.readinessPct)} />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>El.</th><th>Element</th><th>Avg Stage</th><th>Target</th><th>Gaps</th><th>Readiness</th></tr></thead>
            <tbody>
              {m.elementBreakdown.map((e) => (
                <tr key={e.elementNo} className="cursor-pointer" onClick={() => onJumpToElement(e.elementNo)}>
                  <td className="font-mono" style={{ color: "var(--text-muted)" }}>E{e.elementNo}</td>
                  <td className="max-w-[360px]">{e.element}</td>
                  <td className="font-mono">{round1(e.avgCurrent)}</td>
                  <td className="font-mono" style={{ color: "var(--text-muted)" }}>{round1(e.avgTarget)}</td>
                  <td>{e.gaps > 0 ? <Badge text={e.gaps + " open"} tone="amber" /> : <Badge text="None" tone="emerald" />}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--border-soft)" }}>
                        <div className="h-full rounded-full" style={{ width: Math.min(100, e.readinessPct) + "%", background: `var(--${ragTone(e.readinessPct) === "emerald" ? "emerald" : ragTone(e.readinessPct) === "amber" ? "amber" : "rose"})` }} />
                      </div>
                      <span className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>{round1(e.readinessPct)}%</span>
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

function MasterAssessmentView({ resp, updateRow, elementFilter, setElementFilter }) {
  const [search, setSearch] = useState("");
  const [risk, setRisk] = useState("All");
  const [compliance, setCompliance] = useState("All");
  const [status, setStatus] = useState("All");
  const [gapsOnly, setGapsOnly] = useState(false);
  const [drawerRow, setDrawerRow] = useState(null);

  const rows = useMemo(() => resp.master.filter((r) => {
    if (elementFilter && r.elementNo !== elementFilter) return false;
    if (risk !== "All" && r.riskLevel !== risk) return false;
    if (compliance !== "All" && r.complianceStatus !== compliance) return false;
    if (status !== "All" && r.actionStatus !== status) return false;
    if (gapsOnly && !isGap(r)) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!`${r.checkpointRef} ${r.checkpoint} ${r.remarks || ""} ${r.element}`.toLowerCase().includes(q)) return false;
    }
    return true;
  }), [resp.master, elementFilter, risk, compliance, status, gapsOnly, search]);

  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="font-display font-bold text-xl">Master Assessment</h1><p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>{rows.length} of {resp.master.length} checkpoints</p></div>
      <div className="panel p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }}><Icon name="search" size={14} /></span>
          <input className="cell-input pl-8 w-full" style={{ border: "1px solid var(--border)" }} placeholder="Search checkpoints, refs, remarks…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="cell-select" style={{ border: "1px solid var(--border)" }} value={elementFilter || "All"} onChange={(e) => setElementFilter(e.target.value === "All" ? null : Number(e.target.value))}>
          <option value="All">All Elements</option>
          {SEED.elements.map((el) => <option key={el.no} value={el.no}>E{el.no} · {el.name}</option>)}
        </select>
        <select className="cell-select" style={{ border: "1px solid var(--border)" }} value={risk} onChange={(e) => setRisk(e.target.value)}><option>All</option>{SEED.lists.riskLevel.map((o) => <option key={o}>{o}</option>)}</select>
        <select className="cell-select" style={{ border: "1px solid var(--border)" }} value={compliance} onChange={(e) => setCompliance(e.target.value)}><option>All</option>{SEED.lists.complianceStatus.map((o) => <option key={o}>{o}</option>)}</select>
        <select className="cell-select" style={{ border: "1px solid var(--border)" }} value={status} onChange={(e) => setStatus(e.target.value)}><option>All</option>{SEED.lists.actionStatus.map((o) => <option key={o}>{o}</option>)}</select>
        <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none" style={{ color: "var(--text-secondary)" }}><input type="checkbox" checked={gapsOnly} onChange={(e) => setGapsOnly(e.target.checked)} /> Gaps only</label>
        {(elementFilter || risk !== "All" || compliance !== "All" || status !== "All" || gapsOnly || search) && (
          <button className="text-xs px-2.5 py-1.5 rounded-lg" style={{ color: "var(--text-muted)", border: "1px solid var(--border)" }} onClick={() => { setElementFilter(null); setRisk("All"); setCompliance("All"); setStatus("All"); setGapsOnly(false); setSearch(""); }}>Clear filters</button>
        )}
      </div>
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto" style={{ maxHeight: "64vh" }}>
          <table className="data-table">
            <thead><tr><th>Ref</th><th style={{ minWidth: 260 }}>Checkpoint</th><th>Applicability</th><th>Cur.</th><th>Tgt.</th><th>Gap</th><th>Score</th><th>Compliance</th><th>Risk</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono" style={{ color: "var(--accent)" }}>{r.checkpointRef}</td>
                  <td className="max-w-[300px]"><div className="truncate-2 cursor-pointer" onClick={() => setDrawerRow(r)}>{r.checkpoint}</div></td>
                  <td><Select value={r.applicability} onChange={(v) => updateRow({ ...r, applicability: v })} options={SEED.lists.applicability} /></td>
                  <td><Select value={String(r.currentStage)} onChange={(v) => updateRow({ ...r, currentStage: Number(v) })} options={SEED.lists.stage.map(String)} /></td>
                  <td><Select value={String(r.targetStage)} onChange={(v) => updateRow({ ...r, targetStage: Number(v) })} options={SEED.lists.stage.map(String)} /></td>
                  <td>{isGap(r) ? <Badge text="Yes" tone="amber" /> : <Badge text="No" tone="emerald" />}</td>
                  <td className="font-mono text-xs">{round1(scorePct(r))}%</td>
                  <td><Select value={r.complianceStatus} onChange={(v) => updateRow({ ...r, complianceStatus: v })} options={SEED.lists.complianceStatus} /></td>
                  <td><Badge text={r.riskLevel} tone={RISK_TONE[r.riskLevel] || "muted"} /></td>
                  <td><Select value={r.actionStatus} onChange={(v) => updateRow({ ...r, actionStatus: v })} options={SEED.lists.actionStatus} /></td>
                  <td><button className="text-xs px-2 py-1 rounded-md" style={{ color: "var(--text-muted)", border: "1px solid var(--border)" }} onClick={() => setDrawerRow(r)}>Details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState title="No checkpoints match these filters" sub="Try clearing a filter or search term." />}
        </div>
      </div>
      {drawerRow && <CheckpointDrawer row={resp.master.find((r) => r.id === drawerRow.id) || drawerRow} onChange={(u) => { updateRow(u); setDrawerRow(u); }} onClose={() => setDrawerRow(null)} />}
    </div>
  );
}

function EvidenceMatrixView({ resp, updateEvidence }) {
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="font-display font-bold text-xl">Evidence Matrix</h1><p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>{resp.evidence.length} evidence categories, one per TMSA element</p></div>
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>ID</th><th>Element</th><th style={{ minWidth: 220 }}>Minimum Evidence Expected</th><th>Available?</th><th>Location / Reference</th><th>Owner</th><th>Last Reviewed</th><th>Review Due</th><th style={{ minWidth: 160 }}>Remarks</th></tr></thead>
            <tbody>
              {resp.evidence.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono" style={{ color: "var(--accent)" }}>{r.id}</td>
                  <td className="max-w-[220px]"><div className="text-xs" style={{ color: "var(--text-muted)" }}>E{r.elementNo}</div><div className="truncate-2">{r.element}</div></td>
                  <td className="max-w-[260px]"><div className="truncate-2 text-xs" style={{ color: "var(--text-secondary)" }}>{r.minEvidence}</div></td>
                  <td><Select value={r.available} onChange={(v) => updateEvidence({ ...r, available: v })} options={SEED.lists.evidenceAvailable} /></td>
                  <td><TextField value={r.location} onChange={(v) => updateEvidence({ ...r, location: v })} placeholder="—" /></td>
                  <td><TextField value={r.owner} onChange={(v) => updateEvidence({ ...r, owner: v })} placeholder="—" /></td>
                  <td><DateField value={r.lastReviewed} onChange={(v) => updateEvidence({ ...r, lastReviewed: v })} /></td>
                  <td><DateField value={r.reviewDue} onChange={(v) => updateEvidence({ ...r, reviewDue: v })} /></td>
                  <td><TextField value={r.remarks} onChange={(v) => updateEvidence({ ...r, remarks: v })} placeholder="—" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ActionTrackerView({ resp, updateAction, addAction, deleteAction }) {
  const [drawerId, setDrawerId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("All");
  const checkpointOptions = useMemo(() => resp.master.map((m) => m.checkpointRef), [resp.master]);
  const rows = useMemo(() => resp.actions.filter((a) => statusFilter === "All" || a.status === statusFilter), [resp.actions, statusFilter]);
  const drawerRow = drawerId ? resp.actions.find((a) => a.id === drawerId) : null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="font-display font-bold text-xl">Action Tracker</h1><p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>{rows.length} of {resp.actions.length} actions</p></div>
        <div className="flex items-center gap-2">
          <select className="cell-select" style={{ border: "1px solid var(--border)" }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option>All</option>{SEED.lists.actionStatus.map((o) => <option key={o}>{o}</option>)}</select>
          <button onClick={addAction} className="text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 font-medium" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Icon name="plus" size={13} /> Add Action</button>
        </div>
      </div>
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>ID</th><th style={{ minWidth: 220 }}>Finding</th><th>Source</th><th>Risk</th><th>PIC</th><th>Target Date</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="font-mono" style={{ color: "var(--accent)" }}>{a.id}</td>
                  <td className="max-w-[280px]"><div className="truncate-2 cursor-pointer" onClick={() => setDrawerId(a.id)}>{a.finding || <span style={{ color: "var(--text-muted)" }}>Click to add a finding…</span>}</div></td>
                  <td className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>{a.sourceCheckpoint || "—"}</td>
                  <td><Select value={a.riskLevel} onChange={(v) => updateAction({ ...a, riskLevel: v })} options={SEED.lists.riskLevel} /></td>
                  <td><TextField value={a.pic} onChange={(v) => updateAction({ ...a, pic: v })} placeholder="—" /></td>
                  <td><DateField value={a.targetDate} onChange={(v) => updateAction({ ...a, targetDate: v })} /></td>
                  <td><Select value={a.status} onChange={(v) => updateAction({ ...a, status: v })} options={SEED.lists.actionStatus} /></td>
                  <td><button className="text-xs px-2 py-1 rounded-md" style={{ color: "var(--text-muted)", border: "1px solid var(--border)" }} onClick={() => setDrawerId(a.id)}>Details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState title="No actions match this filter" />}
        </div>
      </div>
      {drawerRow && <ActionDrawer row={drawerRow} checkpointOptions={checkpointOptions} onChange={updateAction} onClose={() => setDrawerId(null)} onDelete={deleteAction} />}
    </div>
  );
}

function OilMajorView({ resp, updateOilMajor }) {
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="font-display font-bold text-xl">Oil Major Readiness</h1><p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>Vetting focus areas mapped to TMSA elements</p></div>
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th style={{ minWidth: 200 }}>Vetting Focus Area</th><th>Element Link</th><th style={{ minWidth: 260 }}>Typical Evidence Requested</th><th>Readiness</th><th style={{ minWidth: 180 }}>Gap / Remarks</th><th>Owner</th><th>Target Date</th></tr></thead>
            <tbody>
              {resp.oilMajor.map((r, i) => (
                <tr key={i}>
                  <td className="max-w-[220px]">{r.focusArea}</td>
                  <td className="font-mono" style={{ color: "var(--text-muted)" }}>{r.elementLink}</td>
                  <td className="max-w-[300px]"><div className="truncate-2 text-xs" style={{ color: "var(--text-secondary)" }}>{r.typicalEvidence}</div></td>
                  <td><Select value={r.readinessStatus} onChange={(v) => updateOilMajor(i, { ...r, readinessStatus: v })} options={SEED.lists.readinessStatus} /></td>
                  <td><TextField value={r.gapRemarks} onChange={(v) => updateOilMajor(i, { ...r, gapRemarks: v })} placeholder="—" /></td>
                  <td><TextField value={r.owner} onChange={(v) => updateOilMajor(i, { ...r, owner: v })} placeholder="—" /></td>
                  <td><DateField value={r.targetDate} onChange={(v) => updateOilMajor(i, { ...r, targetDate: v })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AllResponsesView({ responses, activeId, setActiveId, deleteResponse, setView }) {
  const rows = Object.values(responses).map((r) => ({ r, m: computeMetrics(r) })).sort((a, b) => (b.r.updatedAt || "").localeCompare(a.r.updatedAt || ""));
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="font-display font-bold text-xl">All Responses</h1><p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>{rows.length} saved response{rows.length === 1 ? "" : "s"} — one per vessel or office</p></div>
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Vessel / Office</th><th>Assessment Date</th><th>Prepared By</th><th>Readiness</th><th>Gaps</th><th>Last Updated</th><th></th></tr></thead>
            <tbody>
              {rows.map(({ r, m }) => (
                <tr key={r.id}>
                  <td className="font-medium">{r.name}{r.id === activeId && <span className="ml-2"><Badge text="Active" tone="accent" /></span>}</td>
                  <td className="font-mono text-xs">{r.assessmentDate || "—"}</td>
                  <td>{r.preparedBy || "—"}</td>
                  <td><Badge text={round1(m.readinessPct) + "%"} tone={ragTone(m.readinessPct)} /></td>
                  <td>{m.gapsOpen}</td>
                  <td className="text-xs" style={{ color: "var(--text-muted)" }}>{(r.updatedAt || "").slice(0, 10)}</td>
                  <td className="flex items-center gap-1.5">
                    <button className="text-xs px-2 py-1 rounded-md font-medium" style={{ color: "var(--accent)", border: "1px solid var(--accent-dim)" }} onClick={() => { setActiveId(r.id); setView("dashboard"); }}>Open</button>
                    <button className="p-1.5 rounded-md" style={{ color: "var(--rose)" }} onClick={() => deleteResponse(r.id)} title="Delete"><Icon name="trash" size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState title="No responses yet" sub="Click New Response in the top bar to start one for a vessel or office." />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Export helpers
// ---------------------------------------------------------------------------
const MASTER_HEADERS = [["checkpointRef","Checkpoint Ref"],["elementNo","Element No."],["element","Element"],["checkpoint","Self-Assessment Checkpoint"],["applicability","Applicability"],["currentStage","Current Stage (1-4)"],["targetStage","Target Stage"],["complianceStatus","Compliance Status"],["riskLevel","Risk Level"],["requiredEvidence","Required Evidence"],["evidenceAvailable","Evidence Available?"],["evidenceLocation","Evidence Location / Reference"],["remarks","Remarks / Gap Details"],["actionRequired","Action Required"],["pic","PIC"],["targetDate","Target Date"],["actionStatus","Action Status"],["dateVerified","Date Verified"],["verifiedBy","Verified By"],["oilMajorFocusArea","Oil Major Focus Area"]];
const EVIDENCE_HEADERS = [["id","Evidence ID"],["elementNo","Element No."],["element","Element"],["checkpointRef","Checkpoint Ref"],["evidenceType","Evidence Type"],["minEvidence","Minimum Evidence Expected"],["available","Available?"],["location","Evidence Location / Reference"],["owner","Owner"],["lastReviewed","Last Reviewed"],["reviewDue","Validity / Review Due"],["remarks","Verification Remarks"]];
const ACTION_HEADERS = [["id","Action ID"],["sourceCheckpoint","Source Checkpoint"],["riskLevel","Risk Level"],["finding","Gap / Finding"],["correctiveAction","Corrective Action"],["preventiveAction","Preventive Action"],["pic","PIC"],["targetDate","Target Date"],["status","Status"],["verificationEvidence","Verification Evidence"],["closeoutDate","Close-out Date"],["remarks","Remarks"]];

function rowsToSheetJSON(rows, headers, extra) {
  return rows.map((r) => { const o = {}; if (extra) Object.assign(o, extra(r)); headers.forEach(([f, l]) => { o[l] = r[f] ?? ""; }); return o; });
}

function exportResponseExcel(resp) {
  const wb = XLSX.utils.book_new();
  const m = computeMetrics(resp);
  const dash = [
    { Field: "Vessel / Office Name", Value: resp.name }, { Field: "Assessment Date", Value: resp.assessmentDate },
    { Field: "Prepared By", Value: resp.preparedBy }, { Field: "Total Checkpoints", Value: m.total },
    { Field: "Applicable Checkpoints", Value: m.applicableCount }, { Field: "Gaps Open", Value: m.gapsOpen },
    { Field: "High Risk Gaps", Value: m.highRiskGaps }, { Field: "Average Current Stage", Value: round1(m.avgCurrent) },
    { Field: "Average Target Stage", Value: round1(m.avgTarget) }, { Field: "Overall Readiness %", Value: round1(m.readinessPct) },
    { Field: "RAG Status", Value: ragLabel(m.readinessPct) }, { Field: "Exported", Value: new Date().toISOString() },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dash), "Dashboard");
  const masterRows = rowsToSheetJSON(resp.master.map((r) => ({ ...r, gap: isGap(r) ? "Yes" : "No", score: round1(scorePct(r)) })), [["gap","Gap?"], ...MASTER_HEADERS.slice(0,7), ["score","Score %"], ...MASTER_HEADERS.slice(7)]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(masterRows), "Master Assessment");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsToSheetJSON(resp.evidence, EVIDENCE_HEADERS)), "Evidence Matrix");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsToSheetJSON(resp.actions, ACTION_HEADERS)), "Action Tracker");
  const oilRows = resp.oilMajor.map((r) => ({ "Oil Major / Vetting Focus": r.focusArea, "TMSA Element Link": r.elementLink, "Typical Evidence Requested": r.typicalEvidence, "Readiness Status": r.readinessStatus, "Gap / Remarks": r.gapRemarks, "Owner": r.owner, "Target Date": r.targetDate }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(oilRows), "Oil Major Readiness");
  XLSX.writeFile(wb, `TMSA_TankerOperator_${safeFileSlug(resp.name)}_${resp.assessmentDate || todayISO()}.xlsx`);
}

function exportResponseJSON(resp) {
  const blob = new Blob([JSON.stringify(resp, null, 2)], { type: "application/json" });
  downloadBlob(`TMSA_TankerOperator_${safeFileSlug(resp.name)}_${resp.assessmentDate || todayISO()}.json`, blob);
}

function exportAllExcel(responses) {
  const wb = XLSX.utils.book_new();
  const summary = Object.values(responses).map((r) => { const m = computeMetrics(r); return { "Vessel / Office": r.name, "Assessment Date": r.assessmentDate, "Prepared By": r.preparedBy, "Readiness %": round1(m.readinessPct), "RAG": ragLabel(m.readinessPct), "Gaps Open": m.gapsOpen, "High Risk Gaps": m.highRiskGaps, "Last Updated": (r.updatedAt || "").slice(0, 10) }; });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), "All Responses");
  let masterAll = [];
  Object.values(responses).forEach((resp) => { masterAll = masterAll.concat(rowsToSheetJSON(resp.master.map((r) => ({ ...r, gap: isGap(r) ? "Yes" : "No", score: round1(scorePct(r)) })), [["gap","Gap?"], ...MASTER_HEADERS.slice(0,7), ["score","Score %"], ...MASTER_HEADERS.slice(7)], () => ({ "Vessel / Office": resp.name }))); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(masterAll), "Master Assessment (All)");
  XLSX.writeFile(wb, `TMSA_TankerOperator_AllResponses_${todayISO()}.xlsx`);
}

// ---------------------------------------------------------------------------
// App shell
// ---------------------------------------------------------------------------
const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", icon: "dashboard" },
  { key: "master", label: "Master Assessment", icon: "grid" },
  { key: "evidence", label: "Evidence Matrix", icon: "folder" },
  { key: "actions", label: "Action Tracker", icon: "clipboard" },
  { key: "oilmajor", label: "Oil Major Readiness", icon: "compass" },
  { key: "responses", label: "All Responses", icon: "list" },
];

function App() {
  const [store, setStore] = useState(loadAll);
  const [view, setView] = useState("dashboard");
  const [elementFilter, setElementFilter] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem("tmsa_to_theme") || "dark");
  const [toasts, setToasts] = useState([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const fileInputJSON = useRef(null);

  useEffect(() => { document.documentElement.classList.toggle("light", theme === "light"); localStorage.setItem("tmsa_to_theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); }, [store]);

  const addToast = (msg, tone = "accent") => { const id = Math.random().toString(36).slice(2); setToasts((t) => [...t, { id, msg, tone }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200); };

  const activeId = store.activeId;
  const resp = activeId ? store.responses[activeId] : null;

  const touch = (updated) => setStore((s) => ({ ...s, responses: { ...s.responses, [updated.id]: { ...updated, updatedAt: new Date().toISOString() } } }));

  const createResponse = () => {
    const r = newResponse("New Vessel / Office");
    setStore((s) => ({ ...s, activeId: r.id, responses: { ...s.responses, [r.id]: r } }));
    setView("dashboard");
    addToast("New response created — set its name below", "accent");
  };
  const setActiveId = (id) => setStore((s) => ({ ...s, activeId: id }));
  const deleteResponse = (id) => {
    if (!window.confirm("Delete this response? This cannot be undone.")) return;
    setStore((s) => {
      const responses = { ...s.responses }; delete responses[id];
      const activeId = s.activeId === id ? (Object.keys(responses)[0] || null) : s.activeId;
      return { ...s, responses, activeId };
    });
    addToast("Response deleted", "rose");
  };

  const updateMasterRow = (u) => resp && touch({ ...resp, master: resp.master.map((r) => (r.id === u.id ? u : r)) });
  const updateEvidenceRow = (u) => resp && touch({ ...resp, evidence: resp.evidence.map((r) => (r.id === u.id ? u : r)) });
  const updateActionRow = (u) => resp && touch({ ...resp, actions: resp.actions.map((r) => (r.id === u.id ? u : r)) });
  const addAction = () => {
    if (!resp) return;
    const nums = resp.actions.map((a) => parseInt((a.id || "ACT-0").split("-")[1], 10) || 0);
    const next = Math.max(0, ...nums) + 1;
    const a = { id: `ACT-${String(next).padStart(3, "0")}`, sourceCheckpoint: "", element: "", finding: "", correctiveAction: "", preventiveAction: "", riskLevel: "Medium", pic: "", targetDate: "", status: "Open", verificationEvidence: "", closeoutDate: "", remarks: "" };
    touch({ ...resp, actions: [...resp.actions, a] });
    addToast("Action added", "accent");
  };
  const deleteAction = (id) => { if (resp) { touch({ ...resp, actions: resp.actions.filter((a) => a.id !== id) }); addToast("Action deleted", "rose"); } };
  const updateOilMajor = (idx, u) => resp && touch({ ...resp, oilMajor: resp.oilMajor.map((r, i) => (i === idx ? u : r)) });
  const updateHeader = (field, value) => resp && touch({ ...resp, [field]: value });

  const handleJumpToElement = (n) => { setElementFilter(n); setView("master"); };

  const onImportJSON = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.master || !parsed.name) throw new Error("Unrecognised file shape");
        const r = { ...parsed, id: uid("resp"), updatedAt: new Date().toISOString() };
        setStore((s) => ({ ...s, activeId: r.id, responses: { ...s.responses, [r.id]: r } }));
        addToast(`Imported "${r.name}"`, "emerald");
      } catch (err) { console.error(err); addToast("Could not read that JSON file", "rose"); }
    };
    reader.readAsText(file); e.target.value = "";
  };

  let content = null;
  if (view === "responses") content = <AllResponsesView responses={store.responses} activeId={activeId} setActiveId={setActiveId} deleteResponse={deleteResponse} setView={setView} />;
  else if (!resp) content = <EmptyState title="No response selected" sub={'Click "New Response" above to start an assessment for a vessel or office, or open one from All Responses.'} />;
  else if (view === "dashboard") content = <DashboardView resp={resp} onJumpToElement={handleJumpToElement} />;
  else if (view === "master") content = <MasterAssessmentView resp={resp} updateRow={updateMasterRow} elementFilter={elementFilter} setElementFilter={setElementFilter} />;
  else if (view === "evidence") content = <EvidenceMatrixView resp={resp} updateEvidence={updateEvidenceRow} />;
  else if (view === "actions") content = <ActionTrackerView resp={resp} updateAction={updateActionRow} addAction={addAction} deleteAction={deleteAction} />;
  else if (view === "oilmajor") content = <OilMajorView resp={resp} updateOilMajor={updateOilMajor} />;

  return (
    <div className="min-h-screen flex" style={{ background: "var(--bg)" }}>
      <aside className={"fixed md:static z-40 top-0 left-0 h-full w-64 shrink-0 flex flex-col p-4 transition-transform " + (mobileNavOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0")} style={{ background: "var(--bg-elevated)", borderRight: "1px solid var(--border-soft)" }}>
        <div className="flex items-center gap-2 px-2 mb-1">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "var(--accent-soft)" }}><Icon name="ship" size={17} style={{ color: "var(--accent)" }} /></div>
          <div><div className="font-display font-bold text-sm leading-tight">TMSA Prep</div><div className="text-[10px]" style={{ color: "var(--text-muted)" }}>Tanker Operator</div></div>
          <button className="ml-auto md:hidden" onClick={() => setMobileNavOpen(false)} style={{ color: "var(--text-muted)" }}><Icon name="x" size={18} /></button>
        </div>
        <nav className="flex flex-col gap-1 mt-4">
          {NAV_ITEMS.map((item) => (
            <div key={item.key} className={"nav-item" + (view === item.key ? " active" : "")} onClick={() => { setView(item.key); setMobileNavOpen(false); if (item.key !== "master") setElementFilter(null); }}>
              <Icon name={item.icon} size={16} /> {item.label}
            </div>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-2 pt-4" style={{ borderTop: "1px solid var(--border-soft)" }}>
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="nav-item"><Icon name={theme === "dark" ? "sun" : "moon"} size={16} /> {theme === "dark" ? "Light mode" : "Dark mode"}</button>
          <a href="../all-elements/" className="nav-item"><Icon name="externalLink" size={16} /> All Elements tool</a>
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
              <input className="cell-input font-display font-semibold text-sm" style={{ border: "1px solid var(--border)", minWidth: 220 }} value={resp.name} onChange={(e) => updateHeader("name", e.target.value)} placeholder="Vessel / Office Name" />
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
