import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  AlertOctagon, Fingerprint, Activity, ListOrdered, Brain, GitBranch, FileDown,
} from "lucide-react";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge, StatusBadge } from "../components/Badges";
import WorkflowStrip from "../components/WorkflowStrip";

const SEV_ORDER = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const SEV_COLOR = { LOW: "var(--sev-low)", MEDIUM: "var(--sev-medium)", HIGH: "var(--sev-high)", CRITICAL: "var(--sev-critical)" };

const TABS = [
  { key: "overview", label: "Overview", icon: Activity },
  { key: "classification", label: "Classification", icon: Fingerprint },
  { key: "severity", label: "Severity", icon: AlertOctagon },
  { key: "ranking", label: "Evidence Ranking", icon: ListOrdered },
  { key: "explain", label: "AI Explanation", icon: Brain },
  { key: "timeline", label: "Timeline", icon: GitBranch },
];

export default function Investigation() {
  const { evidenceId } = useParams();
  const [analysis, setAnalysis] = useState(null);
  const [ranking, setRanking] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("overview");

  useEffect(() => {
    setAnalysis(null);
    setError("");
    api.get(`/api/evidence/${evidenceId}/analysis`)
      .then((res) => {
        setAnalysis(res.data);
        return api.get(`/api/evidence/ranking/${res.data.case_id}`);
      })
      .then((res) => setRanking(res.data))
      .catch((err) => setError(apiErrorMessage(err)));
  }, [evidenceId]);

  if (error) {
    return (
      <div className="alert alert-error">
        {error}. <Link to="/evidence" className="link-inline">Go to evidence list</Link>
      </div>
    );
  }
  if (!analysis) return <div className="loading-wrap"><span className="spinner" /> Loading investigation…</div>;

  const { classification, severity, anomaly, explanation, timeline } = analysis;

  return (
    <>
      <WorkflowStrip activeIndex={7} />

      <div className="card">
        <div className="section-head">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              Incident Analysis Result
            </h2>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
              {analysis.file_name} · <span className="mono">{analysis.evidence_id}</span> · case <span className="mono">{analysis.case_id}</span>
            </div>
          </div>
          <Link to={`/reports?case=${analysis.case_id}`} className="btn btn-primary btn-sm">
            <FileDown size={13} /> Generate Report
          </Link>
        </div>

        <div className="grid grid-4">
          <SummaryTile label="Attack Detected" value={classification.attack_type} accent="var(--accent-cyan)" />
          <SummaryTile label="Confidence" value={`${classification.confidence.toFixed(1)}%`} accent="var(--accent-blue)" />
          <SummaryTile label="Severity" value={<SeverityBadge severity={severity.severity} />} accent={SEV_COLOR[severity.severity]} raw />
          <SummaryTile label="Anomaly Result" value={<StatusBadge status={anomaly.result} />} accent="var(--ok-green)" raw />
        </div>
      </div>

      <div className="tabs" style={{ marginTop: 20 }}>
        {TABS.map((t) => (
          <button key={t.key} className={`tab-btn ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><t.icon size={13} /> {t.label}</span>
          </button>
        ))}
      </div>

      {tab === "overview" && <OverviewTab analysis={analysis} />}
      {tab === "classification" && <ClassificationTab classification={classification} />}
      {tab === "severity" && <SeverityTab severity={severity} anomaly={anomaly} />}
      {tab === "ranking" && <RankingTab ranking={ranking} evidenceId={evidenceId} />}
      {tab === "explain" && <ExplainTab explanation={explanation} />}
      {tab === "timeline" && <TimelineTab timeline={timeline} />}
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

function OverviewTab({ analysis }) {
  const { features, severity } = analysis;
  return (
    <div className="grid grid-2">
      <div className="card">
        <div className="card-title">Priority</div>
        <div className="card-subtitle">Recommended investigator response</div>
        <p style={{ fontSize: 13.5, lineHeight: 1.6 }}>{severity.recommended_action}</p>
      </div>
      <div className="card">
        <div className="card-title">Extracted Features</div>
        <div className="card-subtitle">Raw signal used by the ML pipeline</div>
        <table className="kv-table">
          <tbody>
            {Object.entries(features).map(([k, v]) => (
              <tr key={k}><td>{k.replace(/_/g, " ")}</td><td>{typeof v === "number" ? v.toFixed(2) : v}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ClassificationTab({ classification }) {
  return (
    <div className="card">
      <div className="card-title">Detected Attack: {classification.attack_type}</div>
      <div className="card-subtitle">Model: {classification.model}</div>
      {Object.entries(classification.class_probabilities).map(([cls, pct]) => (
        <div className="shap-row" key={cls}>
          <div className="feat-name">{cls}</div>
          <div className="feat-bar-wrap">
            <div className="feat-bar" style={{ width: `${pct}%`, background: cls === classification.attack_type ? "var(--accent-cyan)" : "var(--border-strong)" }} />
          </div>
          <div className="feat-pct">{pct.toFixed(1)}%</div>
        </div>
      ))}
    </div>
  );
}

function SeverityTab({ severity, anomaly }) {
  const idx = SEV_ORDER.indexOf(severity.severity);
  return (
    <div className="grid grid-2">
      <div className="card">
        <div className="card-title">Severity Prediction</div>
        <div className="card-subtitle">Rule-based, fully transparent scoring (0–100)</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
          {SEV_ORDER.map((s, i) => (
            <div key={s} style={{ flex: 1, textAlign: "center" }}>
              <div style={{ height: 8, borderRadius: 20, background: i <= idx ? SEV_COLOR[s] : "var(--bg-inset)", border: "1px solid var(--border-soft)", marginBottom: 6 }} />
              <div style={{ fontSize: 10.5, color: i === idx ? SEV_COLOR[s] : "var(--text-muted)", fontWeight: i === idx ? 700 : 500 }}>{s}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 26, fontWeight: 800, color: SEV_COLOR[severity.severity] }}>{severity.severity}</div>
        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Score: {severity.severity_score}/100 · Anomaly: {anomaly.anomaly_score}/100</div>
      </div>
      <div className="card">
        <div className="card-title">Scoring Rationale</div>
        <div className="card-subtitle">Every contributing rule, in order applied</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.9, color: "var(--text-secondary)" }}>
          {severity.reasons.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      </div>
    </div>
  );
}

function RankingTab({ ranking, evidenceId }) {
  if (!ranking) return <div className="loading-wrap"><span className="spinner" /> Loading ranking…</div>;
  return (
    <div className="card">
      <div className="card-title">Evidence Priority Ranking</div>
      <div className="card-subtitle">Combines anomaly score, classifier confidence and severity into one importance score</div>
      <table>
        <thead><tr><th>Rank</th><th>Evidence</th><th>Importance</th><th>Severity</th><th /></tr></thead>
        <tbody>
          {ranking.map((r) => (
            <tr key={r.evidence_id} style={r.evidence_id === evidenceId ? { background: "rgba(45,212,238,0.06)" } : {}}>
              <td style={{ fontWeight: 700, fontFamily: "var(--font-mono)" }}>#{r.rank}</td>
              <td>{r.file_name}</td>
              <td>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div className="meter" style={{ width: 100 }}><div style={{ width: `${r.importance_score}%`, background: "var(--accent-cyan)" }} /></div>
                  <span className="mono" style={{ fontSize: 12 }}>{r.importance_score}%</span>
                </div>
              </td>
              <td><SeverityBadge severity={r.severity} /></td>
              <td><Link to={`/investigation/${r.evidence_id}`} className="link-inline" style={{ fontSize: 12 }}>View</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExplainTab({ explanation }) {
  if (!explanation.success) {
    return <div className="alert alert-error">SHAP explanation unavailable: {explanation.error}</div>;
  }
  const max = Math.max(...explanation.top_features.map((f) => f.impact_percent), 1);
  return (
    <div className="card">
      <div className="card-title">Why was this classified as {explanation.predicted_class}?</div>
      <div className="card-subtitle">{explanation.method} — real per-sample SHAP values from the trained classifier</div>
      {explanation.top_features.map((f) => (
        <div className="shap-row" key={f.feature}>
          <div className="feat-name">{f.feature.replace(/_/g, " ")}</div>
          <div className="feat-bar-wrap">
            <div
              className="feat-bar"
              style={{
                width: `${(f.impact_percent / max) * 100}%`,
                background: f.direction === "increases" ? "var(--sev-critical)" : "var(--ok-green)",
              }}
            />
          </div>
          <div className="feat-pct">{f.direction === "increases" ? "+" : "−"}{f.impact_percent}%</div>
        </div>
      ))}
    </div>
  );
}

function TimelineTab({ timeline }) {
  return (
    <div className="card">
      <div className="card-title">Attack Timeline</div>
      <div className="card-subtitle">Reconstructed from behavioral signals present in the evidence</div>
      <div className="timeline-list">
        {timeline.map((t, i) => (
          <div className="timeline-item" key={i}>
            <div className="t-event">{t.event}</div>
            <div className="t-detail">{t.detail}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
