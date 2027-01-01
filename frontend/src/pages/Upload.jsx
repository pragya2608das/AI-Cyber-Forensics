import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { UploadCloud, FileCheck2, AlertTriangle, Download, PlayCircle } from "lucide-react";
import api, { apiErrorMessage } from "../api";
import WorkflowStrip from "../components/WorkflowStrip";

const EVIDENCE_TYPES = ["Network Log", "System Log", "Authentication Log", "File Access Log", "Other"];

export default function Upload() {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [evidenceType, setEvidenceType] = useState(EVIDENCE_TYPES[0]);
  const [caseId, setCaseId] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [scenarios, setScenarios] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    api.get("/api/demo/scenarios").then((res) => setScenarios(res.data.available_scenarios)).catch(() => {});
  }, []);

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.[0]) setFile(e.dataTransfer.files[0]);
  };

  const downloadSample = async (scenario) => {
    const res = await api.get(`/api/demo/sample/${scenario}`, { responseType: "blob" });
    const blob = new File([res.data], `demo_${scenario}_sample.csv`, { type: "text/csv" });
    setFile(blob);
    setEvidenceType("Network Log");
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) { setError("Select or drop a file first."); return; }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("evidence_type", evidenceType);
      if (caseId.trim()) fd.append("case_id", caseId.trim());
      const res = await api.post("/api/evidence/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(res.data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const runAnalysis = async () => {
    if (!result) return;
    setBusy(true);
    try {
      await api.post(`/api/evidence/${result.evidence_id}/analyze`);
      navigate(`/investigation/${result.evidence_id}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <WorkflowStrip activeIndex={0} />

      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div className="card">
          <div className="card-title">Upload Digital Evidence</div>
          <div className="card-subtitle">Logs, CSV exports, network captures. Files are hashed and never executed.</div>

          <form onSubmit={submit}>
            <div
              className={`dropzone ${dragging ? "drag" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
            >
              <UploadCloud size={26} />
              {file ? (
                <div className="file-picked">{file.name} ({(file.size / 1024).toFixed(1)} KB)</div>
              ) : (
                <>
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 4 }}>Drop file here or click to browse</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>.csv .log .txt .json .pcap .evtx .zip — up to 50MB</div>
                </>
              )}
              <input
                ref={inputRef} type="file" hidden
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>

            <div className="grid grid-2" style={{ marginTop: 16 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Evidence Type</label>
                <select value={evidenceType} onChange={(e) => setEvidenceType(e.target.value)}>
                  {EVIDENCE_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Case ID (optional)</label>
                <input value={caseId} onChange={(e) => setCaseId(e.target.value)} placeholder="Leave blank to create new case" />
              </div>
            </div>

            {error && <div className="alert alert-error" style={{ marginTop: 16 }}><AlertTriangle size={15} /> {error}</div>}

            <button className="btn btn-primary btn-block" style={{ marginTop: 18 }} disabled={busy} type="submit">
              {busy ? "Processing…" : "Upload & Hash Evidence"}
            </button>
          </form>
        </div>

        <div>
          <div className="card">
            <div className="card-title">Demo Sample Evidence</div>
            <div className="card-subtitle">Synthetic scenario files to exercise the full AI pipeline</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {scenarios.map((s) => (
                <button key={s} className="btn btn-outline btn-sm" type="button" onClick={() => downloadSample(s)}>
                  <Download size={13} /> {s.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          {result && (
            <div className="card">
              <div className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <FileCheck2 size={16} color="var(--ok-green)" /> Evidence Uploaded Successfully
              </div>
              <table className="kv-table">
                <tbody>
                  <tr><td>Evidence ID</td><td className="mono">{result.evidence_id}</td></tr>
                  <tr><td>Case ID</td><td className="mono">{result.case_id}</td></tr>
                  <tr><td>File</td><td>{result.file_name}</td></tr>
                  <tr><td>SHA-256 Hash</td><td className="hash-text">{result.sha256_hash}</td></tr>
                  <tr><td>Integrity</td><td><span className="badge badge-VERIFIED">Verified ✓</span></td></tr>
                </tbody>
              </table>
              <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={runAnalysis} disabled={busy}>
                <PlayCircle size={15} /> Run AI Analysis Pipeline
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
