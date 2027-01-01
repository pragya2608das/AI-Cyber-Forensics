import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldHalf, Loader2, AlertTriangle } from "lucide-react";
import { useAuth } from "../context/AuthContext";

function randomHexLines(rows, cols) {
  const chars = "0123456789abcdef";
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let c = 0; c < cols; c++) {
      line += chars[Math.floor(Math.random() * chars.length)];
      if (c % 8 === 7) line += " ";
    }
    lines.push(line);
  }
  return lines.join("\n");
}

export default function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", password: "", email: "", full_name: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const hexField = useMemo(() => randomHexLines(30, 60), []);

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    if (mode === "login") {
      const res = await login(form.username, form.password);
      setBusy(false);
      if (res.ok) navigate("/dashboard");
      else setError(res.error);
    } else {
      const res = await register({
        username: form.username,
        password: form.password,
        email: form.email,
        full_name: form.full_name,
        role: "investigator",
      });
      setBusy(false);
      if (res.ok) {
        setMode("login");
        setNotice("Account created. Sign in to continue.");
      } else {
        setError(res.error);
      }
    }
  };

  return (
    <div className="login-shell">
      <div className="login-hexdrift" aria-hidden="true">{hexField}</div>
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <div className="brand-mark"><ShieldHalf size={22} /></div>
          <h1>AI Cyber Triage</h1>
          <p>digital forensics &amp; attack classification</p>
        </div>

        {error && (
          <div className="alert alert-error"><AlertTriangle size={15} style={{ flexShrink: 0 }} /> {error}</div>
        )}
        {notice && <div className="alert alert-success">{notice}</div>}

        <div className="field">
          <label>Investigator username</label>
          <input value={form.username} onChange={update("username")} required minLength={3} placeholder="analyst1" autoFocus />
        </div>

        {mode === "register" && (
          <>
            <div className="field">
              <label>Full name</label>
              <input value={form.full_name} onChange={update("full_name")} placeholder="Jordan Reyes" />
            </div>
            <div className="field">
              <label>Email</label>
              <input type="email" value={form.email} onChange={update("email")} required placeholder="analyst@agency.gov" />
            </div>
          </>
        )}

        <div className="field">
          <label>Password</label>
          <input type="password" value={form.password} onChange={update("password")} required minLength={8} placeholder="••••••••" />
        </div>

        <button className="btn btn-primary btn-block" disabled={busy} type="submit">
          {busy && <Loader2 size={14} className="mono" style={{ animation: "spin 0.7s linear infinite" }} />}
          {mode === "login" ? "Sign in to console" : "Create investigator account"}
        </button>

        <div className="toggle-row">
          {mode === "login" ? (
            <>No account yet? <button type="button" onClick={() => { setMode("register"); setError(""); }}>Register</button></>
          ) : (
            <>Already registered? <button type="button" onClick={() => { setMode("login"); setError(""); }}>Sign in</button></>
          )}
        </div>

        <div className="demo-hint">
          DEMO_MODE=true — create any username/password to explore the platform.
          Sample forensic evidence is synthetic.
        </div>
      </form>
    </div>
  );
}
