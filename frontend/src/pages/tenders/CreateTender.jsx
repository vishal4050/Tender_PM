import { useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./CreateTender.css";

const TENDER_TYPES = [
  "OEM / Single",
  "Limited",
  "Open",
  "Repeat Order",
  "Email Quotations",
];

const initialForm = {
  prNo: "",
  orNo: "",
  prReceivedDate: "",
  prReleaseDate: "",
  prAcceptDate: "",
  reReleaseDate: "",
  leadTime: "",
  eic: "",
  department: "",
  buyer: "",
  budget: "",
  estimate: "",
  tenderType: "",
  description: "",

  crfqNo: "",
  tenderDate: "",
  bids: "",
  liveStatus: "",
  floatingDelayReason: "",
  floatingDays: "",
  emdValue: "",
  tenderTracking: "",

  bddTecStatus: "",
  initialBdd: "",
  extensionReason: "",
  finalBdd: "",
  bidOpen: "",

  cqCompletedDate: "",
  cqDelayReasons: "",
  tqCompletedDate: "",
  tqPendingDays: "",
  fqCompletedDate: "",
  fqPendingDays: "",
  negotiationRequired: "",
  pbo: "",

  negotiationTec: "",
  negotiationDate: "",
  negotiationNote: "",
  awardTecDate: "",

  remarks: "",
};

/* ==================================================
   GROUPS
================================================== */

const groups = [
  {
    title: "1. PR / Requirement Information",
    description: "Enter purchase requisition and requirement details.",
    fields: [
      ["prNo", "PR No.", "text"],
      ["orNo", "OR No.", "text"],
      ["prReceivedDate", "PR Received Date", "date"],
      ["prReleaseDate", "PR Release Date", "date"],
      ["prAcceptDate", "PR Accept Date", "date"],
      ["reReleaseDate", "Re-Release Date", "date"],
      ["leadTime", "Lead Time", "number"],
      ["eic", "EIC", "text"],
      ["department", "Department", "text"],
      ["buyer", "Buyer", "text"],
      ["budget", "Budget", "number"],
      ["estimate", "Estimate", "number"],
      ["tenderType", "Type of Tender", "select", TENDER_TYPES],
      ["description", "Description", "textarea"],
    ],
  },

  {
    title: "2. Tender Floating & Bidding",
    description: "Enter tender floating, CRFQ and bidding details.",
    fields: [
      ["crfqNo", "CRFQ No.", "text"],
      ["tenderDate", "Tender Date", "date"],
      ["bids", "Bids", "number"],
      ["liveStatus", "Live Status", "text"],
      ["floatingDelayReason", "Reason for not floating within 7 days", "textarea"],
      ["floatingDays", "Total days consumed for floating", "number"],
      ["emdValue", "EMD Value", "number"],
      ["tenderTracking", "Tender Tracking", "text"],
    ],
  },

  {
    title: "3. BDD Information",
    description: "Enter bid due date and extension details.",
    fields: [
      ["bddTecStatus", "BDD / TEC Status", "text"],
      ["initialBdd", "Initial BDD", "date"],
      ["extensionReason", "Reason for Extension", "textarea"],
      ["finalBdd", "Final BDD", "date"],
      ["bidOpen", "Bid Open", "date"],
    ],
  },

  {
    title: "4. Tender Evaluation",
    description: "Enter CQ, TQ, FQ and negotiation requirement details.",
    fields: [
      ["cqCompletedDate", "CQ Completed Date", "date"],
      ["cqDelayReasons", "CQ Delay Reasons", "textarea"],
      ["tqCompletedDate", "TQ Completed Date", "date"],
      ["tqPendingDays", "TQ Completion / Pending Days", "number"],
      ["fqCompletedDate", "FQ Completed Date", "date"],
      ["fqPendingDays", "FQ Completion / Pending Days", "number"],
      ["negotiationRequired", "Negotiation Required?", "yesno"],
      ["pbo", "PBO", "text"],
    ],
  },

  {
    title: "5. Negotiation & TEC",
    description: "Enter negotiation and TEC approval details.",
    conditional: true,
    fields: [
      ["negotiationTec", "Negotiation TEC", "text"],
      ["negotiationDate", "Date of Negotiation", "date"],
      ["negotiationNote", "Note by Negotiation Date", "textarea"],
      ["awardTecDate", "Award TEC Date", "date"],
    ],
  },

  {
    title: "6. Award / PO",
    description: "Award and purchase order information.",
    reserved: true,
    fields: [],
  },

  {
    title: "7. Vendor / Commercial",
    description: "Vendor and commercial information.",
    reserved: true,
    fields: [],
  },

  {
    title: "8. Tracking / Remarks",
    description: "Enter additional tracking information and remarks.",
    fields: [
      ["remarks", "Remarks", "textarea"],
    ],
  },
];

/* ==================================================
   FIELD COMPONENT
================================================== */

function Field({ field, value, onChange }) {
  const [name, label, type, options] = field;

  return (
    <div
      className={`form-field ${
        type === "textarea" ? "full-width" : ""
      }`}
    >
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
        <select
          id={name}
          name={name}
          value={value ?? ""}
          onChange={onChange}
        >
          <option value="">Select {label}</option>

          {(type === "yesno" ? ["Yes", "No"] : options).map(
            (option) => (
              <option key={option} value={option}>
                {option}
              </option>
            )
          )}
        </select>
      ) : (
        <input
          id={name}
          name={name}
          type={type}
          value={value ?? ""}
          onChange={onChange}
          placeholder={
            type === "number"
              ? "Enter value"
              : `Enter ${label.toLowerCase()}`
          }
          min={type === "number" ? "0" : undefined}
          step={type === "number" ? "any" : undefined}
        />
      )}
    </div>
  );
}

