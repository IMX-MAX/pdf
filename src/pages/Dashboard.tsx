import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { account } from '@/lib/appwrite';
import { listPdfsLocal, savePdfLocal, deletePdfLocal } from '@/lib/indexedDB';
import { FileText, Search, Upload, Loader2, X, LogOut, MoreHorizontal, Clock } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import BrandLogo from '@/components/BrandLogo';

export interface LocalPdf {
    $id: string;
    userId: string;
    fileName: string;
    storageFileId: string;
    uploadedAt: string;
    lastModified?: string;
    annotations?: any[];
}

function formatRelative(iso: string) {
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return '';
    const diff = Date.now() - t;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString();
}

export default function Dashboard() {
    const { user, checkAuth } = useAuth();
    const navigate = useNavigate();
    const [pdfs, setPdfs] = useState<LocalPdf[]>([]);
    const [loading, setLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadModalOpen, setUploadModalOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [menuOpen, setMenuOpen] = useState(false);
    const [openRowMenu, setOpenRowMenu] = useState<string | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (user) fetchPdfs();
    }, [user]);

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setMenuOpen(false);
            }
            setOpenRowMenu(null);
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    const fetchPdfs = async () => {
        try {
            setLoading(true);
            const documents = await listPdfsLocal(user?.$id as string);
            setPdfs(documents);
        } catch (error) {
            console.error('Failed to fetch PDFs', error);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        setMenuOpen(false);
        await account.deleteSession('current');
        await checkAuth();
        navigate('/login');
    };

    const handleDelete = async (docId: string, storageFileId: string) => {
        if (!confirm('Delete this PDF? This cannot be undone.')) return;
        try {
            await deletePdfLocal(docId, storageFileId);
            setPdfs((prev) => prev.filter((p) => p.$id !== docId));
            setOpenRowMenu(null);
        } catch (error) {
            console.error('Failed to delete PDF', error);
            alert('Failed to delete PDF');
        }
    };

    const onDrop = async (acceptedFiles: File[]) => {
        const file = acceptedFiles[0];
        if (!file || file.type !== 'application/pdf') {
            alert('Please select a valid PDF file.');
            return;
        }

        try {
            setIsUploading(true);
            const doc = await savePdfLocal(user?.$id as string, file);
            setPdfs((prev) => [doc, ...prev]);
            setUploadModalOpen(false);
            navigate(`/editor/${doc.$id}`);
        } catch (error) {
            console.error('Upload failed', error);
            alert('Failed to upload PDF.');
        } finally {
            setIsUploading(false);
        }
    };

    const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
        onDrop,
        accept: { 'application/pdf': ['.pdf'] },
        maxFiles: 1,
        noClick: true,
        noKeyboard: true,
    });

    const filteredPdfs = useMemo(
        () => pdfs.filter((pdf) => pdf.fileName.toLowerCase().includes(searchQuery.toLowerCase())),
        [pdfs, searchQuery]
    );

    const initial = user?.name ? user.name.charAt(0).toUpperCase() : 'U';

    return (
        <div className="min-h-screen bg-[#F3F5F8] text-slate-800">
            <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
                    <button
                        type="button"
                        onClick={() => navigate('/dashboard')}
                        className="shrink-0"
                        aria-label="Dashboard"
                    >
                        <BrandLogo showWordmark imageClassName="h-6" />
                    </button>

                    <div className="relative mx-auto w-full max-w-xl">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            placeholder="Search documents"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-10 pr-4 text-sm outline-none transition focus:border-[#0f1217] focus:bg-white focus:ring-2 focus:ring-slate-200"
                        />
                    </div>

                    <div className="relative shrink-0" ref={menuRef}>
                        <button
                            type="button"
                            onClick={() => setMenuOpen((v) => !v)}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-500 text-sm font-bold text-white shadow-sm transition hover:bg-teal-600"
                            title={user?.email}
                            aria-haspopup="menu"
                            aria-expanded={menuOpen}
                        >
                            {initial}
                        </button>
                        {menuOpen && (
                            <div
                                role="menu"
                                className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                            >
                                <div className="border-b border-slate-100 px-3 py-2.5">
                                    <p className="truncate text-sm font-semibold text-slate-900">
                                        {user?.name || 'Account'}
                                    </p>
                                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                                </div>
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={handleLogout}
                                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                                >
                                    <LogOut className="h-4 w-4" />
                                    Sign out
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
                <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-700/80">
                            Workspace
                        </p>
                        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#0f1217]">
                            Your documents
                        </h1>
                        <p className="mt-1.5 text-sm text-slate-500">
                            Upload a PDF to edit, annotate, and download with your changes.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setUploadModalOpen(true)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f1217] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1a1f28] active:scale-[0.99]"
                    >
                        <Upload className="h-4 w-4" />
                        Upload PDF
                    </button>
                </div>

                {!loading && pdfs.length === 0 && !searchQuery && (
                    <button
                        type="button"
                        onClick={() => setUploadModalOpen(true)}
                        className="mb-10 flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center transition hover:border-slate-400 hover:bg-white"
                    >
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white">
                            <Upload className="h-6 w-6" />
                        </div>
                        <h2 className="text-lg font-semibold text-slate-900">Add your first PDF</h2>
                        <p className="mt-1 max-w-sm text-sm text-slate-500">
                            Drop a file or click to upload. Everything stays on this device.
                        </p>
                    </button>
                )}

                <section>
                    <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-slate-700">
                            Recent
                            {!loading && (
                                <span className="ml-2 font-normal text-slate-400">
                                    {filteredPdfs.length}
                                </span>
                            )}
                        </h2>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center py-16">
                            <Loader2 className="h-8 w-8 animate-spin text-slate-900" />
                        </div>
                    ) : filteredPdfs.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
                            <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                            <h3 className="text-base font-semibold text-slate-700">
                                {searchQuery ? 'No matches' : 'No documents yet'}
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">
                                {searchQuery
                                    ? 'Try a different search.'
                                    : 'Upload a PDF to get started.'}
                            </p>
                        </div>
                    ) : (
                        <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                            {filteredPdfs.map((pdf, index) => {
                                const when = formatRelative(pdf.lastModified || pdf.uploadedAt);
                                return (
                                    <li
                                        key={pdf.$id}
                                        className={
                                            index !== filteredPdfs.length - 1
                                                ? 'border-b border-slate-100'
                                                : ''
                                        }
                                    >
                                        <div className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50 sm:px-5">
                                            <button
                                                type="button"
                                                onClick={() => navigate(`/editor/${pdf.$id}`)}
                                                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                            >
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                                                    <FileText className="h-5 w-5" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold text-slate-900">
                                                        {pdf.fileName}
                                                    </p>
                                                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                                                        <Clock className="h-3 w-3" />
                                                        {when || 'Saved locally'}
                                                    </p>
                                                </div>
                                            </button>

                                            <div className="relative shrink-0">
                                                <button
                                                    type="button"
                                                    className="rounded-lg p-2 text-slate-400 opacity-70 transition hover:bg-slate-100 hover:text-slate-700 group-hover:opacity-100"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setOpenRowMenu((id) =>
                                                            id === pdf.$id ? null : pdf.$id
                                                        );
                                                    }}
                                                    aria-label="Document actions"
                                                >
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </button>
                                                {openRowMenu === pdf.$id && (
                                                    <div className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                navigate(`/editor/${pdf.$id}`)
                                                            }
                                                            className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                                                        >
                                                            Open
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleDelete(
                                                                    pdf.$id,
                                                                    pdf.storageFileId
                                                                )
                                                            }
                                                            className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </main>

            {uploadModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                            <h3 className="text-lg font-bold text-slate-800">Upload PDF</h3>
                            <button
                                type="button"
                                onClick={() => !isUploading && setUploadModalOpen(false)}
                                className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6">
                            <div
                                {...getRootProps()}
                                onClick={() => !isUploading && open()}
                                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 transition-colors ${
                                    isDragActive
                                        ? 'border-slate-900 bg-slate-100'
                                        : 'border-slate-200 hover:border-slate-400 hover:bg-slate-50'
                                } ${isUploading ? 'pointer-events-none opacity-50' : ''}`}
                            >
                                <input {...getInputProps()} />
                                {isUploading ? (
                                    <>
                                        <Loader2 className="mb-4 h-10 w-10 animate-spin text-slate-900" />
                                        <p className="text-sm font-semibold text-slate-700">
                                            Uploading…
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <Upload className="mb-4 h-10 w-10 text-slate-900" />
                                        <p className="text-center text-sm font-semibold text-slate-700">
                                            Drag & drop a PDF here, or click to select
                                        </p>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
