import { BrowserRouter, Routes, Route } from "react-router-dom";
// cart
import { CartProvider } from "./context/CartContext";
// auth
import MainPage from "./pages/auth_screens/MainPage";
import Login from "./pages/auth_screens/Login";
import Signup from "./pages/auth_screens/Signup";
// user
import UserDashboard from "./pages/user_screens/UserDashboard";
import JoinQueue from "./pages/user_screens/JoinQueue";
import QueueStatus from "./pages/user_screens/QueueStatus";
import QueueHistory from "./pages/user_screens/queueHistory";
import UserMenu from "./pages/user_screens/user_viewMenu";
import UserCart from "./pages/user_screens/user_cart";
import UserViewOrder from "./pages/user_screens/ViewOrder";
import Notifications from "./pages/user_screens/Notifications";
// admin
import AdminDashboard from "./pages/admin_screens/adminDashboard";
import ViewHistory from "./pages/admin_screens/paths/viewHistory";
import ViewMenu from "./pages/admin_screens/paths/viewMenu";
import ViewQueue from "./pages/admin_screens/paths/viewQueue";
import ViewOrder from "./pages/admin_screens/paths/viewOrder";
import ViewStats from "./pages/admin_screens/paths/viewStats";
import ViewReports from "./pages/admin_screens/paths/viewReports";

import ProtectedRoute from "./components/ProtectedRoute";

function App() {
    return (
        <CartProvider>
            <BrowserRouter>
                <Routes>
                    {/* Public routes */}
                    <Route path="/" element={<MainPage />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/signup" element={<Signup />} />

                    {/* User routes */}
                    <Route
                        path="/user-dash"
                        element={
                            <ProtectedRoute allowedRole="user">
                                <UserDashboard />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/join-queue"
                        element={
                            <ProtectedRoute allowedRole="user">
                                <JoinQueue />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/queue-status"
                        element={
                            <ProtectedRoute allowedRole="user">
                                <QueueStatus />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/queue-history"
                        element={
                            <ProtectedRoute allowedRole="user">
                                <QueueHistory />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/menu"
                        element={
                            <ProtectedRoute allowedRole="user">
                                <UserMenu />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/cart"
                        element={
                            <ProtectedRoute allowedRole="user">
                                <UserCart />
                            </ProtectedRoute>
                        }
                    />

                    {/* Admin routes */}
                    <Route
                        path="/admin-dash"
                        element={
                            <ProtectedRoute allowedRole="admin">
                                <AdminDashboard />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/admin-history"
                        element={
                            <ProtectedRoute allowedRole="admin">
                                <ViewHistory />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/admin-menu"
                        element={
                            <ProtectedRoute allowedRole="admin">
                                <ViewMenu />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/admin-queue"
                        element={
                            <ProtectedRoute allowedRole="admin">
                                <ViewQueue />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/admin-order"
                        element={
                            <ProtectedRoute allowedRole="admin">
                                <ViewOrder />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/admin-stats"
                        element={
                            <ProtectedRoute allowedRole="admin">
                                <ViewStats />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/order"
                        element={
                            <ProtectedRoute allowedRole="user">
                                <UserViewOrder />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/admin-reports"
                        element={
                            <ProtectedRoute allowedRole="admin">
                                <ViewReports />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="/notifications"
                        element={
                            <ProtectedRoute allowedRole="user">
                            <Notifications />
                            </ProtectedRoute>
                        }
                    />

                </Routes>
            </BrowserRouter>
        </CartProvider>
    );
}

export default App;