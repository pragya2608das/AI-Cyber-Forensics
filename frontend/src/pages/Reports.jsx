import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileText, Download, FileDown, RefreshCw, Search, Eye } from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge } from "../components/Badges";

const SORT_OPTIONS = [
  { key: "date_desc", label: "Newest first" },
  { key: "date_asc", label: "Oldest first" },
];

export default function Reports() {
  const [params] = useSearchParams();
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [caseId, setCaseId] = useState(params.get("case") || "");
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState("");
  const [attackFilter, setAttackFilter] = useState("All");
  const [sort, setSort] = useState("date_desc");

  const load = async () => {
    setRefreshing(true);
    try {
      const res = await api.get("/api/reports");
      setReports(res.data);
      setError("");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };
  useEffect(() => { load(); }, []);

  const generate = async (e) => {
    e.preventDefault();
    if (!caseId.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/reports/generate/${caseId.trim()}`);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const download = async (reportId, fileName) => {
    try {
      const res = await api.get(`/api/reports/${reportId}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const attackTypes = useMemo(() => {
    const set = new Set((reports || []).map((r) => r.attack_type).filter(Boolean));
    return ["All", ...Array.from(set)];
  }, [reports]);

  const filtered = useMemo(() => {
    if (!reports) return [];
    let out = reports.filter((r) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${r.report_id} ${r.case_id} ${r.case_name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (attackFilter !== "All" && r.attack_type !== attackFilter) return false;
      return true;
    });
    out = out.slice().sort((a, b) => {
      const da = a.generated_at || "", db = b.generated_at || "";
      return sort === "date_asc" ? da.localeCompare(db) : db.localeCompare(da);
    });
    return out;
  }, [reports, search, attackFilter, sort]);

  return (
    <>
      <div className="card">
        <div className="card-title">Generate Investigation Report</div>
        <div className="card-subtitle">Produces a PDF with case info, hash verification, classification, severity, SHAP explanation, timeline and recommendations</div>
        <form onSubmit={generate} style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0, flex: 1 }}>
            <label>Case ID</label>
            <input value={caseId} onChange={(e) => setCaseId(e.target.value)} placeholder="CASE1A8FC1" className="mono" />
          </div>
          <button className="btn btn-primary" disabled={busy} type="submit"><FileDown size={14} /> {busy ? "Generating…" : "Generate"}</button>
        </form>
        {error && <div className="alert alert-error" style={{ marginTop: 14 }}>{error}</div>}
      </div>

      <div className="card">
        <div className="section-head">
          <h2>Investigation Reports</h2>
          <button className="btn btn-outline btn-sm" onClick={load} disabled={refreshing}>
            <RefreshCw size={13} style={refreshing ? { animation: "spin 0.7s linear infinite" } : {}} /> Refresh
          </button>
        </div>

        {!reports ? (
          <div className="loading-wrap"><span className="spinner" /> Loading…</div>
        ) : reports.length === 0 ? (
          <div className="empty-state">
            <FileText size={30} />
            <div className="title">No reports generated yet</div>
            <div>Generate a report from a case above, or from an investigation's detail page.</div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
              <div style={{ position: "relative", flex: "1 1 220px" }}>
                <Search size={13} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search report ID, case ID, case name…"
                  style={{
                    width: "100%", background: "var(--bg-inset)", border: "1px solid var(--border-soft)",
                    color: "var(--text-primary)", padding: "10px 12px 10px 30px", borderRadius: "var(--radius-sm)", fontSize: 13.5,
                  }}
                />
              </div>
              <select value={attackFilter} onChange={(e) => setAttackFilter(e.target.value)} style={selectStyle}>
                {attackTypes.map((a) => <option key={a} value={a}>{a === "All" ? "All attack types" : a}</option>)}
              </select>
              <select value={sort} onChange={(e) => setSort(e.target.value)} style={selectStyle}>
                {SORT_OPTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state"><Search size={26} /><div className="title">No reports match your filters</div></div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      <th>Report ID</th><th>Case ID</th><th>Case Name</th><th>Attack Type</th>
                      <th>Severity</th><th>Generated Date</th><th>Generated By</th><th>Status</th><th />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={r.report_id}>
                        <td className="mono">{r.report_id}</td>
                        <td className="mono">{r.case_id}</td>
                        <td>{r.case_name || "—"}</td>
                        <td>{r.attack_type || "—"}</td>
                        <td><SeverityBadge severity={r.severity} /></td>
                        <td style={{ fontSize: 12, color: "var(--text-muted)" }}>{new Date(r.generated_at).toLocaleString()}</td>
                        <td>{r.generated_by}</td>
                        <td><span className="badge badge-neutral">{r.status}</span></td>
                        <td style={{ display: "flex", gap: 8, whiteSpace: "nowrap" }}>
                          <Link to={`/reports/${r.report_id}`} className="btn btn-outline btn-sm"><Eye size={12} /> View</Link>
                          <button className="btn btn-outline btn-sm" onClick={() => download(r.report_id, r.file_name)}>
                            <Download size={12} /> PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

const selectStyle = {
  background: "var(--bg-inset)", border: "1px solid var(--border-soft)", color: "var(--text-primary)",
  padding: "9px 10px", borderRadius: "var(--radius-sm)", fontSize: 12.5,
};
