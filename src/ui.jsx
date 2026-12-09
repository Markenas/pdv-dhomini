import React from "react";

export const inputStyle = { background: "#231912", border: "1px solid #4A3B2A", color: "#F2E9DA" };

export function Field({ label, value, onChange, numeric, placeholder }) {
  return (
    <label className="text-xs" style={{ color: "#C9B79C" }}>
      {label}
      <input
        type="text"
        inputMode={numeric ? "decimal" : "text"}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="block w-full mt-1 px-2 py-2 rounded text-sm"
        style={inputStyle}
      />
    </label>
  );
}

export function SelectField({ label, value, onChange, children }) {
  return (
    <label className="text-xs" style={{ color: "#C9B79C" }}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="block w-full mt-1 px-2 py-2 rounded text-sm"
        style={inputStyle}
      >
        {children}
      </select>
    </label>
  );
}

export function Stat({ label, value, color, sub }) {
  return (
    <div className="pdv-card rounded-lg p-3">
      <div className="text-xs" style={{ color: "#C9B79C" }}>{label}</div>
      <div className="pdv-serif text-xl" style={{ color }}>{value}</div>
      {sub && <div className="text-xs mt-0.5" style={{ color: "#8A7863" }}>{sub}</div>}
    </div>
  );
}
