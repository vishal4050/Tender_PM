
import { useState } from "react";
import { apiRequest } from "../services/api";
import "./SupportStaff.css";

export default function SupportStaff() {
  const [form, setForm] = useState({
    displayName: "",
    email: "",
  });

  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function handleChange(e) {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });

    setError("");
    setSuccess("");
  }

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.displayName.trim() || !form.email.trim()) {
      setError("Please fill in all fields.");
      return;
    }

    const normalizedEmail = form.email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    try {
      setLoading(true);

      const response = await apiRequest(
        "/api/employees/support-staff",
        {
          method: "POST",
          body: JSON.stringify({
            displayName: form.displayName.trim(),
            email: normalizedEmail,
          }),
        }
      );

      if (response.supportStaff) {
        setStaff((previous) => [
          response.supportStaff,
          ...previous,
        ]);
      }

      setSuccess(
        response.message || "Support Staff added successfully."
      );

      setForm({
        displayName: "",
        email: "",
      });
    } catch (err) {
      setError(
        err.message || "Unable to add Support Staff."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="support-page">

      <div className="support-header">
        <div>
          <span className="support-breadcrumb">
            MANAGEMENT / TEAM
          </span>

          <h1>Support Staff</h1>

          <p>
            Manage employees assigned to your management team.
          </p>
        </div>

        <div className="manager-badge">
          Manager Dashboard
        </div>
      </div>

      <div className="support-content">

        <section className="support-form-card">

          <div className="card-heading">
            <div>
              <h2>Add Support Staff</h2>
              <p>
                Register an employee using their official
                work email.
              </p>
            </div>

            <div className="staff-icon">+</div>
          </div>

          <form onSubmit={handleSubmit}>

            <div className="form-group">
              <label htmlFor="displayName">
                Employee Name
              </label>

              <input
                id="displayName"
                name="displayName"
                type="text"
                placeholder="Enter employee name"
                value={form.displayName}
                onChange={handleChange}
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="email">
                Official Work Email
              </label>

              <input
                id="email"
                name="email"
                type="email"
                placeholder="employee@company.com"
                value={form.email}
                onChange={handleChange}
                disabled={loading}
                required
              />

              <small>
                This email will be used for Microsoft SSO
                identity matching.
              </small>
            </div>

            {error && (
              <div className="form-message error">
                {error}
              </div>
            )}

            {success && (
              <div className="form-message success">
                {success}
              </div>
            )}

            <button
              className="add-staff-button"
              type="submit"
              disabled={loading}
            >
              {loading
                ? "Registering..."
                : "+ Add Support Staff"}
            </button>

          </form>
        </section>

        <section className="support-list-card">

          <div className="list-heading">
            <div>
              <h2>Recently Added</h2>
              <p>Staff added during this session</p>
            </div>

            <span className="staff-count">
              {staff.length} Added
            </span>
          </div>

          {staff.length === 0 ? (
            <div className="empty-staff">
              <div className="empty-icon">♙</div>

              <h3>No staff added yet</h3>

              <p>
                Newly registered employees will appear here.
              </p>
            </div>
          ) : (
            <div className="staff-list">

              {staff.map((employee) => (
                <div
                  className="staff-row"
                  key={employee.id}
                >
                  <div className="staff-avatar">
                    {employee.display_name
                      ?.charAt(0)
                      ?.toUpperCase() || "S"}
                  </div>

                  <div className="staff-details">
                    <strong>
                      {employee.display_name}
                    </strong>

                    <span>
                      {employee.email}
                    </span>
                  </div>

                  <span className="active-status">
                    Active
                  </span>
                </div>
              ))}

            </div>
          )}

        </section>

      </div>
    </div>
  );
}
