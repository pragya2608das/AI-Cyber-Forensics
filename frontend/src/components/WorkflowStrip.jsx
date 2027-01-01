import { Check } from "lucide-react";

const STEPS = [
  "Upload",
  "Verify Integrity",
  "Analyze",
  "Detect Anomaly",
  "Classify Attack",
  "Predict Severity",
  "Rank Evidence",
  "Explain AI",
  "Report",
];

/**
 * activeIndex: index of current step (0-based). Steps before it are "done".
 */
export default function WorkflowStrip({ activeIndex = -1 }) {
  return (
    <div className="workflow-strip">
      {STEPS.map((step, i) => (
        <span key={step} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span
            className={`workflow-step ${i < activeIndex ? "done" : i === activeIndex ? "active" : ""}`}
          >
            {i < activeIndex && <Check size={11} />}
            {step}
          </span>
          {i < STEPS.length - 1 && <span className="workflow-arrow">→</span>}
        </span>
      ))}
    </div>
  );
}
