import { ShieldCheck, ShieldAlert, ShieldQuestion, ShieldX } from "lucide-react";

export function SeverityBadge({ severity }) {
  if (!severity) return <span className="badge badge-neutral">—</span>;
  return <span className={`badge badge-${severity}`}>{severity}</span>;
}

export function StatusBadge({ status }) {
  const icons = {
    VERIFIED: <ShieldCheck size={12} />,
    NORMAL: <ShieldCheck size={12} />,
    TAMPERED: <ShieldX size={12} />,
    SUSPICIOUS: <ShieldAlert size={12} />,
    MISSING: <ShieldQuestion size={12} />,
  };
  return (
    <span className={`badge badge-${status}`}>
      {icons[status]} {status}
    </span>
  );
}
