import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FolderKanban, Plus, X } from "lucide-react";
import api, { apiErrorMessage } from "../api";

export default function Cases() {
  const [cases, setCases] = useState(null);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api.get("/api/cases").then((res) => setCases(res.data)).catch((err) => setError(apiErrorMessage(err)));
  useEffect(load, []);

  const createCase = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/api/cases", { title, description });
      setTitle(""); setDescription(""); setShowForm(false);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!cases) return <div className="loading-wrap"><span className="spinner" /> Loading investigations…</div>;

  return (
    <div className="card">
      <div className="section-head">
        <h2>All Investigations</h2>
        <button className="btn btn-outline btn-sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <X size={13} /> : <Plus size={13} />} {showForm ? "Cancel" : "New Case"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={createCase} className="card" style={{ background: "var(--bg-inset)", marginBottom: 16 }}>
          <div className="field">
            <label>Case Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Suspicious login activity — HR fileshare" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional notes" />
          </div>
          <button className="btn btn-primary btn-sm" style={{ marginTop: 12 }} disabled={busy}>Create Case</button>
        </form>
      )}

      {cases.length === 0 ? (
        <div className="empty-state">
          <FolderKanban size={30} />
          <div className="title">No cases yet</div>
          <div>Upload evidence to automatically open a case, or create one manually.</div>
        </div>
      ) : (
        <table>
          <thead><tr><th>Case ID</th><th>Title</th><th>Investigator</th><th>Status</th></tr></thead>
          <tbody>
            {cases.map((c) => (
              <tr key={c.case_id}>
                <td className="mono">{c.case_id}</td>
                <td><Link to={`/cases/${c.case_id}`} className="link-inline">{c.title}</Link></td>
                <td>{c.investigator}</td>
                <td><span className="badge badge-neutral">{c.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
