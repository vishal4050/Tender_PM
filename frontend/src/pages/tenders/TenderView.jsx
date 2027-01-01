import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { groups, formatDateTime } from "./tenderConfig";
import { Field, MaterialGroupInput } from "./TenderFields";
import "./CreateTender.css";
import "./TenderView.css";

// Change this if your list route is different.
const LIST_ROUTE = "/tenders";

export default function TenderView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // /tenders/:id?edit=1 opens Section 1 straight into edit mode
  const autoEdit = useRef(searchParams.get("edit") === "1");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [currentStep, setCurrentStep] = useState(0);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [draftGroups, setDraftGroups] = useState([]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");

  /* --------------------------------
     LOAD TENDER
  -------------------------------- */

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const result = await apiRequest(`/api/tenders/${id}`);
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) setError(err.message || "Unable to load this tender.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  /* --------------------------------
     HELPERS
  -------------------------------- */

  function savedValues(index) {
    const saved = data?.groups?.[index + 1] || {};

    return Object.fromEntries(
      groups[index].fields.map(([name]) => [name, saved[name] ?? ""])
    );
  }

  function startEdit() {
    setDraft(savedValues(currentStep));

    if (currentStep === 0) {
      setDraftGroups(data.materialGroups || []);
    }

    setSaveError("");
    setMessage("");
    setEditing(true);
  }

  // Open straight into edit mode when arriving from the list's Edit button
  useEffect(() => {
    if (data && autoEdit.current) {
      autoEdit.current = false;
      startEdit();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  function cancelEdit() {
    if (saving) return;
    setEditing(false);
    setSaveError("");
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setDraft((previous) => ({ ...previous, [name]: value }));
    setSaveError("");
  }

  async function saveSection() {
    if (saving) return;

    const groupNumber = currentStep + 1;

    setSaving(true);
    setSaveError("");

    try {
      await apiRequest(`/api/tenders/${id}/groups/${groupNumber}`, {
        method: "PUT",
        body: JSON.stringify({
          group_data: draft,
          ...(groupNumber === 1 && { material_groups: draftGroups }),
        }),
      });

      setEditing(false);
      setMessage("Section saved successfully.");
      setReloadKey((key) => key + 1);
    } catch (err) {
      setSaveError(err.message || "Unable to save this section.");
    } finally {
      setSaving(false);
    }
  }

  /* --------------------------------
     STATES
  -------------------------------- */

  if (loading && !data) {
    return (
      <main className="create-tender-page">
        <div className="reserved-message">Loading tender...</div>
      </main>
    );
  }

  if (error && !data) {
    return (
      <main className="create-tender-page">
        <button
          type="button"
          className="tv-back"
          onClick={() => navigate(LIST_ROUTE)}
        >
          ← All tenders
        </button>

        <p className="tender-error-message">{error}</p>
      </main>
    );
  }

  const { tender, materialGroups, savedGroupNumbers } = data;

  const negotiationSkipped =
    data.groups[4]?.negotiationRequired === "No";

  const activeGroup = groups[currentStep];

  const isNegotiationSkipped = currentStep === 4 && negotiationSkipped;

  const canEdit = !activeGroup.reserved && !isNegotiationSkipped;

  const values = editing ? draft : savedValues(currentStep);

  function moveStep(direction) {
    if (saving || editing) return;

    let next = currentStep + direction;

    if (next === 4 && negotiationSkipped) {
      next += direction;
    }

    next = Math.min(Math.max(next, 0), groups.length - 1);

    setCurrentStep(next);
    setMessage("");
    setSaveError("");
  }

  function openStep(index) {
    if (saving || editing) return;

    setCurrentStep(index);
    setMessage("");
    setSaveError("");
  }

  const statusLabel =
    tender.status.charAt(0) + tender.status.slice(1).toLowerCase();

  /* --------------------------------
     UI
  -------------------------------- */

  return (
    <main className="create-tender-page">
      {/* HEADER */}

      <header className="tender-page-header">
        <div>
          <button
            type="button"
            className="tv-back"
            onClick={() => navigate(LIST_ROUTE)}
          >
            ← All tenders
          </button>

          <span className="tender-breadcrumb">
            TENDER MANAGEMENT / VIEW
          </span>

          <h1>{tender.tender_number || "Tender"}</h1>

          <div className="tv-summary">
            <span className={`tv-badge tv-badge-${tender.status.toLowerCase()}`}>
              {statusLabel}
            </span>

            <span>
              <small>Manager</small>
              {tender.manager_name || "Unassigned"}
            </span>

            <span>
              <small>Created by</small>
              {tender.creator_name || "—"}
            </span>

            <span>
              <small>Created</small>
              {formatDateTime(tender.created_at)}
            </span>

            <span>
              <small>Last updated</small>
              {formatDateTime(tender.updated_at)}
            </span>
          </div>
        </div>
      </header>

      <div className="tender-workflow">
        {/* LEFT NAVIGATION */}

        <aside className="tender-stepper">
          <h3>Tender Sections</h3>

          {groups.map((group, index) => {
            const saved = savedGroupNumbers.includes(index + 1);

            const skipped = index === 4 && negotiationSkipped;

            return (
              <button
                type="button"
                key={group.title}
                className={`tender-step ${
                  currentStep === index ? "active" : ""
                } ${saved ? "completed" : ""}`}
                disabled={saving || (editing && index !== currentStep)}
                onClick={() => openStep(index)}
              >
                <span className="step-number">{saved ? "✓" : index + 1}</span>

                <span className="step-label">
                  <strong>{group.title.replace(/^\d+\.\s*/, "")}</strong>

                  <small>
                    {skipped
                      ? "Not Required"
                      : group.reserved
                      ? "Reserved"
                      : saved
                      ? "Saved"
                      : "Not added"}
                  </small>
                </span>
              </button>
            );
          })}
        </aside>

        {/* RIGHT CONTENT */}

        <section className="tender-step-content">
          <div className="step-heading">
            <span>
              SECTION {currentStep + 1} OF {groups.length}
              {editing ? " · EDITING" : ""}
            </span>

            <h2>{activeGroup.title}</h2>

            <p>{activeGroup.description}</p>
          </div>

          {activeGroup.reserved ? (
            <div className="reserved-message">
              Fields for this section will be configured later.
            </div>
          ) : isNegotiationSkipped ? (
            <div className="reserved-message">
              Negotiation is not required for this tender.
              <br />
              Change this in Tender Evaluation (Negotiation Required?).
            </div>
          ) : (
            <fieldset className="tv-fieldset" disabled={!editing || saving}>
              <div className="tender-fields-grid">
                {activeGroup.fields.map((field) => (
                  <Field
                    key={field[0]}
                    field={field}
                    value={values[field[0]]}
                    onChange={handleChange}
                  />
                ))}

                {currentStep === 0 && (
                  <MaterialGroupInput
                    value={editing ? draftGroups : materialGroups}
                    onChange={setDraftGroups}
                    disabled={!editing || saving}
                  />
                )}
              </div>
            </fieldset>
          )}

          {/* ACTIONS */}

          <div className="tender-step-actions">
            {editing ? (
              <>
                <button
                  type="button"
                  className="previous-button"
                  disabled={saving}
                  onClick={cancelEdit}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="save-continue-button"
                  disabled={saving}
                  onClick={saveSection}
                >
                  {saving ? "Saving..." : "Save Section"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="previous-button"
                  disabled={currentStep === 0}
                  onClick={() => moveStep(-1)}
                >
                  Previous
                </button>

                <div className="tv-action-group">
                  <button
                    type="button"
                    className="previous-button"
                    disabled={currentStep === groups.length - 1}
                    onClick={() => moveStep(1)}
                  >
                    Next
                  </button>

                  <button
                    type="button"
                    className="save-continue-button"
                    disabled={!canEdit}
                    onClick={startEdit}
                  >
                    {savedGroupNumbers.includes(currentStep + 1)
                      ? "Edit Section"
                      : "Add Details"}
                  </button>
                </div>
              </>
            )}
          </div>

          {message && <p className="tender-success-message">{message}</p>}

          {saveError && <p className="tender-error-message">{saveError}</p>}

          <p className="tender-id-display">Tender ID: {tender.id}</p>
        </section>
      </div>
    </main>
  );
}