import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { FileText, Grip, User } from 'lucide-react';

export default function Landing() {
    const { user } = useAuth();
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-white text-slate-900 font-sans flex flex-col overflow-x-hidden">
            {/* Header */}
            <header className="h-20 border-b border-slate-100 px-6 lg:px-12 flex items-center justify-between sticky top-0 bg-white/90 backdrop-blur-md z-50">
                <div className="flex items-center gap-10">
                    <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/')}>
                        <FileText className="text-red-500 w-8 h-8" />
                        <span className="text-2xl font-bold tracking-tight text-red-500">Nafen</span>
                    </div>
                    <nav className="hidden lg:flex items-center gap-8 text-sm font-medium text-slate-600">
                        <a href="#" className="hover:text-slate-900 transition-colors">Products</a>
                        <a href="#" className="hover:text-slate-900 transition-colors">Capabilities</a>
                        <a href="#" className="hover:text-slate-900 transition-colors">Solutions</a>
                        <a href="#" className="hover:text-slate-900 transition-colors">Resources</a>
                        <a href="#" className="hover:text-slate-900 transition-colors">Enterprise</a>
                        <a href="#" className="hover:text-slate-900 transition-colors">Pricing</a>
                    </nav>
                </div>

                <div className="flex items-center gap-6">
                    <a href="#" className="hidden sm:block text-sm font-medium text-slate-600 hover:text-slate-900">
                        Request a demo
                    </a>
                    {user ? (
                        <button 
                            onClick={() => navigate('/dashboard')}
                            className="px-5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-2"
                        >
                            My documents
                            <span className="text-slate-400">↗</span>
                        </button>
                    ) : (
                        <button 
                            onClick={() => navigate('/login')}
                            className="px-5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                            Log in
                        </button>
                    )}
                    <div className="flex items-center gap-4 border-l border-slate-200 pl-6">
                        <Grip className="w-5 h-5 text-slate-400 cursor-pointer hover:text-slate-600" />
                        {user ? (
                            <div className="w-9 h-9 bg-teal-400 rounded-full flex items-center justify-center text-white font-bold text-sm cursor-pointer shadow-sm hover:opacity-90 transition-opacity">
                                {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                            </div>
                        ) : (
                            <div 
                                onClick={() => navigate('/login')}
                                className="w-9 h-9 bg-slate-200 rounded-full flex items-center justify-center text-slate-500 cursor-pointer hover:bg-slate-300 transition-colors"
                            >
                                <User className="w-5 h-5" />
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <main className="flex-1 max-w-7xl mx-auto w-full px-6 lg:px-12 py-20 lg:py-32 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                <div className="flex flex-col items-start gap-8">
                    <h1 className="text-5xl lg:text-7xl font-bold tracking-tight text-slate-900 leading-[1.1]">
                        The new standard<br />for PDFs.
                    </h1>
                    <p className="text-xl text-slate-600 max-w-md leading-relaxed">
                        Transform your document workflow.<br />
                        Create and edit documents in one connected platform.
                    </p>
                    <button 
                        onClick={() => navigate(user ? '/dashboard' : '/signup')}
                        className="px-8 py-4 bg-slate-900 text-white rounded-lg font-semibold text-lg hover:bg-slate-800 transition-all active:scale-95 shadow-lg shadow-slate-900/20"
                    >
                        Get started free
                    </button>
                </div>

                {/* Abstract Paper Airplane Illustration */}
                <div className="relative w-full h-full min-h-[400px] flex items-center justify-center">
                    {/* Placeholder SVG matching the style of the red/pink paper airplane */}
                    <svg viewBox="0 0 500 400" className="w-full max-w-[600px] h-auto transform hover:-translate-y-2 transition-transform duration-700 ease-out drop-shadow-2xl">
                        <defs>
                            <pattern id="dots" x="0" y="0" width="10" height="10" patternUnits="userSpaceOnUse">
                                <circle fill="#e11d48" cx="2" cy="2" r="1.5"></circle>
                            </pattern>
                            <linearGradient id="planeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#f43f5e" />
                                <stop offset="100%" stopColor="#e11d48" />
                            </linearGradient>
                        </defs>
                        
                        {/* Background Abstract Shapes */}
                        <path d="M 50 200 Q 250 50 450 250" fill="none" stroke="#f43f5e" strokeWidth="40" strokeLinecap="round" opacity="0.3" />
                        <path d="M 100 250 Q 300 350 400 150" fill="none" stroke="#e11d48" strokeWidth="30" strokeLinecap="round" opacity="0.4" />
                        
                        {/* Main Plane Body */}
                        <polygon points="50,250 450,270 200,100" fill="url(#planeGrad)" opacity="0.9" />
                        
                        {/* Darker Fold */}
                        <polygon points="200,100 450,270 350,250" fill="#be123c" opacity="0.8" />
                        
                        {/* Dotted Bottom Section */}
                        <polygon points="50,250 150,320 450,270" fill="url(#dots)" opacity="0.8" />
                        
                        {/* Main Line */}
                        <line x1="50" y1="250" x2="450" y2="270" stroke="#1e293b" strokeWidth="4" />
                        <line x1="200" y1="100" x2="150" y2="320" stroke="#1e293b" strokeWidth="4" />
                        <polygon points="150,110 200,100 220,130" fill="none" stroke="#1e293b" strokeWidth="3" />
                    </svg>
                </div>
            </main>
        </div>
    );
}
