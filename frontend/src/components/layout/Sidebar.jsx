 import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { ROLES } from "../../auth/roles";

export default function Sidebar() {
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <h2>TSMS</h2>
        <span>Tender Management</span>
      </div>

      <nav>
        <Link to="/dashboard">Dashboard</Link>
        <Link to="/tenders">Tenders</Link>
        <Link to="/tenders/create">Create Tender</Link>

        {user.role === ROLES.LEADER && (
          <>
            <Link to="/managers">Managers</Link>
            <Link to="/support-staff">Support Staff</Link>
            <Link to="/reports">Reports</Link>
            <Link to="/audit-log">Audit Log</Link>
          </>
        )}

        {user.role === ROLES.MANAGER && (
          <>
            <Link to="/my-support-staff">My Support Staff</Link>
            <Link to="/manager/support-staff">Add Support Staff</Link>
            <Link to="/reports">Reports</Link>
            <Link to="/audit-log">Audit Log</Link>
          </>
        )}

        {user.role === ROLES.SUPPORT_STAFF && (
          <Link to="/my-managers">My Managers</Link>
        )}
      </nav>

      <button onClick={logout}>Logout</button>
    </aside>
  );
}