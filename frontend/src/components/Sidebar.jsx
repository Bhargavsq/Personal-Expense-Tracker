import React from "react";
import { NavLink } from "react-router-dom";

function Sidebar({ isOpen = false, onClose = () => {} }) {
    const menuItems = [
        {
            name: "Dashboard",
            path: "/dashboard",
        },  
        {
            name: "Transactions",
            path: "/transactions",
            
        },
        {
            name: "Calendar",
            path: "/calendar",
            
        },
        {
            name: "Analysis",
            path: "/analysis",
            
        },
        {
            name: "Budgets",
            path: "/budgets",
            
        },
        {
            name: "Bills",
            path: "/bills",
            
        },
        {
            name: "Goals",
            path: "/goals",
            
        },
        {
            name: "Reports",
            path: "/reports",
            
        },
    ];

    return (
        <>
        {isOpen && (
            <button
                type="button"
                aria-label="Close navigation menu"
                onClick={onClose}
                className="fixed inset-0 z-40 bg-slate-950/40 md:hidden"
            />
        )}
        <aside
            id="app-sidebar"
            aria-label="Main navigation"
            className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto border-r border-white/50 bg-white/70 p-5 shadow-lg backdrop-blur-xl transition-transform duration-200 md:w-64 md:translate-x-0 ${isOpen ? "translate-x-0" : "-translate-x-full"}`}
        >

            {/* Logo */}
            <div className="mb-8">
                <h1 className="text-xl font-bold text-gray-800">
                    Expense Tracker
                </h1>

                <p className="text-xs text-blue-500 mt-1">
                    Personal Finance
                </p>
            </div>

            {/* Navigation */}
            <nav className="space-y-0.5">

                {menuItems.map((item) => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={onClose}
                        className={({ isActive }) =>
                            `flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                                isActive
                                    ? "bg-blue-500 text-white shadow-md"
                                    : "text-gray-600 hover:bg-white/70 hover:text-blue-600"
                            }`
                        }
                    >
                        <span className="text-lg">
                            {item.icon}
                        </span>

                        <span className="font-medium">
                            {item.name}
                        </span>
                    </NavLink>
                ))}

            </nav>

            {/* Future AI */}
            <div className="mt-8 pt-6 border-t border-gray-200">

                <p className="text-xs text-gray-400 uppercase mb-2 px-2">
                    Future
                </p>

                <div className="flex items-center gap-3 px-4 py-3 rounded-xl text-gray-400 cursor-not-allowed">
                    <span className="text-lg">🤖</span>

                    <div>
                        <p className="font-medium">
                            AI Assistant
                        </p>
                    </div>
                </div>

            </div>

        </aside>
        </>
    );
}

export default Sidebar;
