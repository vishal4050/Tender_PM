
import { useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../services/api.js";
import "./ManagerManagement.css";

export default function ManagerManagement() {
  const { user } = useAuth();

  const [form, setForm] = useState({
    displayName: "",
    email: "",
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  if (user?.role !== "LEADER") {
    return (
      <div className="manager-access-denied">
        <h2>Access Denied</h2>
        <p>Only the Leader can register Managers.</p>
      </div>
    );
  }

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setMessage("");
    setMessageType("");

    if (!form.displayName.trim() || !form.email.trim()) {
      setMessage("Please enter both name and email.");
      setMessageType("error");
      return;
    }

    try {
      setLoading(true);

      const response = await apiRequest(
        "/api/employees/managers",
        {
          method: "POST",
          body: JSON.stringify({
            displayName: form.displayName.trim(),
            email: form.email.trim().toLowerCase(),
          }),
        }
      );

      setMessage(
        response.message || "Manager registered successfully."
      );

      setMessageType("success");

      setForm({
        displayName: "",
        email: "",
      });
    } catch (error) {
      setMessage(error.message || "Unable to register Manager.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="manager-page">
      <div className="manager-page-header">
        <div>
          <span className="manager-eyebrow">
            ADMINISTRATION
          </span>
          <h1>Manager Management</h1>
          <p>
            Register and manage Managers in the Tender
            Status Management System.
          </p>
        </div>

        <div className="manager-role-badge">
          LEADER
        </div>
      </div>

      <div className="manager-content">
        <div className="manager-form-card">
          <div className="manager-card-heading">
            <div className="manager-icon">+</div>
            <div>
              <h2>Add New Manager</h2>
              <p>
                Enter the employee's official Microsoft
                365 email address.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="manager-field">
              <label htmlFor="displayName">
                Manager Name
              </label>

              <input
                id="displayName"
                name="displayName"
                type="text"
                placeholder="Enter manager's full name"
                value={form.displayName}
                onChange={handleChange}
                required
              />
            </div>

            <div className="manager-field">
              <label htmlFor="email">
                Official Email Address
              </label>

              <input
                id="email"
                name="email"
                type="email"
                placeholder="manager@company.com"
                value={form.email}
                onChange={handleChange}
                required
              />

              <small>
                The Manager will use this email to sign in
                through Microsoft SSO.
              </small>
            </div>

            {message && (
              <div
                className={`manager-message ${messageType}`}
                role="status"
              >
                {message}
              </div>
            )}

            <button
              type="submit"
              className="manager-submit-button"
              disabled={loading}
            >
              {loading ? "Registering..." : "Register Manager"}
            </button>
          </form>
        </div>

        <div className="manager-info-card">
          <h3>What happens next?</h3>

          <div className="manager-info-item">
            <span>1</span>
            <p>Manager account is created with the MANAGER role.</p>
          </div>

          <div className="manager-info-item">
            <span>2</span>
            <p>The Manager signs in using their registered Microsoft account.</p>
          </div>

          <div className="manager-info-item">
            <span>3</span>
            <p>The system links their Microsoft identity to their registered account after verification.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
