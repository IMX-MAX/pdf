import React, { useEffect, useState } from 'react';
import { useEditorStore } from '@/store/editorStore';
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Minus,
    Plus,
    PanelLeft,
    PanelRight,
    Maximize2,
    AlignJustify,
    Square,
} from 'lucide-react';
import clsx from 'clsx';

interface StatusBarProps {
    onJumpToPage: (page: number) => void;
}

export default function StatusBar({ onJumpToPage }: StatusBarProps) {
    const {
        currentPage,
        numPages,
        zoomScale,
        setZoomScale,
        fitMode,
        setFitMode,
        leftSidebarOpen,
        toggleLeftSidebar,
        rightPanelOpen,
        toggleRightPanel,
        annotations,
    } = useEditorStore();

    const [pageInput, setPageInput] = useState<string>(String(currentPage));

    useEffect(() => {
        setPageInput(String(currentPage));
    }, [currentPage]);

    const submitPage = () => {
        const n = parseInt(pageInput, 10);
        if (!isNaN(n) && n >= 1 && n <= numPages) onJumpToPage(n);
        else setPageInput(String(currentPage));
    };

    return (
        <footer className="h-8 bg-white border-t border-slate-200 px-3 flex items-center justify-between text-[11px] text-slate-600 shrink-0">
            {/* LEFT: panel toggles + annotation count */}
            <div className="flex items-center gap-1">
                <button
                    onClick={toggleLeftSidebar}
                    className={clsx(
                        'p-1 rounded transition-colors',
                        leftSidebarOpen
                            ? 'text-slate-900 bg-slate-100'
                            : 'text-slate-500 hover:bg-slate-100'
                    )}
                    title="Toggle pages panel (Ctrl+\\)"
                >
                    <PanelLeft size={13} />
                </button>
                <span className="text-slate-300 mx-1">·</span>
                <span className="tabular-nums font-['Satoshi']">
                    {annotations.length} {annotations.length === 1 ? 'annotation' : 'annotations'}
                </span>
            </div>

            {/* CENTER: page navigation */}
            <div className="flex items-center gap-1">
                <button
                    onClick={() => onJumpToPage(1)}
                    disabled={currentPage <= 1}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    title="First page"
                >
                    <ChevronsLeft size={13} />
                </button>
                <button
                    onClick={() => onJumpToPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage <= 1}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    title="Previous page ([)"
                >
                    <ChevronLeft size={13} />
                </button>
                <div className="flex items-center gap-1 mx-1">
                    <input
                        value={pageInput}
                        onChange={(e) => setPageInput(e.target.value)}
                        onBlur={submitPage}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') submitPage();
                        }}
                        className="w-9 text-center text-[11px] font-medium tabular-nums bg-slate-50 border border-slate-200 rounded px-1 py-0.5 focus:outline-none focus:ring-2 focus:ring-slate-200 focus:border-slate-900 font-['Satoshi']"
                    />
                    <span className="text-slate-400">/</span>
                    <span className="font-medium tabular-nums font-['Satoshi']">{numPages || 0}</span>
                </div>
                <button
                    onClick={() => onJumpToPage(Math.min(numPages, currentPage + 1))}
                    disabled={currentPage >= numPages}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    title="Next page (])"
                >
                    <ChevronRight size={13} />
                </button>
                <button
                    onClick={() => onJumpToPage(numPages)}
                    disabled={currentPage >= numPages}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    title="Last page"
                >
                    <ChevronsRight size={13} />
                </button>
            </div>

            {/* RIGHT: fit modes + zoom + right panel toggle */}
            <div className="flex items-center gap-1">
                <button
                    onClick={() => setFitMode('width')}
                    className={clsx(
                        'p-1 rounded transition-colors',
                        fitMode === 'width'
                            ? 'text-slate-900 bg-slate-100'
                            : 'text-slate-500 hover:bg-slate-100'
                    )}
                    title="Fit width"
                >
                    <AlignJustify size={13} />
                </button>
                <button
                    onClick={() => setFitMode('page')}
                    className={clsx(
                        'p-1 rounded transition-colors',
                        fitMode === 'page'
                            ? 'text-slate-900 bg-slate-100'
                            : 'text-slate-500 hover:bg-slate-100'
                    )}
                    title="Fit page"
                >
                    <Square size={13} />
                </button>
                <button
                    onClick={() => setFitMode('auto')}
                    className={clsx(
                        'p-1 rounded transition-colors',
                        fitMode === 'auto'
                            ? 'text-slate-900 bg-slate-100'
                            : 'text-slate-500 hover:bg-slate-100'
                    )}
                    title="Auto fit"
                >
                    <Maximize2 size={13} />
                </button>

                <span className="text-slate-300 mx-1">·</span>

                <button
                    onClick={() => setZoomScale((s) => Math.max(0.25, s - 0.1))}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100"
                    title="Zoom out (Ctrl+-)"
                >
                    <Minus size={13} />
                </button>
                <select
                    value={fitMode === 'custom' ? '' : ''}
                    onChange={(e) => {
                        const v = e.target.value;
                        if (v === 'width') setFitMode('width');
                        else if (v === 'page') setFitMode('page');
                        else if (v === 'auto') setFitMode('auto');
                        else if (v) setZoomScale(parseFloat(v));
                    }}
                    className="text-[11px] font-medium bg-transparent border border-slate-200 rounded px-1 py-0.5 hover:bg-slate-50 cursor-pointer focus:outline-none font-['Satoshi']"
                    title="Zoom"
                >
                    <option value="">{Math.round(zoomScale * 100)}%</option>
                    <option value="0.5">50%</option>
                    <option value="0.75">75%</option>
                    <option value="1">100%</option>
                    <option value="1.25">125%</option>
                    <option value="1.5">150%</option>
                    <option value="2">200%</option>
                    <option value="3">300%</option>
                    <option value="width">Fit width</option>
                    <option value="page">Fit page</option>
                    <option value="auto">Auto</option>
                </select>
                <button
                    onClick={() => setZoomScale((s) => Math.min(4, s + 0.1))}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100"
                    title="Zoom in (Ctrl++)"
                >
                    <Plus size={13} />
                </button>

                <span className="text-slate-300 mx-1">·</span>

                <button
                    onClick={toggleRightPanel}
                    className={clsx(
                        'p-1 rounded transition-colors',
                        rightPanelOpen
                            ? 'text-slate-900 bg-slate-100'
                            : 'text-slate-500 hover:bg-slate-100'
                    )}
                    title="Toggle properties panel"
                >
                    <PanelRight size={13} />
                </button>
            </div>
        </footer>
    );
}
