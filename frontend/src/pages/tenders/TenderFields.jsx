import { useState } from "react";

export function Field({ field, value, onChange }) {
  const [name, label, type, options] = field;

  return (
    <div className={`form-field ${type === "textarea" ? "full-width" : ""}`}>
      <label htmlFor={name}>{label}</label>

      {type === "textarea" ? (
        <textarea
          id={name}
          name={name}
          value={value ?? ""}
          onChange={onChange}
          rows={4}
          placeholder={`Enter ${label.toLowerCase()}`}
        />
      ) : type === "select" || type === "yesno" ? (
        <select id={name} name={name} value={value ?? ""} onChange={onChange}>
          <option value="">Select {label}</option>
          {(type === "yesno" ? ["Yes", "No"] : options).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={name}
          name={name}
          type={type}
          value={value ?? ""}
          onChange={onChange}
          placeholder={
            type === "number" ? "Enter value" : `Enter ${label.toLowerCase()}`
          }
          min={type === "number" ? "0" : undefined}
          step={type === "number" ? "any" : undefined}
        />
      )}
    </div>
  );
}

/* Type a code like W10 and press Enter or comma. */
export function MaterialGroupInput({ value, onChange, disabled }) {
  const [text, setText] = useState("");

  function addFromText() {
    const codes = text
      .split(/[,\s]+/)
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean);

    if (codes.length) {
      onChange([...new Set([...value, ...codes])]);
    }

    setText("");
  }

  return (
    <div className="form-field full-width">
      <label htmlFor="material_groups">Material / Service Group</label>

      {value.length > 0 && (
        <div className="group-chips">
          {value.map((code) => (
            <span className="group-chip" key={code}>
              {code}
              <button
                type="button"
                aria-label={`Remove ${code}`}
                disabled={disabled}
                onClick={() => onChange(value.filter((item) => item !== code))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <input
        id="material_groups"
        value={text}
        disabled={disabled}
        placeholder="Type a group such as W10 and press Enter or comma"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            addFromText();
          }
        }}
        onBlur={addFromText}
      />
    </div>
  );
}