/* ==================================================
   MATERIAL / SERVICE GROUP INPUT
   Type a code like W10 and press Enter or comma.
================================================== */

function MaterialGroupInput({ value, onChange, disabled }) {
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
                onClick={() =>
                  onChange(value.filter((item) => item !== code))
                }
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

/* ==================================================
   CREATE TENDER
================================================== */

export default function CreateTender() {
  const [form, setForm] = useState(initialForm);
  const [materialGroups, setMaterialGroups] = useState([]);

  const [employee, setEmployee] = useState(null);
  const [employeeLoading, setEmployeeLoading] = useState(true);

  const [managerOptions, setManagerOptions] = useState([]);
  const [managerId, setManagerId] = useState("");
  const [managerLoading, setManagerLoading] = useState(false);

  const [currentStep, setCurrentStep] = useState(0);
  const [completedGroups, setCompletedGroups] = useState([]);

  const [tenderId, setTenderId] = useState(null);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  /* --------------------------------
     ROLE
  -------------------------------- */

  const employeeRole = String(employee?.role || "").toUpperCase();

  const isManager = employeeRole === "MANAGER";

  /* --------------------------------
     LOAD CURRENT EMPLOYEE
  -------------------------------- */

  useEffect(() => {
    let cancelled = false;

    async function loadEmployee() {
      try {
        const result = await apiRequest("/api/auth/me");

        const currentEmployee =
          result?.employee ||
          result?.user ||
          result?.data?.employee ||
          result?.data?.user ||
          result;

        if (!currentEmployee?.id || !currentEmployee?.role) {
          throw new Error("Employee details are missing.");
        }

        if (!cancelled) {
          setEmployee(currentEmployee);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load employee profile.");
        }
      } finally {
        if (!cancelled) {
          setEmployeeLoading(false);
        }
      }
    }

    loadEmployee();

    return () => {
      cancelled = true;
    };
  }, []);

  /* --------------------------------
     LOAD MANAGER OPTIONS
  -------------------------------- */

  useEffect(() => {
    let cancelled = false;

    async function loadManagerOptions() {
      if (!employee || isManager) {
        setManagerOptions([]);
        setManagerId("");
        return;
      }

      setManagerLoading(true);

      try {
        const result = await apiRequest(
          "/api/tenders/manager-options"
        );

        const managers = result?.managers || [];
        const autoManagerId = result?.autoManagerId || "";

        if (!cancelled) {
          setManagerOptions(managers);

          // Backend tells us when only one manager is available.
          // Automatically select that manager.
          if (autoManagerId) {
            setManagerId(autoManagerId);
          } else {
            setManagerId("");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message || "Unable to load manager information."
          );
        }
      } finally {
        if (!cancelled) {
          setManagerLoading(false);
        }
      }
    }

    loadManagerOptions();

    return () => {
      cancelled = true;
    };
  }, [employee, isManager]);

  /* --------------------------------
     CHANGE FORM FIELD
  -------------------------------- */

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setMessage("");
    setError("");
  }

  /* --------------------------------
     CHANGE MATERIAL / SERVICE GROUPS
  -------------------------------- */

  function handleMaterialGroupsChange(nextGroups) {
    setMaterialGroups(nextGroups);
    setMessage("");
    setError("");
  }

  /* --------------------------------
     CHANGE MANAGER
  -------------------------------- */

  function handleManagerChange(event) {
    setManagerId(event.target.value);
    setMessage("");
    setError("");
  }

  /* --------------------------------
     GROUP DATA
  -------------------------------- */

  function getGroupData(groupIndex) {
    const group = groups[groupIndex];

    if (!group || group.reserved) {
      return {};
    }

    return Object.fromEntries(
      group.fields.map(([fieldName]) => [
        fieldName,
        form[fieldName] ?? "",
      ])
    );
  }

  /* --------------------------------
     SAVE GROUP
  -------------------------------- */

  async function saveGroup() {
    const groupNumber = currentStep + 1;
    const groupData = getGroupData(currentStep);
    const activeGroup = groups[currentStep];

    if (activeGroup.reserved) {
      return {
        success: true,
        reserved: true,
      };
    }

    /* --------------------------------
       CREATE TENDER WITH GROUP 1
    -------------------------------- */

    if (!tenderId) {
      if (groupNumber !== 1) {
        throw new Error("Save Group 1 before proceeding.");
      }

      const payload = {
        group_number: 1,
        group_data: groupData,
        material_groups: materialGroups,
      };

      /*
        IMPORTANT:

        Do not send created_by.

        Backend automatically identifies creator using:
        req.employee.id

        Manager ID:
        If automatically resolved, managerId is already set.
        If multiple managers exist, user selects one.
        If no selection exists, backend resolves it or
        returns the appropriate error.
      */

      if (!isManager && managerId) {
        payload.manager_id = managerId;
      }

      const result = await apiRequest("/api/tenders", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const newTenderId =
        result?.tender?.id ||
        result?.tenderId ||
        result?.id;

      if (!newTenderId) {
        throw new Error(
          "Tender created, but the server did not return the Tender ID."
        );
      }

      setTenderId(newTenderId);

      return result;
    }

    /* --------------------------------
       UPDATE GROUP
    -------------------------------- */

    return apiRequest(
      `/api/tenders/${tenderId}/groups/${groupNumber}`,
      {
        method: "PUT",
        body: JSON.stringify({
          group_data: groupData,
          ...(groupNumber === 1 && {
            material_groups: materialGroups,
          }),
        }),
      }
    );
  }

  /* --------------------------------
     SAVE & CONTINUE
  -------------------------------- */

  async function handleSaveContinue() {
    if (saving || employeeLoading || managerLoading || !employee) {
      return;
    }

    setSaving(true);
    setMessage("");
    setError("");

    try {
      // Manager assignment validation is handled by backend.
      await saveGroup();

      const negotiationSkipped =
        currentStep === 3 &&
        form.negotiationRequired === "No";

      setCompletedGroups((previous) => {
        const updated = new Set(previous);

        updated.add(currentStep);

        if (negotiationSkipped) {
          updated.add(4);
        }

        return [...updated];
      });

      if (negotiationSkipped) {
        setCurrentStep(5);

        setMessage(
          "Tender Evaluation saved. Negotiation & TEC skipped."
        );
      } else if (currentStep < groups.length - 1) {
        setCurrentStep((previous) => previous + 1);

        setMessage("Section saved successfully.");
      } else {
        setMessage("All eight sections have been completed.");
      }
    } catch (err) {
      console.error("[Create Tender] Save error:", err);

      // Show the backend response.
      setError(err.message || "Unable to save section.");
    } finally {
      setSaving(false);
    }
  }

  /* --------------------------------
     OPEN COMPLETED GROUP
  -------------------------------- */

  function openGroup(index) {
    const skipped =
      index === 4 &&
      form.negotiationRequired === "No" &&
      completedGroups.includes(4);

    if (skipped) return;

    if (index === currentStep || completedGroups.includes(index)) {
      setCurrentStep(index);
      setMessage("");
      setError("");
    }
  }

  /* --------------------------------
     PREVIOUS
  -------------------------------- */

  function goPrevious() {
    if (saving) return;

    if (
      currentStep === 5 &&
      form.negotiationRequired === "No"
    ) {
      setCurrentStep(3);
    } else {
      setCurrentStep((previous) => Math.max(0, previous - 1));
    }

    setMessage("");
    setError("");
  }

  /* --------------------------------
     ACTIVE GROUP
  -------------------------------- */

  const activeGroup = groups[currentStep];

  const isNegotiationSkipped =
    currentStep === 4 &&
    form.negotiationRequired === "No";

  // Dropdown is shown only if more than one manager is available.
  const showManagerDropdown =
    !isManager && managerOptions.length > 1;

  const selectedManager = managerOptions.find(
    (manager) => manager.id === managerId
  );

  /* --------------------------------
     UI
  -------------------------------- */

  return (
    <main className="create-tender-page">

      {/* HEADER */}

      <header className="tender-page-header">
        <div>
          <span className="tender-breadcrumb">
            TENDER MANAGEMENT / CREATE
          </span>

          <h1>Create New Tender</h1>

          <p>Complete each section and save to continue.</p>
        </div>
      </header>

      {/* EMPLOYEE LOADING */}

      {employeeLoading && (
        <div className="reserved-message">
          Loading employee profile...
        </div>
      )}

      {/* MAIN WORKFLOW */}

      {!employeeLoading && employee && (
        <div className="tender-workflow">

          {/* LEFT NAVIGATION */}

          <aside className="tender-stepper">
            <h3>Tender Sections</h3>

            {groups.map((group, index) => {
              const completed = completedGroups.includes(index);

              const skipped =
                index === 4 &&
                form.negotiationRequired === "No" &&
                completed;

              const unlocked =
                index === currentStep ||
                (completed && !skipped);

              return (
                <button
                  type="button"
                  key={group.title}
                  className={`tender-step ${
                    currentStep === index ? "active" : ""
                  } ${completed ? "completed" : ""}`}
                  disabled={!unlocked || saving}
                  onClick={() => openGroup(index)}
                >
                  <span className="step-number">
                    {completed ? "✓" : index + 1}
                  </span>

                  <span className="step-label">
                    <strong>
                      {group.title.replace(/^\d+\.\s*/, "")}
                    </strong>

                    <small>
                      {skipped
                        ? "Not Required"
                        : completed
                        ? "Saved · Edit"
                        : currentStep === index
                        ? "In Progress"
                        : "Locked"}
                    </small>
                  </span>
                </button>
              );
            })}
          </aside>

          {/* RIGHT CONTENT */}

          <section className="tender-step-content">

            {/* CREATOR */}

            {!tenderId && (
              <div className="form-field full-width manager-field">

                <div className="manager-info-card">
                  <strong>Tender Creator</strong>

                  <p>
                    {employee.display_name ||
                      employee.displayName ||
                      employee.name ||
                      employee.email}
                  </p>

                  <small>
                    Automatically identified from your authenticated account.
                  </small>
                </div>

                {/* MANAGER AUTO ASSIGNMENT */}

                {isManager && (
                  <div className="manager-info-card">
                    <strong>Assigned Manager</strong>

                    <p>
                      {employee.display_name ||
                        employee.displayName ||
                        employee.name ||
                        employee.email}
                    </p>

                    <small>
                      Automatically assigned to your own Manager account.
                    </small>
                  </div>
                )}

                {/* ONE MANAGER - AUTO ASSIGNED */}

                {!isManager &&
                  managerOptions.length === 1 &&
                  selectedManager && (
                    <div className="manager-info-card">
                      <strong>Assigned Manager</strong>

                      <p>
                        {selectedManager.display_name ||
                          selectedManager.name}
                      </p>

                      <small>
                        Automatically assigned because only one manager is available.
                      </small>
                    </div>
                  )}

                {/* MULTIPLE MANAGERS - SELECT */}

                {showManagerDropdown && (
                  <div className="form-field full-width">
                    <label htmlFor="manager_id">
                      Assigned Manager
                    </label>

                    <select
                      id="manager_id"
                      value={managerId}
                      onChange={handleManagerChange}
                      disabled={managerLoading || saving}
                    >
                      <option value="">
                        Select Manager
                      </option>

                      {managerOptions.map((manager) => (
                        <option
                          key={manager.id}
                          value={manager.id}
                        >
                          {manager.display_name || manager.name}
                          {manager.email
                            ? ` (${manager.email})`
                            : ""}
                        </option>
                      ))}
                    </select>

                    <small>
                      Select the manager responsible for this tender.
                    </small>
                  </div>
                )}

                {/* NO MANAGER OPTIONS */}

                {!isManager &&
                  !managerLoading &&
                  managerOptions.length === 0 && (
                    <div className="reserved-message">
                      Manager assignment will be resolved by the backend.
                      If no eligible manager exists, the backend will
                      explain the issue when you save.
                    </div>
                  )}
              </div>
            )}

            {/* GROUP HEADER */}

            <div className="step-heading">
              <span>SECTION {currentStep + 1} OF {groups.length}</span>

              <h2>{activeGroup.title}</h2>

              <p>{activeGroup.description}</p>
            </div>

            {/* FORM */}

            {activeGroup.reserved ? (
              <div className="reserved-message">
                Fields for this section will be configured later.
                You can continue to the next section.
              </div>
            ) : isNegotiationSkipped ? (
              <div className="reserved-message">
                Negotiation is not required for this tender.
                <br />
                Return to Tender Evaluation to change this selection.
              </div>
            ) : (
              <div className="tender-fields-grid">
                {activeGroup.fields.map((field) => (
                  <Field
                    key={field[0]}
                    field={field}
                    value={form[field[0]]}
                    onChange={handleChange}
                  />
                ))}

                {/* MATERIAL / SERVICE GROUP (Section 1 only) */}

                {currentStep === 0 && (
                  <MaterialGroupInput
                    value={materialGroups}
                    onChange={handleMaterialGroupsChange}
                    disabled={saving}
                  />
                )}
              </div>
            )}

            {/* ACTIONS */}

            <div className="tender-step-actions">
              <button
                type="button"
                className="previous-button"
                disabled={currentStep === 0 || saving}
                onClick={goPrevious}
              >
                Previous
              </button>

              <button
                type="button"
                className="save-continue-button"
                disabled={saving || employeeLoading || managerLoading || !employee}
                onClick={handleSaveContinue}
              >
                {saving
                  ? "Saving..."
                  : currentStep === groups.length - 1
                  ? "Complete Tender"
                  : "Save & Continue"}
              </button>
            </div>

            {/* SUCCESS */}

            {message && (
              <p className="tender-success-message">
                {message}
              </p>
            )}

            {/* ERROR */}

            {error && (
              <p className="tender-error-message">
                {error}
              </p>
            )}

            {/* TENDER ID */}

            {tenderId && (
              <p className="tender-id-display">
                Tender ID: {tenderId}
              </p>
            )}
          </section>
        </div>
      )}

      {/* PROFILE ERROR */}

      {!employeeLoading && !employee && (
        <div className="tender-error-message">
          {error || "Unable to load employee profile. Please sign in again."}
        </div>
      )}
    </main>
  );
}