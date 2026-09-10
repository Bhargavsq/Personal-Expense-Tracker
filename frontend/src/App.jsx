import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";

import Dashboard from "./pages/Dashboard";
import Transactions from "./pages/Transactions";
import Calendar from "./pages/Calendar";
import Analysis from "./pages/Analysis";
import Budgets from "./pages/Budgets";
import Bills from "./pages/Bills";
import Goals from "./pages/Goals";
import Reports from "./pages/Reports";
import NotFound from "./pages/NotFound";

import DashboardLayout from "./layouts/DashboardLayout";

function App() {
    const token = localStorage.getItem("token");
    return (
        <BrowserRouter>
            <Routes>
                {/* Open website */}
                <Route path="/"
                element={
                    token?<Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />
                }
                />
                

                {/* Authentication */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Main Application */}
                <Route
                    path="/dashboard"
                    element={
                        <DashboardLayout>
                            <Dashboard />
                        </DashboardLayout>
                    }
                />

                <Route
                    path="/transactions"
                    element={
                        <DashboardLayout>
                            <Transactions />
                        </DashboardLayout>
                    }
                />

                <Route
                    path="/calendar"
                    element={
                        <DashboardLayout>
                            <Calendar />
                        </DashboardLayout>
                    }
                />

                <Route
                    path="/analysis"
                    element={
                        <DashboardLayout>
                            <Analysis />
                        </DashboardLayout>
                    }
                />

                <Route
                    path="/budgets"
                    element={
                        <DashboardLayout>
                            <Budgets />
                        </DashboardLayout>
                    }
                />

                <Route
                    path="/bills"
                    element={
                        <DashboardLayout>
                            <Bills />
                        </DashboardLayout>
                    }
                />

                <Route
                    path="/goals"
                    element={
                        <DashboardLayout>
                            <Goals />
                        </DashboardLayout>
                    }
                />

                <Route
                    path="/reports"
                    element={
                        <DashboardLayout>
                            <Reports />
                        </DashboardLayout>
                    }
                />

                {/* Unknown URL */}
                {/* <Route path="*" element={<NotFound />} /> */}

            </Routes>
        </BrowserRouter>
    );
}

export default App;