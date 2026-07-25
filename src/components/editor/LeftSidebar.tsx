import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { useEditorStore, SearchHit, Annotation } from '@/store/editorStore';
import {
    Files,
    List,
    Search,
    MessageSquare,
    ChevronRight,
    ChevronDown,
    X,
    ArrowUp,
    ArrowDown,
    PanelLeftClose,
    Trash2,
    Type as TypeIcon,
    Highlighter,
    Pen,
    Square,
} from 'lucide-react';
import clsx from 'clsx';

interface LeftSidebarProps {
    pdfDoc: pdfjsLib.PDFDocumentProxy | null;
    onJumpToPage: (page: number) => void;
}

interface OutlineNode {
    title: string;
    items?: OutlineNode[];
    dest?: any;
}

export default function LeftSidebar({ pdfDoc, onJumpToPage }: LeftSidebarProps) {
    const {
        leftSidebarTab,
        setLeftSidebarTab,
        toggleLeftSidebar,
        currentPage,
        numPages,
    } = useEditorStore();

    const TabBtn = ({
        id,
        icon: Icon,
        label,
    }: {
        id: typeof leftSidebarTab;
        icon: any;
        label: string;
    }) => (
        <button
            onClick={() => setLeftSidebarTab(id)}
            className={clsx(
                'flex flex-col items-center justify-center gap-0.5 flex-1 py-2 text-[10px] font-medium transition-colors',
                leftSidebarTab === id
                    ? 'text-slate-900 bg-slate-100'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            )}
            title={label}
        >
            <Icon size={16} />
            <span className="font-['Satoshi']">{label}</span>
        </button>
    );

    return (
        <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-hidden">
            {/* Tab strip */}
            <div className="flex items-stretch border-b border-slate-200">
                <TabBtn id="pages" icon={Files} label="Pages" />
                <TabBtn id="outline" icon={List} label="Outline" />
                <TabBtn id="search" icon={Search} label="Search" />
                <TabBtn id="comments" icon={MessageSquare} label="Comments" />
                <button
                    onClick={toggleLeftSidebar}
                    className="px-2 text-slate-400 hover:text-slate-700 hover:bg-slate-50 border-l border-slate-200"
                    title="Collapse sidebar"
                >
                    <PanelLeftClose size={14} />
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-hidden flex flex-col">
                {leftSidebarTab === 'pages' && (
                    <PagesPanel
                        pdfDoc={pdfDoc}
                        currentPage={currentPage}
                        numPages={numPages}
                        onJumpToPage={onJumpToPage}
                    />
                )}
                {leftSidebarTab === 'outline' && (
                    <OutlinePanel pdfDoc={pdfDoc} onJumpToPage={onJumpToPage} />
                )}
                {leftSidebarTab === 'search' && (
                    <SearchPanel pdfDoc={pdfDoc} onJumpToPage={onJumpToPage} />
                )}
                {leftSidebarTab === 'comments' && <CommentsPanel onJumpToPage={onJumpToPage} />}
            </div>
        </aside>
    );
}

// ─────────────────────────────────────────────────────────────────────
// Pages Panel — thumbnail grid
// ─────────────────────────────────────────────────────────────────────
function PagesPanel({
    pdfDoc,
    currentPage,
    numPages,
    onJumpToPage,
}: {
    pdfDoc: pdfjsLib.PDFDocumentProxy | null;
    currentPage: number;
    numPages: number;
    onJumpToPage: (page: number) => void;
}) {
    const pages = useMemo(() => Array.from({ length: numPages }, (_, i) => i + 1), [numPages]);

    return (
        <div className="overflow-y-auto px-3 py-3 flex flex-col gap-3">
            {pages.map((p) => (
                <PageThumbnail
                    key={p}
                    pdfDoc={pdfDoc}
                    pageNumber={p}
                    isCurrent={p === currentPage}
                    onClick={() => onJumpToPage(p)}
                />
            ))}
            {pages.length === 0 && (
                <div className="text-xs text-slate-400 text-center mt-8">No pages yet</div>
            )}
        </div>
    );
}

const thumbCache = new Map<string, string>();

