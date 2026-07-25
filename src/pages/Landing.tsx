import React from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import BrandLogo from '@/components/BrandLogo';

/** Thin auth gate — no marketing page. */
export default function Landing() {
    const { user, isLoading } = useAuth();

    if (isLoading) {
        return (
            <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#EEF2F6]">
                <div
                    aria-hidden
                    className="auth-mist pointer-events-none absolute inset-0"
                />
                <div className="relative z-10 flex flex-col items-center gap-5 auth-brand-in">
                    <BrandLogo showWordmark imageClassName="h-9" />
                    <Loader2 className="h-6 w-6 animate-spin text-[#0f1217]/60" />
                </div>
            </div>
        );
    }

    if (user) {
        return <Navigate to="/dashboard" replace />;
    }

    return <Navigate to="/login" replace />;
}
