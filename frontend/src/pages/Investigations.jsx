import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  FolderSearch, Search, RefreshCw, FileDown, ArrowUpDown,
} from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge } from "../components/Badges";

const STATUS_OPTIONS = ["All", "Active", "Closed"];
const SORT_OPTIONS = [
  { key: "created_desc", label: "Newest first" },
  { key: "created_asc", label: "Oldest first" },
];

export default function Investigations() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [genBusy, setGenBusy] = useState(null);
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [attackFilter, setAttackFilter] = useState("All");
  const [severityFilter, setSeverityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sort, setSort] = useState("created_desc");

  const load = async () => {
    setRefreshing(true);
    try {
      const res = await api.get("/api/investigations");
      setRows(res.data);
      setError("");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  const attackTypes = useMemo(() => {
    const set = new Set((rows || []).map((r) => r.attack_type).filter(Boolean));
    return ["All", ...Array.from(set)];
  }, [rows]);

  const severities = ["All", "CRITICAL", "HIGH", "MEDIUM", "LOW"];

  const filtered = useMemo(() => {
    if (!rows) return [];
    let out = rows.filter((r) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${r.case_id} ${r.case_name || ""} ${r.investigator || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (attackFilter !== "All" && r.attack_type !== attackFilter) return false;
      if (severityFilter !== "All" && r.severity !== severityFilter) return false;
      if (statusFilter !== "All" && r.status !== statusFilter) return false;
      return true;
    });
    out = out.slice().sort((a, b) => {
      const da = a.created_at || "", db = b.created_at || "";
      return sort === "created_asc" ? da.localeCompare(db) : db.localeCompare(da);
    });
    return out;
  }, [rows, search, attackFilter, severityFilter, statusFilter, sort]);

  const generateReport = async (caseId) => {
    setGenBusy(caseId);
    setNotice("");
    try {
      await api.post(`/api/reports/generate/${caseId}`);
      setNotice(`Report generated for ${caseId}.`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setGenBusy(null);
    }
  };

  if (error && !rows) return <div className="alert alert-error">{error}</div>;
  if (!rows) return <div className="loading-wrap"><span className="spinner" /> Loading investigations…</div>;

  return (
    <>
      {notice && <div className="alert alert-success">{notice} <Link to="/reports" className="link-inline">View reports →</Link></div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="section-head">
          <h2>All Investigations</h2>
          <button className="btn btn-outline btn-sm" onClick={load} disabled={refreshing}>
            <RefreshCw size={13} className={refreshing ? "mono" : ""} style={refreshing ? { animation: "spin 0.7s linear infinite" } : {}} />
            Refresh
          </button>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
          <div style={{ position: "relative", flex: "1 1 220px" }}>
            <Search size={13} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search case ID, name, investigator…"
              style={{
                width: "100%", background: "var(--bg-inset)", border: "1px solid var(--border-soft)",
                color: "var(--text-primary)", padding: "10px 12px 10px 30px", borderRadius: "var(--radius-sm)", fontSize: 13.5,
              }}
            />
          </div>
          <select value={attackFilter} onChange={(e) => setAttackFilter(e.target.value)} style={selectStyle}>
            {attackTypes.map((a) => <option key={a} value={a}>{a === "All" ? "All attack types" : a}</option>)}
          </select>
          <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} style={selectStyle}>
            {severities.map((s) => <option key={s} value={s}>{s === "All" ? "All severities" : s}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={selectStyle}>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === "All" ? "All statuses" : s}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} style={selectStyle}>
            {SORT_OPTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>

        {rows.length === 0 ? (
          <div className="empty-state">
            <FolderSearch size={30} />
            <div className="title">No investigations yet</div>
            <div>Upload evidence to automatically open an investigation.</div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <Search size={26} />
            <div className="title">No investigations match your filters</div>
            <div>Try clearing search or filters above.</div>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Case ID</th><th>Case Name</th><th>Evidence</th><th>Attack Type</th>
                  <th>Confidence</th><th>Severity</th><th>Status</th><th>Created</th><th>Investigator</th><th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.case_id}>
                    <td className="mono">{r.case_id}</td>
                    <td><Link to={`/investigations/${r.case_id}`} className="link-inline">{r.case_name}</Link></td>
                    <td>{r.evidence_count}</td>
                    <td>{r.attack_type || <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                    <td>{r.confidence != null ? `${r.confidence.toFixed(1)}%` : "—"}</td>
                    <td><SeverityBadge severity={r.severity} /></td>
                    <td><span className="badge badge-neutral">{r.status}</span></td>
                    <td style={{ fontSize: 12, color: "var(--text-muted)" }}>{r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"}</td>
                    <td>{r.investigator}</td>
                    <td style={{ display: "flex", gap: 8, whiteSpace: "nowrap" }}>
                      <Link to={`/investigations/${r.case_id}`} className="btn btn-outline btn-sm">View</Link>
                      <button className="btn btn-primary btn-sm" onClick={() => generateReport(r.case_id)} disabled={genBusy === r.case_id || r.evidence_count === 0}>
                        <FileDown size={12} /> {genBusy === r.case_id ? "…" : "Report"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

const selectStyle = {
  background: "var(--bg-inset)", border: "1px solid var(--border-soft)", color: "var(--text-primary)",
  padding: "9px 10px", borderRadius: "var(--radius-sm)", fontSize: 12.5,
};
