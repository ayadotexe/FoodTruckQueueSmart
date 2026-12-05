
import { Navigate } from "react-router-dom";

function ProtectedRoute({ children, allowedRole }) {
    const storedUser = sessionStorage.getItem("currentUser");

    if (!storedUser) {
        return <Navigate to="/login" replace />;
    }

    let user;

    try {
        user = JSON.parse(storedUser);
    } catch {
        sessionStorage.removeItem("currentUser");
        return <Navigate to="/login" replace />;
    }

    if (!user || !user.id || !user.role) {
        sessionStorage.removeItem("currentUser");
        return <Navigate to="/login" replace />;
    }

    if (allowedRole && user.role !== allowedRole) {
        return <Navigate to="/" replace />;
    }

    return children;
}

export default ProtectedRoute;
