import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FolderKanban, ShieldAlert, TriangleAlert, FileText, ArrowUpRight,
} from "lucide-react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts";
import api, { apiErrorMessage } from "../api";
import { SeverityBadge } from "../components/Badges";

const SEV_COLORS = { CRITICAL: "#ef4444", HIGH: "#f59e0b", MEDIUM: "#eab308", LOW: "#22c55e" };
const ATTACK_COLORS = ["#2dd4ee", "#3b6fee", "#8b5cf6", "#ef4444", "#f59e0b", "#22c55e"];

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/api/dashboard/stats")
      .then((res) => setStats(res.data))
      .catch((err) => setError(apiErrorMessage(err)));
  }, []);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!stats) return <div className="loading-wrap"><span className="spinner" /> Loading dashboard…</div>;

  const attackData = Object.entries(stats.attack_distribution || {}).map(([name, value]) => ({ name, value }));
  const sevData = Object.entries(stats.severity_distribution || {}).map(([name, value]) => ({ name, value }));

  const cards = [
    { label: "Total Cases", value: stats.total_cases, icon: FolderKanban, color: "var(--accent-cyan)", bg: "rgba(45,212,238,0.12)" },
    { label: "Critical Cases", value: stats.critical_cases, icon: ShieldAlert, color: "var(--sev-critical)", bg: "var(--sev-critical-bg)" },
    { label: "High Risk", value: stats.high_risk_cases, icon: TriangleAlert, color: "var(--sev-high)", bg: "var(--sev-high-bg)" },
    { label: "Reports Generated", value: stats.reports_generated, icon: FileText, color: "var(--ok-green)", bg: "var(--ok-green-bg)" },
  ];

  return (
    <>
      <div className="grid grid-4">
        {cards.map((c) => (
          <div className="stat-card" key={c.label}>
            <div className="icon-wrap" style={{ background: c.bg, color: c.color }}>
              <c.icon size={17} />
            </div>
            <div className="value">{c.value}</div>
            <div className="label">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-title">Attack Distribution</div>
          <div className="card-subtitle">Classified attack types across all analyzed evidence</div>
          {attackData.length === 0 ? (
            <EmptyMini text="No evidence analyzed yet" />
          ) : (
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={attackData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                    {attackData.map((_, i) => <Cell key={i} fill={ATTACK_COLORS[i % ATTACK_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#0c1220", border: "1px solid #1a2540", borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <Legend items={attackData.map((d, i) => ({ name: d.name, color: ATTACK_COLORS[i % ATTACK_COLORS.length] }))} />
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">Severity Distribution</div>
          <div className="card-subtitle">Rule-based severity outcomes for analyzed evidence</div>
          {sevData.length === 0 ? (
            <EmptyMini text="No evidence analyzed yet" />
          ) : (
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sevData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a2540" vertical={false} />
                  <XAxis dataKey="name" stroke="#5f6c88" fontSize={11} />
                  <YAxis stroke="#5f6c88" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#0c1220", border: "1px solid #1a2540", borderRadius: 8, fontSize: 12 }} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {sevData.map((d, i) => <Cell key={i} fill={SEV_COLORS[d.name] || "#3b6fee"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="section-head">
          <h2>Recent Investigations</h2>
          <Link to="/history" className="link-inline" style={{ fontSize: 12.5, display: "flex", alignItems: "center", gap: 4 }}>
            View all <ArrowUpRight size={13} />
          </Link>
        </div>
        {stats.recent_investigations.length === 0 ? (
          <EmptyMini text="Upload evidence and run analysis to see investigations here" />
        ) : (
          <table>
            <thead>
              <tr><th>Case ID</th><th>Evidence</th><th>Attack</th><th>Severity</th><th>Confidence</th><th>Status</th><th>Date</th><th /></tr>
            </thead>
            <tbody>
              {stats.recent_investigations.map((r) => (
                <tr key={r.evidence_id}>
                  <td className="mono">{r.case_id}</td>
                  <td className="mono">{r.evidence_id}</td>
                  <td>{r.attack_type}</td>
                  <td><SeverityBadge severity={r.severity} /></td>
                  <td>{r.confidence?.toFixed(1)}%</td>
                  <td><span className="badge badge-neutral">{r.status}</span></td>
                  <td style={{ color: "var(--text-muted)", fontSize: 12 }}>{new Date(r.date).toLocaleString()}</td>
                  <td>
                    <Link to={`/investigation/${r.evidence_id}`} className="link-inline" style={{ fontSize: 12 }}>View →</Link>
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

function Legend({ items }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center", marginTop: 6 }}>
      {items.map((it) => (
        <span key={it.name} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--text-secondary)" }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: it.color, display: "inline-block" }} />
          {it.name}
        </span>
      ))}
    </div>
  );
}

function EmptyMini({ text }) {
  return <div style={{ padding: "30px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>{text}</div>;
}
