import React from "react";
import { Link } from "react-router-dom";

const NotFound = () => {
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 px-4">
            <div className="text-center">
                <h1 className="text-8xl font-bold text-gray-800 dark:text-white">
                    404
                </h1>

                <h2 className="mt-4 text-2xl font-semibold text-gray-700 dark:text-gray-200">
                    Page Not Found
                </h2>

                <p className="mt-2 text-gray-500 dark:text-gray-400">
                    Sorry, the page you're looking for doesn't exist.
                </p>

                <Link
                    to="/"
                    className="inline-block mt-6 px-6 py-3 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                    Go Home
                </Link>
            </div>
        </div>
    );
};

export default NotFound;