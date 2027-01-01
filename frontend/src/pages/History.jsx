import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { History as HistoryIcon } from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge } from "../components/Badges";

export default function History() {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/api/cases/history/all").then((res) => setHistory(res.data)).catch((err) => setError(apiErrorMessage(err)));
  }, []);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!history) return <div className="loading-wrap"><span className="spinner" /> Loading history…</div>;

  return (
    <div className="card">
      <div className="card-title">Investigation History</div>
      <div className="card-subtitle">Complete record of every AI analysis run, most recent first</div>
      {history.length === 0 ? (
        <div className="empty-state">
          <HistoryIcon size={30} />
          <div className="title">No investigations yet</div>
          <div>Analyzed evidence will appear here.</div>
        </div>
      ) : (
        <table>
          <thead><tr><th>Case ID</th><th>Evidence</th><th>File</th><th>Attack</th><th>Severity</th><th>Confidence</th><th>Date</th><th /></tr></thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.evidence_id}>
                <td className="mono">{h.case_id}</td>
                <td className="mono">{h.evidence_id}</td>
                <td>{h.file_name}</td>
                <td>{h.attack_type}</td>
                <td><SeverityBadge severity={h.severity} /></td>
                <td>{h.confidence.toFixed(1)}%</td>
                <td style={{ fontSize: 12, color: "var(--text-muted)" }}>{new Date(h.analyzed_at).toLocaleString()}</td>
                <td><Link to={`/investigation/${h.evidence_id}`} className="link-inline" style={{ fontSize: 12 }}>View →</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
