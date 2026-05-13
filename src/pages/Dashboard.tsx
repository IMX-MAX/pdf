import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { account } from '@/lib/appwrite';
import { listPdfsLocal, savePdfLocal, deletePdfLocal } from '@/lib/indexedDB';
import { FileText, Search, Upload, FileEdit, LayoutTemplate, Star, MoreHorizontal, Loader2, X } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import BrandLogo from '@/components/BrandLogo';

// Type for our local PDF document
export interface LocalPdf {
    $id: string;
    userId: string;
    fileName: string;
    storageFileId: string;
    uploadedAt: string;
    lastModified?: string;
    annotations?: any[];
}

export default function Dashboard() {
    const { user, checkAuth } = useAuth();
    const navigate = useNavigate();
    const [pdfs, setPdfs] = useState<LocalPdf[]>([]);
    const [loading, setLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadModalOpen, setUploadModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'recent' | 'trending'>('recent');
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        if (user) {
            fetchPdfs();
        }
    }, [user]);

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
        await account.deleteSession('current');
        await checkAuth();
        navigate('/');
    };

    const handleDelete = async (docId: string, storageFileId: string) => {
        if (!confirm('Are you sure you want to delete this PDF?')) return;
        try {
            await deletePdfLocal(docId, storageFileId);
            setPdfs((prev) => prev.filter((p) => p.$id !== docId));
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
            setPdfs([doc, ...pdfs]);
            setUploadModalOpen(false);
        } catch (error) {
            console.error('Upload failed', error);
            alert('Failed to upload PDF.');
        } finally {
            setIsUploading(false);
        }
    };

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: { 'application/pdf': ['.pdf'] },
        maxFiles: 1
    });

    const filteredPdfs = pdfs.filter(pdf => pdf.fileName.toLowerCase().includes(searchQuery.toLowerCase()));

    return (
        <div className="min-h-screen bg-[#FAFAFB] text-slate-800 font-sans">
            {/* Header */}
            <header className="h-16 border-b border-slate-200 px-6 flex items-center justify-between bg-white sticky top-0 z-40">
                <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/')}>
                    <BrandLogo showWordmark imageClassName="h-6" />
                </div>
                
                <div className="flex-1 max-w-2xl mx-12">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                        <input 
                            type="text" 
                            placeholder="Search" 
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200 transition-all text-sm font-['Satoshi']"
                        />
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div 
                        className="w-8 h-8 bg-teal-400 rounded-full flex items-center justify-center text-white font-bold text-sm cursor-pointer hover:opacity-90 transition-opacity"
                        title={user?.email}
                        onClick={handleLogout}
                    >
                        {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-6 py-8">
                {/* Action Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
                    <button 
                        onClick={() => setUploadModalOpen(true)}
                        className="flex flex-col items-center justify-center py-6 bg-white border border-slate-200 rounded-xl hover:shadow-md hover:border-slate-300 transition-all group"
                    >
                        <Upload className="w-6 h-6 text-slate-600 mb-2 group-hover:text-slate-900 transition-colors" />
                        <span className="font-medium text-slate-800 text-sm font-['Satoshi']">Upload a PDF</span>
                    </button>
                    <button 
                        onClick={() => setUploadModalOpen(true)}
                        className="flex flex-col items-center justify-center py-6 bg-white border border-slate-200 rounded-xl hover:shadow-md hover:border-slate-300 transition-all group"
                    >
                        <FileEdit className="w-6 h-6 text-slate-600 mb-2 group-hover:text-slate-900 transition-colors" />
                        <span className="font-medium text-slate-800 text-sm font-['Satoshi']">Edit a PDF</span>
                    </button>
                    <button className="flex flex-col items-center justify-center py-6 bg-white border border-slate-200 rounded-xl hover:shadow-md hover:border-slate-300 transition-all group">
                        <LayoutTemplate className="w-6 h-6 text-slate-600 mb-2 group-hover:text-slate-900 transition-colors" />
                        <span className="font-medium text-slate-800 text-sm font-['Satoshi']">Find a template</span>
                    </button>
                </div>

                {/* Suggested Documents Section */}
                <div>
                    <h2 className="text-xl font-bold text-slate-800 mb-4 tracking-tight font-['Satoshi']">Suggested documents</h2>
                    
                    {/* Tabs */}
                    <div className="flex items-center gap-2 mb-6 border-b border-slate-200 pb-2">
                        <button 
                            onClick={() => setActiveTab('recent')}
                            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors flex items-center gap-2 font-['Satoshi'] ${
                                activeTab === 'recent' 
                                    ? 'bg-slate-900 text-white' 
                                    : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full border border-current opacity-70 font-['Satoshi']"></span>
                            You opened recently
                        </button>
                        <button 
                            onClick={() => setActiveTab('trending')}
                            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors flex items-center gap-2 font-['Satoshi'] ${
                                activeTab === 'trending' 
                                    ? 'bg-slate-900 text-white' 
                                    : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full border border-current opacity-70 font-['Satoshi']"></span>
                            Trending
                        </button>
                    </div>

                    {/* Document List Header */}
                    <div className="flex items-center justify-between px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        <span className="font-['Satoshi']">Name</span>
                        <span className="font-['Satoshi']">Location</span>
                    </div>

                    {/* Document List */}
                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-slate-900" />
                        </div>
                    ) : filteredPdfs.length === 0 ? (
                        <div className="text-center py-12 bg-white rounded-xl border border-slate-200 border-dashed">
                            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                            <h3 className="text-lg font-medium text-slate-700 mb-1 font-['Satoshi']">No documents found</h3>
                            <p className="text-slate-500 text-sm font-['Satoshi']">Upload a PDF to get started.</p>
                        </div>
                    ) : (
                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                            {filteredPdfs.map((pdf, index) => (
                                <div 
                                    key={pdf.$id}
                                    onClick={() => navigate(`/editor/${pdf.$id}`)}
                                    className={`flex items-center justify-between px-4 py-3 hover:bg-slate-50 cursor-pointer transition-colors ${
                                        index !== filteredPdfs.length - 1 ? 'border-b border-slate-100' : ''
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <FileText className="text-slate-400 w-5 h-5" />
                                        <span className="text-sm font-medium text-slate-700 truncate max-w-[200px] sm:max-w-md font-['Satoshi']">
                                            {pdf.fileName}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-12">
                                        <span className="text-sm text-slate-500 hidden sm:block font-['Satoshi']">My documents</span>
                                        <div className="flex items-center gap-4">
                                            <Star className="w-4 h-4 text-slate-300 hover:text-yellow-400 transition-colors" />
                                            <div className="relative group">
                                                <button className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors" onClick={(e) => e.stopPropagation()}>
                                                    <MoreHorizontal className="w-4 h-4" />
                                                </button>
                                                {/* Simple Dropdown for delete */}
                                                <div className="absolute right-0 mt-1 w-32 bg-white border border-slate-200 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); handleDelete(pdf.$id, pdf.storageFileId); }}
                                                        className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>

            {/* Upload Modal (kept minimal) */}
            {uploadModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                            <h3 className="text-lg font-bold text-slate-800">Upload PDF</h3>
                            <button
                                onClick={() => !isUploading && setUploadModalOpen(false)}
                                className="p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6">
                            <div
                                {...getRootProps()}
                                className={`border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center cursor-pointer transition-colors ${
                                    isDragActive ? 'border-slate-900 bg-slate-100' : 'border-slate-200 hover:border-slate-400 hover:bg-slate-50'
                                } ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}
                            >
                                <input {...getInputProps()} />
                                {isUploading ? (
                                    <>
                                        <Loader2 className="w-10 h-10 text-slate-900 animate-spin mb-4" />
                                        <p className="text-sm font-semibold text-slate-700">Uploading...</p>
                                    </>
                                ) : (
                                    <>
                                        <Upload className="w-10 h-10 text-slate-900 mb-4" />
                                        <p className="text-sm font-semibold text-slate-700 text-center">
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
