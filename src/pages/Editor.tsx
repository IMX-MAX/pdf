import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { getPdfLocal, getPdfFileLocal, savePdfAnnotationsLocal } from '@/lib/indexedDB';
import { downloadBlob, downloadPdfWithEdits } from '@/lib/pdfUtils';
import Toolbar from '@/components/editor/Toolbar';
import PdfCanvas, { PdfCanvasHandle } from '@/components/editor/PdfCanvas';
import LeftSidebar from '@/components/editor/LeftSidebar';
import PropertiesPanel from '@/components/editor/PropertiesPanel';
import StatusBar from '@/components/editor/StatusBar';
import SignaturePad from '@/components/editor/SignaturePad';
import { useAuth } from '@/contexts/AuthContext';
import { useEditorStore } from '@/store/editorStore';
import BrandLogo from '@/components/BrandLogo';
import {
    ChevronLeft,
    Share2,
    Bell,
    HelpCircle,
    Loader2,
    Download,
    ChevronDown,
    Search,
    PanelLeftOpen,
    PanelRightOpen,
} from 'lucide-react';
import { LocalPdf } from './Dashboard';

export default function Editor() {
    const { docId } = useParams<{ docId: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const {
        annotations,
        setAnnotations,
        clearAnnotations,
        pageRotations,
        setPageRotations,
        leftSidebarOpen,
        rightPanelOpen,
        setNumPages,
        setLeftSidebarTab,
        setLeftSidebarOpen,
        setRightPanelOpen,
        currentPage,
        nextSearchHit,
        prevSearchHit,
    } = useEditorStore();

    const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
    const [pdfMeta, setPdfMeta] = useState<LocalPdf | null>(null);
    const [fileUrl, setFileUrl] = useState<string | null>(null);
    const [rawBlob, setRawBlob] = useState<Blob | null>(null);
    const [loading, setLoading] = useState(true);
    const [downloadOpen, setDownloadOpen] = useState(false);

    const canvasRef = useRef<PdfCanvasHandle>(null);

    // ── Load PDF
    useEffect(() => {
        if (!docId) return;
        let objectUrl: string | null = null;

        (async () => {
            try {
                setLoading(true);
                clearAnnotations();
                const doc = await getPdfLocal(docId);
                setPdfMeta(doc);

                if (doc.annotations) setAnnotations(doc.annotations);
                setPageRotations(doc.pageRotations || {});

                const blob = await getPdfFileLocal(doc.storageFileId);
                setRawBlob(blob);
                objectUrl = URL.createObjectURL(blob);
                setFileUrl(objectUrl);
            } catch (e) {
                console.error('Failed to load PDF document', e);
                alert('Document not found');
                navigate('/dashboard');
            } finally {
                setLoading(false);
            }
        })();

        return () => {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [docId, navigate, clearAnnotations, setAnnotations, setPageRotations]);

    // ── Autosave annotations + page rotations
    useEffect(() => {
        if (!docId || loading) return;
        savePdfAnnotationsLocal(docId, annotations, pageRotations).catch(console.error);
    }, [annotations, pageRotations, docId, loading]);

    const handleDownloadOriginal = () => {
        if (rawBlob && pdfMeta) downloadBlob(rawBlob, pdfMeta.fileName);
        setDownloadOpen(false);
    };
    const handleDownloadEdits = () => {
        if (rawBlob && pdfMeta)
            downloadPdfWithEdits(rawBlob, pdfMeta.fileName, annotations, pageRotations);
        setDownloadOpen(false);
    };

    const jumpToPage = useCallback((page: number) => {
        canvasRef.current?.scrollToPage(page);
    }, []);

    const handlePdfLoaded = useCallback(
        (doc: pdfjsLib.PDFDocumentProxy) => {
            setPdfDoc(doc);
            setNumPages(doc.numPages);
        },
        [setNumPages]
    );

    // ── Global hotkeys
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const tgt = e.target as HTMLElement;
            const inField =
                tgt && (tgt.isContentEditable || tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA');

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                setLeftSidebarOpen(true);
                setLeftSidebarTab('search');
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
                e.preventDefault();
                useEditorStore.getState().toggleLeftSidebar();
                return;
            }

            if (inField) return;

            if (e.key === '[') {
                e.preventDefault();
                jumpToPage(Math.max(1, currentPage - 1));
            } else if (e.key === ']') {
                e.preventDefault();
                jumpToPage(Math.min(useEditorStore.getState().numPages, currentPage + 1));
            } else if (e.key === 'F3') {
                e.preventDefault();
                if (e.shiftKey) prevSearchHit();
                else nextSearchHit();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [
        currentPage,
        jumpToPage,
        nextSearchHit,
        prevSearchHit,
        setLeftSidebarOpen,
        setLeftSidebarTab,
    ]);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-slate-900" />
            </div>
        );
    }

    return (
        <div className="flex flex-col h-screen bg-slate-100 overflow-hidden text-slate-800 font-sans">
            {/* ── Top App Bar ── */}
            <header className="h-12 bg-white border-b border-slate-200 px-3 flex items-center justify-between shrink-0 z-40">
                <div className="flex items-center gap-2 min-w-0">
                    <BrandLogo showWordmark={false} imageClassName="h-5" className="mr-1" />
                    <button
                        onClick={() => navigate('/dashboard')}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-slate-600 hover:bg-slate-100 rounded-md transition-colors text-[12px] font-medium font-['Satoshi']"
                    >
                        <ChevronLeft size={14} />
                        Files
                    </button>
                    <div className="w-px h-5 bg-slate-200 mx-1" />
                    {!leftSidebarOpen && (
                        <button
                            onClick={() => useEditorStore.getState().toggleLeftSidebar()}
                            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
                            title="Show pages"
                        >
                            <PanelLeftOpen size={15} />
                        </button>
                    )}
                    {!rightPanelOpen && (
                        <button
                            onClick={() => setRightPanelOpen(true)}
                            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
                            title="Show properties"
                        >
                            <PanelRightOpen size={15} />
                        </button>
                    )}
                    <div className="flex flex-col min-w-0 ml-1">
                        <h1 className="text-[13px] font-semibold text-slate-900 truncate max-w-[40vw] font-['Satoshi']">
                            {pdfMeta?.fileName || 'Untitled'}
                        </h1>
                        <span className="text-[10px] text-slate-500 truncate font-['Satoshi']">
                            {pdfMeta?.lastModified
                                ? `Edited ${new Date(pdfMeta.lastModified).toLocaleString()}`
                                : 'All changes saved'}
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        onClick={() => {
                            useEditorStore.getState().setLeftSidebarTab('search');
                            useEditorStore.getState().setLeftSidebarOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-2 py-1.5 text-slate-600 hover:bg-slate-100 rounded-md text-[12px] font-medium"
                        title="Find in document (Ctrl+F)"
                    >
                        <Search size={14} />
                        <span className="hidden md:inline">Search</span>
                    </button>

                    <div className="relative">
                        <button
                            onClick={() => setDownloadOpen((o) => !o)}
                            className="inline-flex items-center gap-1.5 px-2 py-1.5 text-slate-600 hover:bg-slate-100 rounded-md text-[12px] font-medium"
                        >
                            <Download size={14} />
                            <span className="hidden md:inline">Download</span>
                            <ChevronDown size={11} />
                        </button>
                        {downloadOpen && (
                            <>
                                <div
                                    className="fixed inset-0 z-30"
                                    onClick={() => setDownloadOpen(false)}
                                />
                                <div className="absolute right-0 top-full mt-1 w-56 bg-white border border-slate-200 rounded-lg shadow-lg z-40 py-1">
                                    <button
                                        onClick={handleDownloadOriginal}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-[12px] text-slate-700 hover:bg-slate-50"
                                    >
                                        <Download size={13} className="text-slate-400" />
                                        Download original
                                    </button>
                                    <button
                                        onClick={handleDownloadEdits}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-[12px] text-slate-700 hover:bg-slate-50"
                                    >
                                        <Download size={13} className="text-slate-900" />
                                        Download with edits
                                    </button>
                                </div>
                            </>
                        )}
                    </div>

                    <button className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-[12px] font-medium shadow-sm">
                        <Share2 size={13} />
                        Share
                    </button>

                    <div className="w-px h-5 bg-slate-200 mx-1" />

                    <button
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                        title="Help"
                    >
                        <HelpCircle size={15} />
                    </button>
                    <button
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                        title="Notifications"
                    >
                        <Bell size={15} />
                    </button>
                    <div className="w-7 h-7 bg-gradient-to-br from-slate-800 to-slate-600 rounded-full flex items-center justify-center text-white font-semibold text-[12px] ml-1 shadow-sm">
                        {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                </div>
            </header>

            {/* ── Toolbar ── */}
            <Toolbar />

            {/* ── Main 3-pane area ── */}
            <div className="flex-1 flex overflow-hidden min-h-0">
                {leftSidebarOpen && (
                    <LeftSidebar pdfDoc={pdfDoc} onJumpToPage={jumpToPage} />
                )}

                <div className="flex-1 min-w-0 relative bg-slate-100">
                    <PdfCanvas
                        ref={canvasRef}
                        fileUrl={fileUrl}
                        onPdfDocLoaded={handlePdfLoaded}
                    />
                </div>

                {rightPanelOpen && <PropertiesPanel />}
            </div>

            {/* ── Status bar ── */}
            <StatusBar onJumpToPage={jumpToPage} />

            {/* ── Signature pad modal ── */}
            <SignaturePad />
        </div>
    );
}
