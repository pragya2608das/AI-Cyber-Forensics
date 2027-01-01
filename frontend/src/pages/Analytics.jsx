import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from "recharts";
import api, { apiErrorMessage } from "../api";

const SEV_COLORS = { CRITICAL: "#ef4444", HIGH: "#f59e0b", MEDIUM: "#eab308", LOW: "#22c55e" };

export default function Analytics() {
  const [history, setHistory] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/cases/history/all"), api.get("/api/dashboard/stats")])
      .then(([h, s]) => { setHistory(h.data); setStats(s.data); })
      .catch((err) => setError(apiErrorMessage(err)));
  }, []);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!history || !stats) return <div className="loading-wrap"><span className="spinner" /> Loading analytics…</div>;

  const byDay = {};
  history.forEach((h) => {
    const day = new Date(h.analyzed_at).toLocaleDateString();
    byDay[day] = (byDay[day] || 0) + 1;
  });
  const trend = Object.entries(byDay).map(([date, count]) => ({ date, count }));

  const sevData = Object.entries(stats.severity_distribution || {}).map(([name, value]) => ({ name, value }));
  const attackData = Object.entries(stats.attack_distribution || {}).map(([name, value]) => ({ name, value }));

  return (
    <>
      <div className="card">
        <div className="card-title">Investigation Trends</div>
        <div className="card-subtitle">Evidence analyzed per day</div>
        {trend.length === 0 ? <Empty /> : (
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1a2540" vertical={false} />
                <XAxis dataKey="date" stroke="#5f6c88" fontSize={11} />
                <YAxis stroke="#5f6c88" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "#0c1220", border: "1px solid #1a2540", borderRadius: 8, fontSize: 12 }} />
                <Line type="monotone" dataKey="count" stroke="#2dd4ee" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-title">Severity Breakdown</div>
          {sevData.length === 0 ? <Empty /> : (
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sevData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a2540" horizontal={false} />
                  <XAxis type="number" stroke="#5f6c88" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" stroke="#5f6c88" fontSize={11} width={70} />
                  <Tooltip contentStyle={{ background: "#0c1220", border: "1px solid #1a2540", borderRadius: 8, fontSize: 12 }} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                    {sevData.map((d, i) => <Cell key={i} fill={SEV_COLORS[d.name] || "#3b6fee"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-title">Attack Type Frequency</div>
          {attackData.length === 0 ? <Empty /> : (
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attackData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a2540" vertical={false} />
                  <XAxis dataKey="name" stroke="#5f6c88" fontSize={10} interval={0} angle={-20} textAnchor="end" height={50} />
                  <YAxis stroke="#5f6c88" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#0c1220", border: "1px solid #1a2540", borderRadius: 8, fontSize: 12 }} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} fill="#2dd4ee" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Empty() {
  return <div style={{ padding: "30px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>No data yet — analyze some evidence first.</div>;
}
