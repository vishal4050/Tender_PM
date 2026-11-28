import { Routes, Route, Navigate } from "react-router-dom";

import { ProtectedRoute } from "../auth/ProtectedRoute";

import AppLayout from "../components/layout/AppLayout";

import Login from "../pages/Login";
import Dashboard from "../pages/Dashboard";
import AccessDenied from "../pages/AccessDenied";
import ManagerManagement from "../pages/ManagerManagement";

import SupportStaff from "../pages/SupportStaff";
import CreateTender from "../pages/tenders/CreateTender.jsx";

function Placeholder({ title }) {
  return (
    <section>
      <h1>{title}</h1>
      <p>This module will be implemented next.</p>
    </section>
  );
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route
  path="/managers"
  element={<ManagerManagement />}
/>
        <Route
          path="/tenders"
          element={<Placeholder title="Tenders" />}
        />

       <Route
  path="/tenders/create"
  element={
    <ProtectedRoute allowedRoles={["LEADER", "MANAGER", "SUPPORT_STAFF"]}>
      <CreateTender />
    </ProtectedRoute>
  }
/>

        <Route
          path="/managers"
          element={<Placeholder title="Managers" />}
        />

        <Route
          path="/support-staff"
          element={<Placeholder title="Support Staff" />}
        />
          
 <Route
  path="/support-staff"
  element={<Placeholder title="Support Staff" />}
/>

<Route
  path="/manager/support-staff"
  element={<SupportStaff />}
/>
        <Route
          path="/my-support-staff"
          element={<Placeholder title="My Support Staff" />}
        />

        <Route
          path="/my-managers"
          element={<Placeholder title="My Managers" />}
        />

        <Route
          path="/reports"
          element={<Placeholder title="Reports" />}
        />

        <Route
          path="/audit-log"
          element={<Placeholder title="Audit Log" />}
        />

        <Route path="/access-denied" element={<AccessDenied />} />
      </Route>

      <Route
        path="*"
        element={<Navigate to="/dashboard" replace />}
      />
    </Routes>
  );
}

