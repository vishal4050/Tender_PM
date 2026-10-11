import { useAuth } from "../auth/AuthContext";
import { ROLE_LABELS, ROLES } from "../auth/roles";

export default function Dashboard() {
  const { user } = useAuth();

  return (
    <section>
      <h1>Dashboard</h1>

      <div className="welcome-card">
        <h2>Welcome, {user.name}</h2>

        <p>
          Official Email: <strong>{user.email}</strong>
        </p>

        <p>
          Role: <strong>{ROLE_LABELS[user.role]}</strong>
        </p>
      </div>

      {user.role === ROLES.LEADER && (
        <div>
          <h2>Leader Dashboard</h2>
          <p>Global tender and user management will appear here.</p>
        </div>
      )}

      {user.role === ROLES.MANAGER && (
        <div>
          <h2>Manager Dashboard</h2>
          <p>Your tenders and assigned support staff will appear here.</p>
        </div>
      )}

      {user.role === ROLES.SUPPORT_STAFF && (
        <div>
          <h2>Support Staff Dashboard</h2>
          <p>Your assigned managers and permitted tenders will appear here.</p>
        </div>
      )}
    </section>
  );
}