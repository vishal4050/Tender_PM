import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function Login() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  const { login } = useAuth();
  const navigate = useNavigate();

  function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      login(email);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <h1>Tender Status Management System</h1>

        <p className="login-subtitle">
          Sign in using your official company email ID.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="email">Official Email ID</label>

          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="employee@company.com"
            required
          />

          {error && <p className="error-message">{error}</p>}

          <button type="submit">Sign In</button>
        </form>

        <div className="demo-users">
          <p>Development accounts:</p>
          <small>leader@company.com</small>
          <small>manager@company.com</small>
          <small>support@company.com</small>
        </div>
      </section>
    </main>
  );
}