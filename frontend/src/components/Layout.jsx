import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard, UploadCloud, ShieldCheck, FolderSearch,
  BarChart3, FileText, History as HistoryIcon, Settings as SettingsIcon,
  LogOut, ShieldHalf,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV = [
  { group: "Investigate", items: [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/upload", label: "Upload Evidence", icon: UploadCloud },
    { to: "/evidence", label: "Evidence Verification", icon: ShieldCheck },
    { to: "/investigations", label: "Investigations", icon: FolderSearch },
  ]},
  { group: "Insight", items: [
    { to: "/analytics", label: "Analytics", icon: BarChart3 },
    { to: "/reports", label: "Reports", icon: FileText },
    { to: "/history", label: "Investigation History", icon: HistoryIcon },
  ]},
  { group: "System", items: [
    { to: "/settings", label: "Settings", icon: SettingsIcon },
  ]},
];

const PAGE_TITLES = {
  "/dashboard": ["Dashboard", "Overview of active cases and threat posture"],
  "/upload": ["Upload Evidence", "Ingest logs, network captures, and files for analysis"],
  "/evidence": ["Evidence Verification", "SHA-256 integrity checks on collected evidence"],
  "/investigations": ["Investigations", "All open and closed cases with AI findings"],
  "/cases": ["Investigations", "All open and closed cases"],
  "/analytics": ["Analytics", "Attack and severity trends across all cases"],
  "/reports": ["Reports", "Generated forensic PDF reports"],
  "/history": ["Investigation History", "Full record of past analyses"],
  "/settings": ["Settings", "Account and platform preferences"],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();

  const base = "/" + location.pathname.split("/")[1];
  const [title, subtitle] = PAGE_TITLES[base] || ["Investigation Result", "AI analysis pipeline output"];

  const initials = (user?.full_name || user?.username || "?")
    .split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><ShieldHalf size={18} /></div>
          <div className="brand-text">
            <div className="name">Cyber Triage</div>
            <div className="sub">forensics.ai / v1.0</div>
          </div>
        </div>

        <nav style={{ flex: 1, overflowY: "auto" }}>
          {NAV.map((g) => (
            <div className="nav-group" key={g.group}>
              <div className="nav-label">{g.group}</div>
              {g.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                >
                  <item.icon size={16} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar">{initials}</div>
            <div className="user-meta">
              <div className="uname">{user?.full_name || user?.username}</div>
              <div className="urole">{user?.role || "investigator"}</div>
            </div>
          </div>
          <button className="logout-btn" onClick={logout}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div>
            <h1>{title}</h1>
            <div className="eyebrow">{subtitle}</div>
          </div>
          <span className="demo-pill"><span className="dot" /> LIVE</span>
        </header>
        <div className="page">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
