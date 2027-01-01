import { useEffect, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";

export default function Settings() {
  const { user } = useAuth();
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api.get("/api/health").then((res) => setHealth(res.data)).catch(() => {});
  }, []);

  return (
    <div className="grid grid-2">
      <div className="card">
        <div className="card-title">Investigator Account</div>
        <table className="kv-table">
          <tbody>
            <tr><td>Username</td><td>{user?.username}</td></tr>
            <tr><td>Full name</td><td>{user?.full_name || "—"}</td></tr>
            <tr><td>Email</td><td>{user?.email}</td></tr>
            <tr><td>Role</td><td style={{ textTransform: "capitalize" }}>{user?.role}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="card">
        <div className="card-title">Platform Status</div>
        {!health ? (
          <div className="loading-wrap"><span className="spinner" /> Checking…</div>
        ) : (
          <table className="kv-table">
            <tbody>
              <tr><td>API Status</td><td><span className="badge badge-VERIFIED">{health.status}</span></td></tr>
              <tr><td>Database Mode</td><td className="mono">{health.database_mode}</td></tr>
              <tr><td>Demo Mode</td><td>{health.demo_mode ? "Enabled" : "Disabled"}</td></tr>
            </tbody>
          </table>
        )}
        <p style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 14, lineHeight: 1.6 }}>
          In demo mode, ML models are trained on a documented synthetic dataset. Accuracy figures
          reflect performance on synthetic data only and do not represent real-world forensic accuracy.
        </p>
      </div>
    </div>
  );
}
