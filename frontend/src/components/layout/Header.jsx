import { useAuth } from "../../auth/AuthContext";
import { ROLE_LABELS } from "../../auth/roles";

export default function Header() {
  const { user } = useAuth();

  return (
    <header className="header">
      <div>
        <strong>Tender Status Management System</strong>
      </div>

      {user && (
        <div className="user-info">
          <span>{user.name}</span>
          <span>{ROLE_LABELS[user.role]}</span>
          <span>{user.email}</span>
        </div>
      )}
    </header>
  );
}