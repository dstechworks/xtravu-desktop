"use client";

import React from "react";

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        // Update state so the next render will show the fallback UI.
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        // You can also log the error to an error reporting service
        console.error("ErrorBoundary caught an error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            // Fallback UI
            return (
                <div
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "100vh",
                        backgroundColor: "var(--background)",
                        color: "var(--text-primary)",
                        padding: "20px",
                        textAlign: "center",
                    }}
                >
                    <h2 style={{ fontSize: "var(--text-2xl)", fontWeight: 600, marginBottom: "16px" }}>
                        Something went wrong
                    </h2>
                    <p style={{ fontSize: "var(--text-lg)", marginBottom: "24px" }}>
                        The application encountered an unexpected error.
                    </p>
                    <button
                        onClick={() => window.location.reload()}
                        style={{
                            padding: "12px 24px",
                            backgroundColor: "var(--primary-500)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "var(--radius-md)",
                            fontSize: "var(--text-lg)",
                            cursor: "pointer",
                        }}
                    >
                        Reload Application
                    </button>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
