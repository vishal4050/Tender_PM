
import { useState } from "react";
import { useAuth } from "../auth/AuthContext";

export default function Login() {
  const { loginWithMicrosoft } = useAuth();
  const [loading, setLoading] = useState(false);

  function handleMicrosoftLogin() {
    setLoading(true);
    loginWithMicrosoft();
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <h1>Tender Status Management System</h1>

        <p className="login-subtitle">
          Sign in using your official Microsoft 365 account.
        </p>

        <button
          type="button"
          className="microsoft-login"
          onClick={handleMicrosoftLogin}
          disabled={loading}
        >
          <span className="microsoft-logo">▦</span>
          {loading ? "Redirecting to Microsoft..." : "Sign in with Microsoft"}
        </button>

        <p className="login-footer">
          Authorized employees only.
        </p>
      </section>
    </main>
  );
}