function PageThumbnail({
    pdfDoc,
    pageNumber,
    isCurrent,
    onClick,
}: {
    pdfDoc: pdfjsLib.PDFDocumentProxy | null;
    pageNumber: number;
    isCurrent: boolean;
    onClick: () => void;
}) {
    const [dataUrl, setDataUrl] = useState<string | null>(null);
    const containerRef = useRef<HTMLButtonElement>(null);
    const pageRotations = useEditorStore((s) => s.pageRotations);
    const rotation = pageRotations[pageNumber] || 0;

    useEffect(() => {
        if (!pdfDoc) return;
        const cacheKey = `${(pdfDoc as any).fingerprints?.[0] || 'doc'}-${pageNumber}-${rotation}`;
        if (thumbCache.has(cacheKey)) {
            setDataUrl(thumbCache.get(cacheKey)!);
            return;
        }

        let cancelled = false;
        (async () => {
            try {
                const page = await pdfDoc.getPage(pageNumber);
                const totalRotation = (((page.rotate + rotation) % 360) + 360) % 360;
                const viewport = page.getViewport({ scale: 0.25, rotation: totalRotation });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
                const url = canvas.toDataURL('image/jpeg', 0.7);
                if (!cancelled) {
                    thumbCache.set(cacheKey, url);
                    setDataUrl(url);
                }
            } catch (e) {
                /* render cancelled, ignore */
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [pdfDoc, pageNumber, rotation]);

    useEffect(() => {
        if (isCurrent && containerRef.current) {
            containerRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }, [isCurrent]);

    return (
        <button
            ref={containerRef}
            onClick={onClick}
            className={clsx(
                'group flex flex-col items-center gap-1.5 outline-none transition-all',
                isCurrent && 'scale-[1.02]'
            )}
        >
            <div
                className={clsx(
                    'w-full aspect-[3/4] rounded-md overflow-hidden flex items-center justify-center transition-all',
                    isCurrent
                        ? 'ring-2 ring-slate-900 shadow-md shadow-slate-900/10'
                        : 'ring-1 ring-slate-200 group-hover:ring-slate-300 shadow-sm'
                )}
            >
                {dataUrl ? (
                    <img src={dataUrl} alt={`Page ${pageNumber}`} className="w-full h-full object-contain bg-white" />
                ) : (
                    <div className="w-full h-full bg-slate-100 animate-pulse" />
                )}
            </div>
            <span
                className={clsx(
                    'text-[10px] font-medium tabular-nums',
                    isCurrent ? 'text-slate-900' : 'text-slate-500'
                )}
            >
                {pageNumber}
            </span>
        </button>
    );
}

// ─────────────────────────────────────────────────────────────────────
// Outline / Bookmarks
// ─────────────────────────────────────────────────────────────────────
function OutlinePanel({
    pdfDoc,
    onJumpToPage,
}: {
    pdfDoc: pdfjsLib.PDFDocumentProxy | null;
    onJumpToPage: (page: number) => void;
}) {
    const [outline, setOutline] = useState<OutlineNode[] | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!pdfDoc) return;
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                const o = (await pdfDoc.getOutline()) as OutlineNode[] | null;
                if (!cancelled) setOutline(o);
            } catch {
                if (!cancelled) setOutline(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [pdfDoc]);

    const handleClick = async (node: OutlineNode) => {
        if (!pdfDoc || !node.dest) return;
        try {
            const dest =
                typeof node.dest === 'string' ? await pdfDoc.getDestination(node.dest) : node.dest;
            if (dest && dest[0]) {
                const ref = dest[0];
                const idx = await pdfDoc.getPageIndex(ref);
                onJumpToPage(idx + 1);
            }
        } catch {
            /* noop */
        }
    };

    if (loading) {
        return <div className="text-xs text-slate-400 text-center mt-8">Loading outline…</div>;
    }
    if (!outline || outline.length === 0) {
        return (
            <div className="text-xs text-slate-400 text-center mt-8 px-4">
                This document has no outline.
            </div>
        );
    }
    return (
        <div className="overflow-y-auto py-2">
            {outline.map((n, i) => (
                <OutlineEntry key={i} node={n} depth={0} onJump={handleClick} />
            ))}
        </div>
    );
}

function OutlineEntry({
    node,
    depth,
    onJump,
}: {
    node: OutlineNode;
    depth: number;
    onJump: (n: OutlineNode) => void;
}) {
    const [open, setOpen] = useState(true);
    const hasChildren = !!node.items && node.items.length > 0;

    return (
        <div>
            <div
                className="flex items-center gap-1 hover:bg-slate-50 cursor-pointer text-[12px] text-slate-700 py-1 pr-2"
                style={{ paddingLeft: depth * 12 + 6 }}
            >
                {hasChildren ? (
                    <button
                        onClick={() => setOpen((o) => !o)}
                        className="text-slate-400 hover:text-slate-700"
                    >
                        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                ) : (
                    <span className="w-3" />
                )}
                <span className="truncate flex-1" onClick={() => onJump(node)} title={node.title}>
                    {node.title}
                </span>
            </div>
            {hasChildren && open && (
                <div>
                    {node.items!.map((c, i) => (
                        <OutlineEntry key={i} node={c} depth={depth + 1} onJump={onJump} />
                    ))}
                </div>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────
// Search panel (full text)
// ─────────────────────────────────────────────────────────────────────
function SearchPanel({
    pdfDoc,
    onJumpToPage,
}: {
    pdfDoc: pdfjsLib.PDFDocumentProxy | null;
    onJumpToPage: (page: number) => void;
}) {
    const {
        searchQuery,
        setSearchQuery,
        searchHits,
        setSearchHits,
        currentSearchIndex,
        setCurrentSearchIndex,
        searchCaseSensitive,
        setSearchCaseSensitive,
        searchWholeWord,
        setSearchWholeWord,
        nextSearchHit,
        prevSearchHit,
    } = useEditorStore();

    const [searching, setSearching] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const runSearch = async () => {
        if (!pdfDoc || !searchQuery.trim()) {
            setSearchHits([]);
            return;
        }
        setSearching(true);
        const flags = searchCaseSensitive ? 'g' : 'gi';
        const escaped = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = searchWholeWord ? `\\b${escaped}\\b` : escaped;
        const re = new RegExp(pattern, flags);

        const hits: SearchHit[] = [];
        try {
            for (let p = 1; p <= pdfDoc.numPages; p++) {
                const page = await pdfDoc.getPage(p);
                const content = await page.getTextContent();
                // Match PdfCanvas concat (no spaces) so on-page highlights align with hit count
                const fullText = content.items.map((it: any) => it.str || '').join('');
                let m: RegExpExecArray | null;
                while ((m = re.exec(fullText)) !== null) {
                    const start = Math.max(0, m.index - 30);
                    const end = Math.min(fullText.length, m.index + m[0].length + 30);
                    hits.push({
                        pageIndex: p,
                        rects: [],
                        text: m[0],
                        snippet: fullText.slice(start, end),
                    });
                    if (!re.global) break;
                }
            }
            setSearchHits(hits);
        } finally {
            setSearching(false);
        }
    };

    return (
        <div className="flex flex-col h-full">
            <div className="p-3 border-b border-slate-200 space-y-2">
                <div className="relative">
                    <Search
                        size={14}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                        ref={inputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') runSearch();
                        }}
                        placeholder="Find in document"
                        className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-200 focus:border-slate-900"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => {
                                setSearchQuery('');
                                setSearchHits([]);
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                            <X size={12} />
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                            type="checkbox"
                            className="accent-slate-900"
                            checked={searchCaseSensitive}
                            onChange={(e) => setSearchCaseSensitive(e.target.checked)}
                        />
                        Match case
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                            type="checkbox"
                            className="accent-slate-900"
                            checked={searchWholeWord}
                            onChange={(e) => setSearchWholeWord(e.target.checked)}
                        />
                        Whole word
                    </label>
                </div>
                <div className="flex items-center justify-between">
                    <button
                        onClick={runSearch}
                        disabled={searching}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md disabled:opacity-50"
                    >
                        {searching ? 'Searching…' : 'Search'}
                    </button>
                    <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-500 tabular-nums">
                            {searchHits.length === 0
                                ? '0 results'
                                : `${currentSearchIndex + 1} / ${searchHits.length}`}
                        </span>
                        <button
                            onClick={prevSearchHit}
                            disabled={searchHits.length === 0}
                            className="p-1 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30"
                        >
                            <ArrowUp size={12} />
                        </button>
                        <button
                            onClick={nextSearchHit}
                            disabled={searchHits.length === 0}
                            className="p-1 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30"
                        >
                            <ArrowDown size={12} />
                        </button>
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto">
                {searchHits.map((hit, i) => (
                    <button
                        key={i}
                        onClick={() => {
                            setCurrentSearchIndex(i);
                            onJumpToPage(hit.pageIndex);
                        }}
                        className={clsx(
                            'w-full text-left px-3 py-2 border-b border-slate-100 hover:bg-slate-50 transition-colors',
                            i === currentSearchIndex && 'bg-slate-100'
                        )}
                    >
                        <div className="flex items-center justify-between mb-0.5">
                            <span className="text-[10px] font-semibold text-slate-400 uppercase">
                                Page {hit.pageIndex}
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-700 leading-snug">
                            <Highlight text={hit.snippet} match={hit.text} />
                        </p>
                    </button>
                ))}
                {searchQuery && !searching && searchHits.length === 0 && (
                    <div className="text-xs text-slate-400 text-center mt-6">
                        No matches found.
                    </div>
                )}
            </div>
        </div>
    );
}

function Highlight({ text, match }: { text: string; match: string }) {
    if (!match) return <>{text}</>;
    const idx = text.toLowerCase().indexOf(match.toLowerCase());
    if (idx < 0) return <>{text}</>;
    return (
        <>
            …{text.slice(0, idx)}
            <mark className="bg-yellow-200 rounded px-0.5">{text.slice(idx, idx + match.length)}</mark>
            {text.slice(idx + match.length)}…
        </>
    );
}

// ─────────────────────────────────────────────────────────────────────
// Comments / Annotations list
// ─────────────────────────────────────────────────────────────────────
function CommentsPanel({ onJumpToPage }: { onJumpToPage: (page: number) => void }) {
    const annotations = useEditorStore((s) => s.annotations);
    const removeAnnotation = useEditorStore((s) => s.removeAnnotation);
    const setActiveTextAnnotationId = useEditorStore((s) => s.setActiveTextAnnotationId);

    const list = useMemo(() => {
        return [...annotations]
            .filter((a) =>
                ['text', 'comment', 'highlight', 'text-highlight', 'draw', 'shape'].includes(a.type)
            )
            .sort((a, b) => (a.pageIndex - b.pageIndex) || (a.createdAt || '').localeCompare(b.createdAt || ''));
    }, [annotations]);

    if (list.length === 0) {
        return (
            <div className="text-xs text-slate-400 text-center mt-8 px-4">
                Comments and annotations you add will appear here.
            </div>
        );
    }

    const iconFor = (a: Annotation) => {
        switch (a.type) {
            case 'text':
                return <TypeIcon size={12} />;
            case 'comment':
                return <MessageSquare size={12} />;
            case 'highlight':
            case 'text-highlight':
                return <Highlighter size={12} />;
            case 'draw':
                return <Pen size={12} />;
            case 'shape':
                return <Square size={12} />;
            default:
                return null;
        }
    };

    const labelFor = (a: Annotation) => {
        switch (a.type) {
            case 'text':
                return a.text || 'Text';
            case 'comment':
                return a.text || 'Comment';
            case 'highlight':
                return 'Highlight';
            case 'text-highlight':
                return 'Text highlight';
            case 'draw':
                return 'Drawing';
            case 'shape':
                return `${a.shapeType || 'Shape'}`;
            default:
                return a.type;
        }
    };

    return (
        <div className="flex-1 overflow-y-auto">
            {list.map((a) => (
                <div
                    key={a.id}
                    className="group px-3 py-2.5 border-b border-slate-100 hover:bg-slate-50 cursor-pointer flex gap-2.5"
                    onClick={() => {
                        onJumpToPage(a.pageIndex);
                        if (a.type === 'text' || a.type === 'comment') setActiveTextAnnotationId(a.id);
                    }}
                >
                    <div
                        className="w-6 h-6 rounded flex items-center justify-center shrink-0"
                        style={{
                            background: (a.color || '#64748b') + '22',
                            color: a.color || '#64748b',
                        }}
                    >
                        {iconFor(a)}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold text-slate-400 uppercase">
                                Page {a.pageIndex}
                            </span>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    removeAnnotation(a.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500"
                            >
                                <Trash2 size={12} />
                            </button>
                        </div>
                        <p className="text-[12px] text-slate-700 truncate">{labelFor(a)}</p>
                    </div>
                </div>
            ))}
        </div>
    );
}
