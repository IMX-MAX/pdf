import React from 'react';
import BrandLogo from '@/components/BrandLogo';

interface AuthLayoutProps {
    title: string;
    subtitle: string;
    children: React.ReactNode;
    footer: React.ReactNode;
}

/** Auth-only shell — not the product dashboard. */
export default function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
    return (
        <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#EEF2F6] px-4 py-10 text-slate-900">
            <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="auth-mist absolute inset-0" />
                <div className="auth-grain absolute inset-0 opacity-[0.3]" />
                <svg
                    className="auth-mark-drift absolute -left-24 top-16 h-[360px] w-[360px] text-slate-900/[0.05]"
                    viewBox="0 0 200 200"
                    fill="currentColor"
                >
                    <rect x="28" y="40" width="72" height="120" rx="18" transform="rotate(-18 64 100)" />
                    <rect x="78" y="28" width="72" height="120" rx="18" transform="rotate(-18 114 88)" />
                </svg>
            </div>

            <div className="auth-form-in relative z-10 w-full max-w-[420px]">
                <div className="mb-8 flex flex-col items-center text-center">
                    <BrandLogo showWordmark imageClassName="h-8" />
                    <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700/80">
                        Account
                    </p>
                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0f1217]">{title}</h1>
                    <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">{subtitle}</p>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-7 shadow-[0_20px_50px_-28px_rgba(15,18,23,0.35)] backdrop-blur-md sm:p-8">
                    {children}
                    <div className="mt-7 text-center text-sm font-medium text-slate-600">{footer}</div>
                </div>
            </div>
        </div>
    );
}
