import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { account } from '@/lib/appwrite';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';

const inputClass =
    'w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 outline-none transition-shadow focus:border-[#0f1217] focus:ring-2 focus:ring-slate-200';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const { user, isLoading, checkAuth } = useAuth();

    if (!isLoading && user) {
        return <Navigate to="/dashboard" replace />;
    }

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await account.createEmailPasswordSession(email, password);
            await checkAuth();
            navigate('/dashboard');
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Login failed';
            setError(message);
        } finally {
            setLoading(false);
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#EEF2F6]">
                <Loader2 className="w-7 h-7 animate-spin text-[#0f1217]" />
            </div>
        );
    }

    return (
        <AuthLayout
            title="Welcome back"
            subtitle="Sign in to open your documents and keep editing."
            footer={
                <>
                    Don&apos;t have an account?{' '}
                    <Link to="/signup" className="font-semibold text-[#0f1217] underline-offset-4 hover:underline">
                        Create one
                    </Link>
                </>
            }
        >
            {error && (
                <div className="mb-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
                    {error}
                </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
                <div>
                    <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Email
                    </label>
                    <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputClass}
                        placeholder="you@company.com"
                    />
                </div>
                <div>
                    <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Password
                    </label>
                    <input
                        id="login-password"
                        type="password"
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputClass}
                        placeholder="••••••••"
                    />
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 flex w-full items-center justify-center rounded-xl bg-[#0f1217] px-4 py-3 font-semibold text-white transition-colors hover:bg-[#1a1f28] active:scale-[0.99] disabled:opacity-70"
                >
                    {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Sign in'}
                </button>
            </form>
        </AuthLayout>
    );
}
