import { useCallback, useEffect, useState, Fragment } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft, FileDown, ShieldCheck, RefreshCw, Brain, Save, PlayCircle,
  ListOrdered, GitBranch, AlertTriangle, Fingerprint,
} from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge, StatusBadge } from "../components/Badges";

const SEV_ORDER = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const SEV_COLOR = { LOW: "var(--sev-low)", MEDIUM: "var(--sev-medium)", HIGH: "var(--sev-high)", CRITICAL: "var(--sev-critical)" };

export default function InvestigationDetail() {
  const { caseId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null); // 'verify' | 'analyze' | 'report' | null
  const [notice, setNotice] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);
  const [verifyResults, setVerifyResults] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/api/investigations/${caseId}`);
      setData(res.data);
      setNotesDraft(res.data.notes.notes || "");
      setError("");
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }, [caseId]);

  useEffect(() => { setData(null); load(); }, [load]);

  if (error) {
    return (
      <div className="alert alert-error">
        {error}. <Link to="/investigations" className="link-inline">Back to investigations</Link>
      </div>
    );
  }
  if (!data) return <div className="loading-wrap"><span className="spinner" /> Loading investigation…</div>;

  const { case: kase, evidence, analyses, summary, ranking, timeline, notes } = data;
  const primary = analyses.length
    ? analyses.slice().sort((a, b) => {
        const sr = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
        return (sr[b.severity.severity] - sr[a.severity.severity]) || (b.classification.confidence - a.classification.confidence);
      })[0]
    : null;

  const runAction = async (action) => {
    if (busy) return;
    setBusy(action);
    setNotice("");
    setError("");
    try {
      if (action === "verify") {
        const res = await api.post(`/api/investigations/${caseId}/verify-evidence`);
        setNotice(`Verified ${res.data.results.length} evidence item(s).`);
        await load();
      } else if (action === "analyze") {
        const res = await api.post(`/api/investigations/${caseId}/analyze`);
        setNotice(res.data.newly_analyzed
          ? `AI analysis complete on ${res.data.newly_analyzed} evidence item(s).`
          : "All evidence in this case is already analyzed.");
        await load();
      } else if (action === "report") {
        const res = await api.post(`/api/reports/generate/${caseId}`);
        setNotice(<>Report generated. <Link to={`/reports/${res.data.report_id}`} className="link-inline">View report →</Link></>);
      }
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const saveNotes = async () => {
    setNotesSaving(true);
    setError("");
    try {
      await api.put(`/api/investigations/${caseId}/notes`, { notes: notesDraft });
      setNotice("Notes saved.");
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setNotesSaving(false);
    }
  };

  const verifyOne = async (evidenceId) => {
    setVerifyingId(evidenceId);
    try {
      const res = await api.post(`/api/evidence/${evidenceId}/verify`);
      setVerifyResults((prev) => ({ ...(prev || {}), [evidenceId]: res.data }));
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <>
      {/* Header */}
      <div className="card">
        <div className="section-head">
          <div>
            <h2>Investigation</h2>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
              Case ID: <span className="mono">{kase.case_id}</span> &nbsp;·&nbsp; Status: <span className="badge badge-neutral">{kase.status}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link to="/investigations" className="btn btn-outline btn-sm"><ArrowLeft size={13} /> Back to Investigations</Link>
            <button className="btn btn-primary btn-sm" onClick={() => runAction("report")} disabled={!!busy || evidence.length === 0}>
              <FileDown size={13} /> {busy === "report" ? "Generating…" : "Generate Report"}
            </button>
          </div>
        </div>

        {notice && <div className="alert alert-success">{notice}</div>}

        {/* SECTION 1 — Incident Summary */}
        <div className="grid grid-4">
          <SummaryTile label="Attack Detected" value={summary.attack_type || "—"} accent="var(--accent-cyan)" />
          <SummaryTile label="Confidence" value={summary.confidence != null ? `${summary.confidence.toFixed(1)}%` : "—"} accent="var(--accent-blue)" />
          <SummaryTile label="Severity" value={<SeverityBadge severity={summary.severity} />} raw />
          <SummaryTile label="Investigation Status" value={summary.investigation_status} accent="var(--ok-green)" />
        </div>
        {summary.priority && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--text-muted)" }}>
            Recommended priority: <b style={{ color: "var(--text-primary)" }}>{summary.priority}</b>
          </div>
        )}
      </div>

      {/* SECTION 2 — Evidence */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Evidence</div>
        <div className="card-subtitle">All evidence collected for this case, with SHA-256 chain-of-custody integrity</div>
        {evidence.length === 0 ? (
          <div className="empty-state"><div className="title">No evidence uploaded to this case yet</div></div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Evidence ID</th><th>File Name</th><th>Type</th><th>Size</th><th>SHA-256</th><th>Integrity</th><th /></tr></thead>
              <tbody>
                {evidence.map((e) => (
                  <Fragment key={e.evidence_id}>
                    <tr>
                      <td className="mono">{e.evidence_id}</td>
                      <td>{e.file_name}</td>
                      <td>{e.evidence_type}</td>
                      <td>{formatBytes(e.file_size_bytes)}</td>
                      <td className="mono" style={{ fontSize: 11 }}>{e.original_hash.slice(0, 16)}…</td>
                      <td><StatusBadge status={e.integrity_status} /></td>
                      <td style={{ display: "flex", gap: 8, whiteSpace: "nowrap" }}>
                        {e.analyzed && (
                          <Link to={`/investigation/${e.evidence_id}`} className="link-inline" style={{ fontSize: 12 }}>View Evidence</Link>
                        )}
                        <button className="btn btn-outline btn-sm" onClick={() => verifyOne(e.evidence_id)} disabled={verifyingId === e.evidence_id}>
                          <ShieldCheck size={12} /> {verifyingId === e.evidence_id ? "…" : "Verify Integrity"}
                        </button>
                      </td>
                    </tr>
                    {verifyResults?.[e.evidence_id] && (
                      <tr>
                        <td colSpan={7}>
                          <VerifyPanel result={verifyResults[e.evidence_id]} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {primary && (
        <>
          {/* SECTION 3 — Attack Classification */}
          <div className="card" style={{ marginTop: 20 }}>
            <div className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Fingerprint size={15} /> AI Attack Classification
            </div>
            <div className="card-subtitle">
              Primary evidence: {primary.file_name} · Detected Attack: <b>{primary.classification.attack_type}</b> · Confidence: <b>{primary.classification.confidence.toFixed(1)}%</b>
            </div>
            {Object.entries(primary.classification.class_probabilities).map(([cls, pct]) => (
              <div className="shap-row" key={cls}>
                <div className="feat-name">{cls}</div>
                <div className="feat-bar-wrap">
                  <div className="feat-bar" style={{ width: `${pct}%`, background: cls === primary.classification.attack_type ? "var(--accent-cyan)" : "var(--border-strong)" }} />
                </div>
                <div className="feat-pct">{pct.toFixed(1)}%</div>
              </div>
            ))}
          </div>

          {/* SECTION 4 — Anomaly Detection */}
          <div className="card" style={{ marginTop: 20 }}>
            <div className="card-title">Anomaly Detection</div>
            <div className="grid grid-3">
              <SummaryTile label="Activity Status" value={<StatusBadge status={primary.anomaly.result} />} raw />
              <SummaryTile label="Anomaly Score" value={`${primary.anomaly.anomaly_score}%`} accent="var(--accent-blue)" />
              <SummaryTile label="Detection Method" value="Autoencoder" accent="var(--text-secondary)" />
            </div>
          </div>

          {/* SECTION 5 — Severity Prediction */}
          <div className="card" style={{ marginTop: 20 }}>
            <div className="card-title">Severity Prediction</div>
            <div style={{ display: "flex", gap: 6, margin: "14px 0" }}>
              {SEV_ORDER.map((s, i) => {
                const idx = SEV_ORDER.indexOf(primary.severity.severity);
                return (
                  <div key={s} style={{ flex: 1, textAlign: "center" }}>
                    <div style={{ height: 8, borderRadius: 20, background: i <= idx ? SEV_COLOR[s] : "var(--bg-inset)", border: "1px solid var(--border-soft)", marginBottom: 6 }} />
                    <div style={{ fontSize: 10.5, color: i === idx ? SEV_COLOR[s] : "var(--text-muted)", fontWeight: i === idx ? 700 : 500 }}>{s}</div>
                  </div>
                );
              })}
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: SEV_COLOR[primary.severity.severity] }}>{primary.severity.severity}</div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 10 }}>Recommended Action: {primary.severity.recommended_action}</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.9, color: "var(--text-secondary)" }}>
              {primary.severity.reasons.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>
        </>
      )}

      {/* SECTION 6 — Evidence Priority Ranking */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><ListOrdered size={15} /> Evidence Priority Ranking</div>
        {ranking.length === 0 ? (
          <div className="card-subtitle">No ranked evidence yet — run AI analysis first.</div>
        ) : (
          <table>
            <thead><tr><th>Rank</th><th>Evidence</th><th>Importance</th><th>Severity Relevance</th></tr></thead>
            <tbody>
              {ranking.map((r) => (
                <tr key={r.evidence_id}>
                  <td style={{ fontWeight: 700, fontFamily: "var(--font-mono)" }}>#{r.rank}</td>
                  <td>{r.file_name}</td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div className="meter" style={{ width: 100 }}><div style={{ width: `${r.importance_score}%`, background: "var(--accent-cyan)" }} /></div>
                      <span className="mono" style={{ fontSize: 12 }}>{r.importance_score}%</span>
                    </div>
                  </td>
                  <td><SeverityBadge severity={r.severity} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* SECTION 7 — Explainable AI */}
      {primary && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><Brain size={15} /> Why did the AI make this prediction?</div>
          {primary.explanation.success ? (
            <>
              <div className="card-subtitle">{primary.explanation.method} — real per-sample SHAP values from the trained classifier</div>
              {primary.explanation.top_features.map((f) => {
                const max = Math.max(...primary.explanation.top_features.map((ff) => ff.impact_percent), 1);
                return (
                  <div className="shap-row" key={f.feature}>
                    <div className="feat-name">{f.feature.replace(/_/g, " ")}</div>
                    <div className="feat-bar-wrap">
                      <div className="feat-bar" style={{ width: `${(f.impact_percent / max) * 100}%`, background: f.direction === "increases" ? "var(--sev-critical)" : "var(--ok-green)" }} />
                    </div>
                    <div className="feat-pct">{f.direction === "increases" ? "+" : "−"}{f.impact_percent}%</div>
                  </div>
                );
              })}
            </>
          ) : (
            <div className="alert alert-error">SHAP explanation unavailable: {primary.explanation.error}. No values are fabricated.</div>
          )}
        </div>
      )}

      {/* SECTION 8 — Incident Timeline */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><GitBranch size={15} /> Attack Timeline</div>
        {timeline.length === 0 ? (
          <div className="empty-state"><div className="title">No timeline events yet</div><div>Run AI analysis to reconstruct the incident timeline.</div></div>
        ) : (
          <div className="timeline-list">
            {timeline.map((t, i) => (
              <div className="timeline-item" key={i}>
                {t.timestamp && <div className="t-time">{new Date(t.timestamp).toLocaleString()}</div>}
                <div className="t-event">{t.event}</div>
                <div className="t-detail">{t.detail} {t.file_name ? `· ${t.file_name}` : ""}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 9 — Investigator Notes */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Investigator Notes</div>
        <textarea
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          placeholder="Add investigation notes…"
          rows={5}
          style={{
            width: "100%", background: "var(--bg-inset)", border: "1px solid var(--border-soft)",
            color: "var(--text-primary)", padding: 12, borderRadius: "var(--radius-sm)", fontSize: 13.5, fontFamily: "inherit", resize: "vertical",
          }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
            Created By: {notes.created_by || "—"} &nbsp;·&nbsp; Last Updated: {notes.updated_at ? new Date(notes.updated_at).toLocaleString() : "—"}
            {notes.notes_updated_by && <> &nbsp;·&nbsp; Last Updated By: {notes.notes_updated_by}</>}
          </div>
          <button className="btn btn-primary btn-sm" onClick={saveNotes} disabled={notesSaving}>
            <Save size={13} /> {notesSaving ? "Saving…" : "Save Notes"}
          </button>
        </div>
      </div>

      {/* SECTION 10 — Investigation Actions */}
      <div className="card" style={{ marginTop: 20, marginBottom: 20 }}>
        <div className="card-title">Investigation Actions</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-outline btn-sm" onClick={() => runAction("verify")} disabled={!!busy || evidence.length === 0}>
            <ShieldCheck size={13} /> {busy === "verify" ? "Verifying…" : "Verify All Evidence"}
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => runAction("analyze")} disabled={!!busy || evidence.length === 0}>
            <PlayCircle size={13} /> {busy === "analyze" ? "Analyzing…" : "Run AI Analysis"}
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => runAction("report")} disabled={!!busy || evidence.length === 0}>
            <FileDown size={13} /> {busy === "report" ? "Generating…" : "Generate Report"}
          </button>
          <button className="btn btn-outline btn-sm" onClick={load} disabled={!!busy}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>
    </>
  );
}

function SummaryTile({ label, value, accent, raw }) {
  return (
    <div className="stat-card">
      <div className="label" style={{ marginBottom: 8 }}>{label}</div>
      {raw ? value : <div className="value" style={{ color: accent, fontSize: 18 }}>{value}</div>}
    </div>
  );
}

function VerifyPanel({ result }) {
  const ok = result.integrity_status === "VERIFIED";
  return (
    <div style={{
      padding: 14, borderRadius: "var(--radius-sm)", background: "var(--bg-inset)",
      border: `1px solid ${ok ? "rgba(16,224,160,0.3)" : "rgba(239,68,68,0.3)"}`, marginBottom: 4,
    }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>Evidence Verification — {result.file_name}</div>
      <table className="kv-table">
        <tbody>
          <tr><td>Original SHA-256</td><td className="mono" style={{ fontSize: 11 }}>{result.original_hash}</td></tr>
          <tr><td>Current SHA-256</td><td className="mono" style={{ fontSize: 11 }}>{result.current_hash || "(file missing)"}</td></tr>
          <tr>
            <td>Status</td>
            <td>
              {ok
                ? <span style={{ color: "var(--ok-green)" }}><ShieldCheck size={13} style={{ verticalAlign: "-2px" }} /> Evidence Not Modified</span>
                : <span style={{ color: "var(--sev-critical)" }}><AlertTriangle size={13} style={{ verticalAlign: "-2px" }} /> {result.integrity_status === "MISSING" ? "Evidence File Missing" : "Evidence Integrity Compromised"}</span>}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function formatBytes(n) {
  if (!n) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1_000_000).toFixed(2)} MB`;
}
