import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "../auth/AuthContext";

export default function Providers({ children }) {
  return (
    <BrowserRouter>
      <AuthProvider>{children}</AuthProvider>
    </BrowserRouter>
  );
}