import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPdfLocal, getPdfFileLocal, savePdfAnnotationsLocal } from '@/lib/indexedDB';
import { downloadBlob, downloadPdfWithEdits } from '@/lib/pdfUtils';
import Toolbar from '@/components/editor/Toolbar';
import PdfCanvas from '@/components/editor/PdfCanvas';
import { useAuth } from '@/contexts/AuthContext';
import { useEditorStore } from '@/store/editorStore';
import { 
    Menu, Share, HelpCircle, Bell, 
    FileBox, Edit3, FileText, Layers, LayoutGrid,
    Download, Printer, Link2, Plus, Loader2, MoreHorizontal 
} from 'lucide-react';
import { LocalPdf } from './Dashboard';

export default function Editor() {
    const { docId } = useParams<{ docId: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { annotations, setAnnotations, clearAnnotations } = useEditorStore();
    const [pdfDoc, setPdfDoc] = useState<LocalPdf | null>(null);
    const [fileUrl, setFileUrl] = useState<string | null>(null);
    const [rawBlob, setRawBlob] = useState<Blob | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!docId) return;
        
        let objectUrl: string | null = null;

        const loadPdf = async () => {
            try {
                setLoading(true);
                clearAnnotations();
                const doc = await getPdfLocal(docId);
                setPdfDoc(doc);
                
                if (doc.annotations) {
                    setAnnotations(doc.annotations);
                }
                
                const blob = await getPdfFileLocal(doc.storageFileId);
                setRawBlob(blob);
                objectUrl = URL.createObjectURL(blob);
                setFileUrl(objectUrl);
            } catch (error) {
                console.error('Failed to load PDF document', error);
                alert('Document not found');
                navigate('/dashboard');
            } finally {
                setLoading(false);
            }
        };
        loadPdf();

        return () => {
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [docId, navigate, clearAnnotations, setAnnotations]);

    // Autosave annotations
    useEffect(() => {
        if (!docId || loading) return;
        savePdfAnnotationsLocal(docId, annotations).catch(console.error);
    }, [annotations, docId, loading]);

    const handleDownloadOriginal = () => {
        if (rawBlob && pdfDoc) {
            downloadBlob(rawBlob, pdfDoc.fileName);
        }
    };

    const handleDownloadEdits = () => {
        if (rawBlob && pdfDoc) {
            downloadPdfWithEdits(rawBlob, pdfDoc.fileName, annotations);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        );
    }

    return (
        <div className="flex flex-col h-screen bg-[#F5F5F7] overflow-hidden text-slate-800 font-sans">
            {/* Top Header */}
            <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                    <button className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors" onClick={() => navigate('/dashboard')}>
                        <Menu className="w-5 h-5" />
                    </button>
                    <div className="flex flex-col">
                        <h1 className="text-sm font-semibold text-slate-800 truncate max-w-md">
                            {pdfDoc?.fileName}
                        </h1>
                        <span className="text-[11px] text-slate-500">Edited a few seconds ago</span>
                    </div>
                </div>
                
                <div className="flex items-center gap-3">
                    <div className="relative group">
                        <button className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100 transition-colors">
                            <MoreHorizontal className="w-5 h-5" />
                        </button>
                        <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
                            <button onClick={handleDownloadOriginal} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg">
                                <Download className="w-4 h-4" /> Download Original
                            </button>
                            <button onClick={handleDownloadEdits} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg">
                                <Download className="w-4 h-4 text-blue-500" /> Download with Edits
                            </button>
                        </div>
                    </div>
                    <button className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-md text-sm font-medium hover:bg-blue-100 transition-colors">
                        <Share className="w-4 h-4" />
                        Share
                    </button>
                    <div className="w-px h-6 bg-slate-200 mx-1" />
                    <button className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100 transition-colors">
                        <HelpCircle className="w-5 h-5" />
                    </button>
                    <button className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100 transition-colors">
                        <Bell className="w-5 h-5" />
                    </button>
                    <div className="w-8 h-8 bg-teal-400 rounded-full flex items-center justify-center text-white font-bold text-sm ml-2">
                        {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                </div>
            </header>

            {/* Secondary Toolbar */}
            <Toolbar />

            {/* Canvas Area with Right Sidebar inside */}
            <div className="flex-1 flex overflow-hidden relative">
                {/* Scrollable Container for PDF */}
                <div className="flex-1 overflow-auto bg-slate-100 relative">
                    <PdfCanvas fileUrl={fileUrl} />
                </div>

                {/* Right Sidebar Tools */}
                <aside className="w-12 bg-white border-l border-slate-200 flex flex-col items-center py-4 gap-4 shrink-0 z-10 shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.05)]">
                    <button className="p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 rounded-lg transition-colors">
                        <FileText className="w-5 h-5" />
                    </button>
                    <button className="p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 rounded-lg transition-colors">
                        <Printer className="w-5 h-5" />
                    </button>
                    <button className="p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 rounded-lg transition-colors">
                        <Link2 className="w-5 h-5" />
                    </button>
                    <div className="w-6 h-px bg-slate-200 my-1" />
                    <button className="p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 rounded-lg transition-colors">
                        <Plus className="w-5 h-5" />
                    </button>
                </aside>
            </div>
        </div>
    );
}
// Note: MoreHorizontal icon is used in Editor but needs to be imported
