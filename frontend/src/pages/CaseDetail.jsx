import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { FileDown, ArrowLeft } from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge, StatusBadge } from "../components/Badges";

export default function CaseDetail() {
  const { caseId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reportInfo, setReportInfo] = useState(null);

  const load = () => api.get(`/api/cases/${caseId}`).then((res) => setData(res.data)).catch((err) => setError(apiErrorMessage(err)));
  useEffect(load, [caseId]);

  const generateReport = async () => {
    setBusy(true);
    try {
      const res = await api.post(`/api/reports/generate/${caseId}`);
      setReportInfo(res.data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const downloadReport = async () => {
    if (!reportInfo) return;
    const res = await api.get(`/api/reports/${reportInfo.report_id}/download`, { responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = reportInfo.file_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return <div className="loading-wrap"><span className="spinner" /> Loading case…</div>;

  const analysisFor = (evidenceId) => data.analyses.find((a) => a.evidence_id === evidenceId);

  return (
    <>
      <Link to="/cases" className="link-inline" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 16, fontSize: 12.5 }}>
        <ArrowLeft size={13} /> All investigations
      </Link>

      <div className="card">
        <div className="section-head">
          <div>
            <h2>{data.case.title}</h2>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }} className="mono">{data.case.case_id} · {data.case.investigator}</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={generateReport} disabled={busy}>
            <FileDown size={13} /> Generate Report
          </button>
        </div>
        {data.case.description && <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>{data.case.description}</p>}

        {reportInfo && (
          <div className="alert alert-success" style={{ marginTop: 8 }}>
            Report generated: {reportInfo.file_name} — <span className="link-inline" onClick={downloadReport}>download PDF</span>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">Evidence in this case</div>
        {data.evidence.length === 0 ? (
          <div className="empty-state">No evidence uploaded to this case yet.</div>
        ) : (
          <table>
            <thead><tr><th>Evidence</th><th>File</th><th>Integrity</th><th>Attack</th><th>Severity</th><th /></tr></thead>
            <tbody>
              {data.evidence.map((e) => {
                const a = analysisFor(e.evidence_id);
                return (
                  <tr key={e.evidence_id}>
                    <td className="mono">{e.evidence_id}</td>
                    <td>{e.file_name}</td>
                    <td><StatusBadge status={e.integrity_status} /></td>
                    <td>{a ? a.classification.attack_type : "—"}</td>
                    <td>{a ? <SeverityBadge severity={a.severity.severity} /> : "—"}</td>
                    <td>{a && <Link to={`/investigation/${e.evidence_id}`} className="link-inline" style={{ fontSize: 12 }}>View →</Link>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
