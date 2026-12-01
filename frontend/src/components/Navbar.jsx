import React from "react";
import { useNavigate } from "react-router-dom";

function Navbar({ onMenuClick }) {
    const navigate = useNavigate();

    const user = JSON.parse(localStorage.getItem("user"));

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        navigate("/login");
    };

    const [darkMode, setDarkMode] = React.useState(
        localStorage.getItem("theme") === "dark"
    );

    React.useEffect(() => {
        if (darkMode) {
            document.documentElement.classList.add("dark");
            localStorage.setItem("theme", "dark");
        } else {
            document.documentElement.classList.remove("dark");
            localStorage.setItem("theme", "light");
        }
    }, [darkMode]);

    return (
        <header className="sticky top-0 z-40 flex h-20 items-center justify-between gap-3 border-b border-white/50 bg-white/60 px-4 shadow-sm backdrop-blur-xl sm:px-6 lg:px-8">

            <div className="flex min-w-0 items-center gap-3">
                <button
                    type="button"
                    onClick={onMenuClick}
                    aria-label="Open navigation menu"
                    aria-controls="app-sidebar"
                    className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 md:hidden"
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
                        <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                </button>
                <div className="min-w-0">
                    <h1 className="truncate text-lg font-semibold text-gray-800 sm:text-xl">
                    Personal Finance
                    </h1>

                    <p className="hidden text-sm text-gray-500 sm:block">
                    Manage your money smarter
                    </p>
                </div>
            </div>



            {/* Right */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-5">

                {/* User */}
                <div className="flex items-center gap-3">

                    <div className="hidden sm:block">
                        <p className="text-sm font-semibold text-gray-800">
                            {user?.name || "User"}
                        </p>

                        <p className="text-xs text-gray-500">
                            Personal Account
                        </p>
                    </div>

                </div>

                {/* Logout */}
                <button
                    onClick={handleLogout}
                    className="rounded-xl px-3 py-2 text-sm text-red-500 transition hover:bg-red-50 sm:px-4 sm:text-base"
                >
                    Logout
                </button>

            </div>

        </header>
    );
}

export default Navbar;
