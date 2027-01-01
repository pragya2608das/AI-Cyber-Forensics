import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Download, RefreshCw, FileText } from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge } from "../components/Badges";

export default function ReportPreview() {
  const { reportId } = useParams();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [regenBusy, setRegenBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = () => {
    api.get(`/api/reports/${reportId}`)
      .then((res) => setReport(res.data))
      .catch((err) => setError(apiErrorMessage(err)));
  };

  useEffect(() => { setReport(null); setError(""); load(); }, [reportId]);

  const download = () => {
    api.get(`/api/reports/${reportId}/download`, { responseType: "blob" }).then((res) => {
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${report.report_id}_${report.case_id}_report.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    }).catch((err) => setError(apiErrorMessage(err)));
  };

  const regenerate = async () => {
    setRegenBusy(true);
    setNotice("");
    try {
      const res = await api.post(`/api/reports/generate/${report.case_id}`);
      setNotice("New report generated.");
      window.location.href = `/reports/${res.data.report_id}`;
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setRegenBusy(false);
    }
  };

  if (error) {
    return <div className="alert alert-error">{error}. <Link to="/reports" className="link-inline">Back to reports</Link></div>;
  }
  if (!report) return <div className="loading-wrap"><span className="spinner" /> Loading report…</div>;

  return (
    <>
      <div className="card">
        <div className="section-head">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><FileText size={17} /> {report.case_name}</h2>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
              Report <span className="mono">{report.report_id}</span> · Case <span className="mono">{report.case_id}</span> · Generated {new Date(report.generated_date).toLocaleString()} by {report.generated_by}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link to="/reports" className="btn btn-outline btn-sm"><ArrowLeft size={13} /> Back</Link>
            <button className="btn btn-outline btn-sm" onClick={regenerate} disabled={regenBusy}>
              <RefreshCw size={13} /> {regenBusy ? "Generating…" : "Generate New Report"}
            </button>
            <button className="btn btn-primary btn-sm" onClick={download}><Download size={13} /> Download PDF</button>
          </div>
        </div>
        {notice && <div className="alert alert-success">{notice}</div>}

        <div className="grid grid-4">
          <Tile label="Attack Detected" value={report.executive_summary.attack_detected || "—"} />
          <Tile label="Confidence" value={report.executive_summary.confidence != null ? `${report.executive_summary.confidence.toFixed(1)}%` : "—"} />
          <Tile label="Severity" value={<SeverityBadge severity={report.executive_summary.severity} />} raw />
          <Tile label="Priority" value={report.executive_summary.priority || "—"} />
        </div>
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Case Information</div>
        <table className="kv-table">
          <tbody>
            <tr><td>Case ID</td><td>{report.case_information.case_id}</td></tr>
            <tr><td>Case Name</td><td>{report.case_information.case_name}</td></tr>
            <tr><td>Investigator</td><td>{report.case_information.investigator}</td></tr>
            <tr><td>Created</td><td>{new Date(report.case_information.created_at).toLocaleString()}</td></tr>
            <tr><td>Status</td><td>{report.case_information.status}</td></tr>
            <tr><td>Evidence Items</td><td>{report.case_information.evidence_count}</td></tr>
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Evidence &amp; Integrity Verification</div>
        <table>
          <thead><tr><th>File Name</th><th>Type</th><th>Size</th><th>SHA-256</th><th>Integrity</th></tr></thead>
          <tbody>
            {report.evidence_details.map((e) => (
              <tr key={e.evidence_id}>
                <td>{e.file_name}</td>
                <td>{e.evidence_type}</td>
                <td>{formatBytes(e.file_size_bytes)}</td>
                <td className="mono" style={{ fontSize: 11 }}>{e.sha256.slice(0, 20)}…</td>
                <td>{e.integrity_status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {report.attack_classification.primary_attack && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="card-title">AI Analysis &amp; Attack Classification</div>
          {Object.entries(report.attack_classification.alternative_predictions).map(([cls, pct]) => (
            <div className="shap-row" key={cls}>
              <div className="feat-name">{cls}</div>
              <div className="feat-bar-wrap">
                <div className="feat-bar" style={{ width: `${pct}%`, background: cls === report.attack_classification.primary_attack ? "var(--accent-cyan)" : "var(--border-strong)" }} />
              </div>
              <div className="feat-pct">{pct.toFixed(1)}%</div>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Severity</div>
        <p style={{ fontSize: 13.5 }}>{report.severity_analysis.recommended_action || "No severity result available."}</p>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.9, color: "var(--text-secondary)" }}>
          {report.severity_analysis.reasons.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      </div>

      {report.evidence_ranking.length > 0 && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="card-title">Evidence Ranking</div>
          <table>
            <thead><tr><th>Rank</th><th>Evidence</th><th>Importance</th></tr></thead>
            <tbody>
              {report.evidence_ranking.map((r) => (
                <tr key={r.evidence_id}><td>#{r.rank}</td><td>{r.file_name}</td><td>{r.importance_score}%</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {report.explainable_ai?.success && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="card-title">SHAP Explanation</div>
          {report.explainable_ai.top_features.map((f) => (
            <div className="shap-row" key={f.feature}>
              <div className="feat-name">{f.feature.replace(/_/g, " ")}</div>
              <div className="feat-bar-wrap"><div className="feat-bar" style={{ width: `${f.impact_percent}%`, background: f.direction === "increases" ? "var(--sev-critical)" : "var(--ok-green)" }} /></div>
              <div className="feat-pct">{f.impact_percent}%</div>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Incident Timeline</div>
        {report.incident_timeline.length === 0 ? <div className="card-subtitle">No timeline events.</div> : (
          <div className="timeline-list">
            {report.incident_timeline.map((t, i) => (
              <div className="timeline-item" key={i}>
                {t.timestamp && <div className="t-time">{new Date(t.timestamp).toLocaleString()}</div>}
                <div className="t-event">{t.event}</div>
                <div className="t-detail">{t.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Recommendations</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.9 }}>
          {report.recommendations.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      </div>

      <div className="card" style={{ marginTop: 20, marginBottom: 20 }}>
        <div className="card-title">Investigator Notes</div>
        <p style={{ fontSize: 13.5 }}>{report.investigator_notes || "No notes recorded."}</p>
      </div>
    </>
  );
}

function Tile({ label, value, raw }) {
  return (
    <div className="stat-card">
      <div className="label" style={{ marginBottom: 8 }}>{label}</div>
      {raw ? value : <div className="value" style={{ fontSize: 18 }}>{value}</div>}
    </div>
  );
}

function formatBytes(n) {
  if (!n) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1_000_000).toFixed(2)} MB`;
}
