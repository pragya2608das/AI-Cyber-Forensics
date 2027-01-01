import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, FileSearch, RefreshCw, UploadCloud } from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { StatusBadge } from "../components/Badges";

export default function EvidenceVerification() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  const load = () => {
    api.get("/api/evidence").then((res) => setItems(res.data)).catch((err) => setError(apiErrorMessage(err)));
  };

  useEffect(load, []);

  const verify = async (evidenceId) => {
    setVerifying(evidenceId);
    setLastResult(null);
    try {
      const res = await api.post(`/api/evidence/${evidenceId}/verify`);
      setLastResult(res.data);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setVerifying(null);
    }
  };

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!items) return <div className="loading-wrap"><span className="spinner" /> Loading evidence…</div>;

  return (
    <>
      {lastResult && (
        <div className="card" style={{ borderColor: lastResult.integrity_status === "VERIFIED" ? "rgba(16,224,160,0.3)" : "rgba(239,68,68,0.35)" }}>
          <div className="card-title">Evidence Verification — {lastResult.file_name}</div>
          <table className="kv-table">
            <tbody>
              <tr><td>Original Hash</td><td className="hash-text">{lastResult.original_hash}</td></tr>
              <tr><td>Current Hash</td><td className="hash-text">{lastResult.current_hash}</td></tr>
              <tr><td>Status</td><td><StatusBadge status={lastResult.integrity_status} /></td></tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="card">
        <div className="section-head">
          <h2>Collected Evidence</h2>
          <Link to="/upload" className="btn btn-outline btn-sm"><UploadCloud size={13} /> Upload new</Link>
        </div>

        {items.length === 0 ? (
          <div className="empty-state">
            <FileSearch size={30} />
            <div className="title">No evidence collected yet</div>
            <div>Upload evidence to begin the forensic workflow.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr><th>Evidence ID</th><th>File</th><th>Case</th><th>Type</th><th>Integrity</th><th>Analyzed</th><th /></tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.evidence_id}>
                  <td className="mono">{e.evidence_id}</td>
                  <td>{e.file_name}</td>
                  <td className="mono">{e.case_id}</td>
                  <td>{e.evidence_type}</td>
                  <td><StatusBadge status={e.integrity_status} /></td>
                  <td>
                    {e.analyzed
                      ? <span className="badge badge-VERIFIED">Analyzed</span>
                      : <span className="badge badge-neutral">Pending</span>}
                  </td>
                  <td style={{ display: "flex", gap: 8 }}>
                    <button className="btn btn-outline btn-sm" onClick={() => verify(e.evidence_id)} disabled={verifying === e.evidence_id}>
                      {verifying === e.evidence_id
                        ? <RefreshCw size={12} className="mono" style={{ animation: "spin 0.7s linear infinite" }} />
                        : <ShieldCheck size={12} />}
                      Verify
                    </button>
                    {e.analyzed && (
                      <Link to={`/investigation/${e.evidence_id}`} className="link-inline" style={{ fontSize: 12, alignSelf: "center" }}>
                        View →
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
