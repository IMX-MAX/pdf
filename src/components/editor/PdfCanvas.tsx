import {
    useEffect,
    useRef,
    useState,
    useImperativeHandle,
    forwardRef,
    MouseEvent as ReactMouseEvent,
    useCallback,
    useMemo,
} from'react';
import * as pdfjsLib from'pdfjs-dist';
import'pdfjs-dist/web/pdf_viewer.css';
import { useEditorStore, Annotation, MarkupStyle, ToolType } from'@/store/editorStore';
import { Loader2 } from'lucide-react';
import clsx from'clsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url
).toString();

export interface PdfCanvasHandle {
    scrollToPage: (page: number) => void;
}

interface PdfCanvasProps {
    fileUrl: string | null;
    onPdfDocLoaded: (doc: pdfjsLib.PDFDocumentProxy) => void;
}

// ─────────────────────────────────────────────────────────────────────
// Utilities
// ─────────────────────────────────────────────────────────────────────

const dist = (ax: number, ay: number, bx: number, by: number) =>
    Math.hypot(ax - bx, ay - by);

const pointToSegmentDist = (
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
};

const annotationBounds = (a: Annotation) => {
    if (
        a.x !== undefined &&
        a.y !== undefined &&
        a.width !== undefined &&
        a.height !== undefined
    ) {
        const x = Math.min(a.x, a.x + a.width);
        const y = Math.min(a.y, a.y + a.height);
        return { x, y, w: Math.abs(a.width), h: Math.abs(a.height) };
    }
    if (a.points && a.points.length) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        a.points.forEach((p) => {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        });
        return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    if (a.rects && a.rects.length) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        a.rects.forEach((r) => {
            if (r.x < minX) minX = r.x;
            if (r.x + r.w > maxX) maxX = r.x + r.w;
            if (r.y < minY) minY = r.y;
            if (r.y + r.h > maxY) maxY = r.y + r.h;
        });
        return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    if (a.x !== undefined && a.y !== undefined) {
        if (a.type ==='caret') {
            const h = a.height || 14;
            return { x: a.x - 6, y: a.y, w: 12, h: h + 10 };
        }
        return { x: a.x, y: a.y, w: 100, h: 20 };
    }
    return null;
};

type ResizeHandle ='nw' |'ne' |'sw' |'se';

const RESIZE_HANDLE_SIZE = 8;

const RESIZABLE_TYPES = new Set(['shape','signature','text','comment']);

const getResizeHandleAt = (
    a: Annotation,
    px: number,
    py: number,
    zoomScale: number
): ResizeHandle | null => {
    // Lines/arrows keep endpoint feel via shape bounds corners; freehand/markup are not resized.
    if (!RESIZABLE_TYPES.has(a.type)) return null;
    if (a.type ==='shape' && (a.shapeType ==='line' || a.shapeType ==='arrow')) return null;
    const b = annotationBounds(a);
    if (!b) return null;
    const hitRadius = RESIZE_HANDLE_SIZE / zoomScale;
    const handles: { handle: ResizeHandle; x: number; y: number }[] = [
        { handle:'nw', x: b.x, y: b.y },
        { handle:'ne', x: b.x + b.w, y: b.y },
        { handle:'sw', x: b.x, y: b.y + b.h },
        { handle:'se', x: b.x + b.w, y: b.y + b.h },
    ];
    const hit = handles.find((h) => Math.abs(px - h.x) <= hitRadius && Math.abs(py - h.y) <= hitRadius);
    return hit?.handle || null;
};

const pointInBounds = (
    b: { x: number; y: number; w: number; h: number },
    px: number,
    py: number,
    pad = 0
) => px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad;

/**
 * Hit-test an annotation.
 * - `precise`: stroke/edge aware (eraser + drawing tools)
 * - `select`: consistent clickable bounds so every type selects the same way
 */
const hitTestAnnotation = (
    a: Annotation,
    px: number,
    py: number,
    tolerance = 6,
    mode:'precise' |'select' ='precise'
): boolean => {
    if (mode ==='select') {
        if (a.type ==='shape' && (a.shapeType ==='line' || a.shapeType ==='arrow')) {
            return (
                pointToSegmentDist(
                    px,
                    py,
                    a.x ?? 0,
                    a.y ?? 0,
                    (a.x ?? 0) + (a.width ?? 0),
                    (a.y ?? 0) + (a.height ?? 0)
                ) < Math.max(tolerance, (a.thickness || 2) / 2 + 4)
            );
        }
        if (a.type ==='draw' || a.type ==='highlight') {
            if (!a.points || a.points.length === 0) return false;
            // Prefer stroke hit, fall back to padded bounds for easier selection.
            if (a.points.length === 1) {
                return dist(px, py, a.points[0].x, a.points[0].y) < Math.max(tolerance, 8);
            }
            const t = Math.max(tolerance, (a.thickness || 2) / 2 + 4);
            for (let i = 1; i < a.points.length; i++) {
                if (
                    pointToSegmentDist(
                        px,
                        py,
                        a.points[i - 1].x,
                        a.points[i - 1].y,
                        a.points[i].x,
                        a.points[i].y
                    ) < t
                ) {
                    return true;
                }
            }
            const b = annotationBounds(a);
            return !!b && pointInBounds(b, px, py, 4);
        }
        const b = annotationBounds(a);
        return !!b && pointInBounds(b, px, py, 2);
    }

    if (a.type ==='draw' || a.type ==='highlight') {
        if (!a.points || a.points.length === 0) return false;
        if (a.points.length === 1) return dist(px, py, a.points[0].x, a.points[0].y) < tolerance;
        const t = Math.max(tolerance, (a.thickness || 2) / 2 + 2);
        for (let i = 1; i < a.points.length; i++) {
            const d = pointToSegmentDist(
                px,
                py,
                a.points[i - 1].x,
                a.points[i - 1].y,
                a.points[i].x,
                a.points[i].y
            );
            if (d < t) return true;
        }
        return false;
    }
    if (a.type ==='text-highlight') {
        if (!a.rects) return false;
        return a.rects.some(
            (r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
        );
    }
    if (a.type ==='shape') {
        const b = annotationBounds(a);
        if (!b) return false;
        if (a.shapeType ==='line' || a.shapeType ==='arrow') {
            return (
                pointToSegmentDist(
                    px,
                    py,
                    a.x ?? 0,
                    a.y ?? 0,
                    (a.x ?? 0) + (a.width ?? 0),
                    (a.y ?? 0) + (a.height ?? 0)
                ) < Math.max(tolerance, (a.thickness || 2) / 2 + 4)
            );
        }
        if (a.shapeType ==='circle') {
            const cx = b.x + b.w / 2;
            const cy = b.y + b.h / 2;
            const rx = b.w / 2 || 1;
            const ry = b.h / 2 || 1;
            const v = ((px - cx) * (px - cx)) / (rx * rx) + ((py - cy) * (py - cy)) / (ry * ry);
            if (a.fillColor && a.fillColor !=='transparent') return v <= 1.05;
            return Math.abs(v - 1) < 0.18;
        }
        if (a.fillColor && a.fillColor !=='transparent') {
            return pointInBounds(b, px, py);
        }
        const onLeft = Math.abs(px - b.x) < tolerance && py >= b.y - tolerance && py <= b.y + b.h + tolerance;
        const onRight = Math.abs(px - (b.x + b.w)) < tolerance && py >= b.y - tolerance && py <= b.y + b.h + tolerance;
        const onTop = Math.abs(py - b.y) < tolerance && px >= b.x - tolerance && px <= b.x + b.w + tolerance;
        const onBot = Math.abs(py - (b.y + b.h)) < tolerance && px >= b.x - tolerance && px <= b.x + b.w + tolerance;
        return onLeft || onRight || onTop || onBot;
    }
    if (a.type ==='signature' || a.type ==='text' || a.type ==='comment' || a.type ==='caret') {
        const b = annotationBounds(a);
        if (!b) return false;
        return pointInBounds(b, px, py);
    }
    return false;
};

// Annotation text is plain text (captured via innerText); escape it before
// injecting into the contentEditable div so markup can't execute.
const escapeHtml = (s: string) =>
    s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

const moveAnnotationBy = (a: Annotation, dx: number, dy: number): Partial<Annotation> => {
    const partial: Partial<Annotation> = {};
    if (a.x !== undefined) partial.x = a.x + dx;
    if (a.y !== undefined) partial.y = a.y + dy;
    if (a.points) partial.points = a.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    if (a.rects) partial.rects = a.rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy }));
    return partial;
};

const resizeAnnotationFromHandle = (
    a: Annotation,
    handle: ResizeHandle,
    dx: number,
    dy: number
): Partial<Annotation> => {
    const x = a.x || 0;
    const y = a.y || 0;
    const width = a.width || annotationBounds(a)?.w || 1;
    const height = a.height || annotationBounds(a)?.h || 1;
    let nextX = x;
    let nextY = y;
    let nextWidth = width;
    let nextHeight = height;

    if (handle.includes('e')) nextWidth = width + dx;
    if (handle.includes('s')) nextHeight = height + dy;
    if (handle.includes('w')) {
        nextX = x + dx;
        nextWidth = width - dx;
    }
    if (handle.includes('n')) {
        nextY = y + dy;
        nextHeight = height - dy;
    }

    const minSize = a.type ==='signature' ? 20 : 8;
    if (Math.abs(nextWidth) < minSize) nextWidth = Math.sign(nextWidth || 1) * minSize;
    if (Math.abs(nextHeight) < minSize) nextHeight = Math.sign(nextHeight || 1) * minSize;

    return { x: nextX, y: nextY, width: nextWidth, height: nextHeight };
};

// ─────────────────────────────────────────────────────────────────────
// Text Annotation overlay (text + comment popup)
// ─────────────────────────────────────────────────────────────────────
const TextAnnotationElement = ({
    ann,
    isActive,
    isHoverable,
    forceEditing,
    showDomHandles,
    zoomScale,
    viewportWidth,
    removeAnnotation,
    updateAnnotation,
    setActiveTextAnnotationId,
    onEditEnd,
}: {
    ann: Annotation;
    isActive: boolean;
    isHoverable: boolean;
    forceEditing?: boolean;
    /** When false, selection chrome comes from the canvas overlay (select tool). */
    showDomHandles?: boolean;
    zoomScale: number;
    viewportWidth: number;
    removeAnnotation: (id: string) => void;
    updateAnnotation: (id: string, partial: Partial<Annotation>, saveHistory?: boolean) => void;
    setActiveTextAnnotationId: (id: string | null) => void;
    onEditEnd?: () => void;
}) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const textRef = useRef(ann.text ||'');
    const [isEditing, setIsEditing] = useState(false);

    const [isDragging, setIsDragging] = useState(false);
    const dragStartPos = useRef({ x: 0, y: 0, initialAnnX: 0, initialAnnY: 0 });
    const [resizeHandle, setResizeHandle] = useState<ResizeHandle | null>(null);
    const resizeStart = useRef({
        x: 0,
        y: 0,
        initialX: 0,
        initialY: 0,
        initialWidth: 0,
        initialHeight: 0,
    });
    const commitText = useCallback(() => {
        const val = textRef.current;
        setIsEditing(false);
        onEditEnd?.();
        if (!val.trim() && !ann.text) removeAnnotation(ann.id);
        else if (val !== ann.text) updateAnnotation(ann.id, { text: val }, true);
    }, [ann.id, ann.text, onEditEnd, removeAnnotation, updateAnnotation]);

    useEffect(() => {
        if (!isActive) {
            setIsEditing(false);
            return;
        }
        if (forceEditing || !ann.text) setIsEditing(true);
    }, [ann.text, forceEditing, isActive]);

    useEffect(() => {
        textRef.current = ann.text ||'';
    }, [ann.text]);

    useEffect(() => {
        if (!isEditing) return;
        const handlePointerDown = (e: MouseEvent) => {
            const root = rootRef.current;
            if (!root || root.contains(e.target as Node)) return;
            commitText();
            setActiveTextAnnotationId(ann.id);
            e.preventDefault();
            e.stopPropagation();
        };
        document.addEventListener('mousedown', handlePointerDown, true);
        return () => document.removeEventListener('mousedown', handlePointerDown, true);
    }, [ann.id, commitText, isEditing, setActiveTextAnnotationId]);

    useEffect(() => {
        const handleGlobalMouseMove = (e: MouseEvent) => {
            if (isDragging) {
                const dx = (e.clientX - dragStartPos.current.x) / zoomScale;
                const dy = (e.clientY - dragStartPos.current.y) / zoomScale;
                updateAnnotation(
                    ann.id,
                    {
                        x: dragStartPos.current.initialAnnX + dx,
                        y: dragStartPos.current.initialAnnY + dy,
                    },
                    false
                );
            }
            if (resizeHandle) {
                const dx = (e.clientX - resizeStart.current.x) / zoomScale;
                const dy = (e.clientY - resizeStart.current.y) / zoomScale;
                let nextX = resizeStart.current.initialX;
                let nextY = resizeStart.current.initialY;
                let nextWidth = resizeStart.current.initialWidth;
                let nextHeight = resizeStart.current.initialHeight;

                if (resizeHandle.includes('e')) nextWidth = resizeStart.current.initialWidth + dx;
                if (resizeHandle.includes('s')) nextHeight = resizeStart.current.initialHeight + dy;
                if (resizeHandle.includes('w')) {
                    nextX = resizeStart.current.initialX + dx;
                    nextWidth = resizeStart.current.initialWidth - dx;
                }
                if (resizeHandle.includes('n')) {
                    nextY = resizeStart.current.initialY + dy;
                    nextHeight = resizeStart.current.initialHeight - dy;
                }

                nextWidth = Math.max(40, nextWidth);
                nextHeight = Math.max((ann.fontSize || 16) * 1.5, nextHeight);
                updateAnnotation(
                    ann.id,
                    { x: nextX, y: nextY, width: nextWidth, height: nextHeight },
                    false
                );
            }
        };
        const handleGlobalMouseUp = (e: MouseEvent) => {
            if (isDragging) {
                setIsDragging(false);
                const dx = (e.clientX - dragStartPos.current.x) / zoomScale;
                const dy = (e.clientY - dragStartPos.current.y) / zoomScale;
                const nextX = dragStartPos.current.initialAnnX + dx;
                const nextY = dragStartPos.current.initialAnnY + dy;
                updateAnnotation(
                    ann.id,
                    {
                        x: nextX,
                        y: nextY,
                    },
                    false
                );
                if (
                    nextX !== dragStartPos.current.initialAnnX ||
                    nextY !== dragStartPos.current.initialAnnY
                ) {
                    useEditorStore.setState((state) => ({
                        pastAnnotations: [
                            ...state.pastAnnotations,
                            state.annotations.map((a) =>
                                a.id === ann.id
                                    ? {
                                          ...a,
                                          x: dragStartPos.current.initialAnnX,
                                          y: dragStartPos.current.initialAnnY,
                                      }
                                    : a
                            ),
                        ],
                        futureAnnotations: [],
                    }));
                }
            }
            if (resizeHandle) {
                setResizeHandle(null);
                const latest = useEditorStore.getState().annotations.find((a) => a.id === ann.id);
                if (latest) {
                    const moved =
                        latest.x !== resizeStart.current.initialX ||
                        latest.y !== resizeStart.current.initialY ||
                        latest.width !== resizeStart.current.initialWidth ||
                        latest.height !== resizeStart.current.initialHeight;
                    if (moved) {
                        useEditorStore.setState((state) => ({
                            pastAnnotations: [
                                ...state.pastAnnotations,
                                state.annotations.map((a) =>
                                    a.id === ann.id
                                        ? {
                                              ...a,
                                              x: resizeStart.current.initialX,
                                              y: resizeStart.current.initialY,
                                              width: resizeStart.current.initialWidth,
                                              height: resizeStart.current.initialHeight,
                                          }
                                        : a
                                ),
                            ],
                            futureAnnotations: [],
                        }));
                    }
                }
            }
        };

        if (isDragging || resizeHandle) {
            document.addEventListener('mousemove', handleGlobalMouseMove);
            document.addEventListener('mouseup', handleGlobalMouseUp);
        }
        return () => {
            document.removeEventListener('mousemove', handleGlobalMouseMove);
            document.removeEventListener('mouseup', handleGlobalMouseUp);
        };
    }, [ann.fontSize, ann.id, isDragging, resizeHandle, updateAnnotation, zoomScale]);

    const handleMouseDown = (e: ReactMouseEvent) => {
        if (!isHoverable) return;
        e.stopPropagation();
        setActiveTextAnnotationId(ann.id);
        if (
            !isEditing ||
            e.target === e.currentTarget ||
            (e.target as HTMLElement).tagName !=='DIV'
        ) {
            setIsDragging(true);
            dragStartPos.current = {
                x: e.clientX,
                y: e.clientY,
                initialAnnX: ann.x || 0,
                initialAnnY: ann.y || 0,
            };
        }
    };

    const handleResizeMouseDown = (handle: ResizeHandle) => (e: ReactMouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveTextAnnotationId(ann.id);
        setIsEditing(false);
        setResizeHandle(handle);
        resizeStart.current = {
            x: e.clientX,
            y: e.clientY,
            initialX: ann.x || 0,
            initialY: ann.y || 0,
            initialWidth: ann.width || 180,
            initialHeight: ann.height || (ann.fontSize || 16) * 1.5,
        };
    };

    const interactive = isHoverable || isEditing;

    return (
        <div
            ref={rootRef}
            className={clsx(
'absolute flex flex-col items-start group',
                interactive
                    ? isDragging
                        ?'pointer-events-auto cursor-grabbing'
                        : isEditing
                          ?'pointer-events-auto cursor-text'
                          :'pointer-events-auto cursor-grab'
                    :'pointer-events-none'
            )}
            style={{ left: (ann.x || 0) * zoomScale, top: (ann.y || 0) * zoomScale }}
            onMouseDown={handleMouseDown}
        >
            <div className="relative">
                <div
                    contentEditable={isEditing}
                    suppressContentEditableWarning
                    onDoubleClick={(e) => {
                        e.stopPropagation();
                        setActiveTextAnnotationId(ann.id);
                        setIsEditing(true);
                    }}
                    onBlur={commitText}
                    onMouseDown={(e) => {
                        if (isEditing) e.stopPropagation();
                    }}
                    onInput={(e) => {
                        textRef.current = e.currentTarget.innerText;
                    }}
                    className={clsx(
'outline-none bg-transparent break-words whitespace-pre-wrap rounded',
                        isEditing
                            ?'border-2 border-blue-500 bg-white/85 shadow-md min-w-[100px] cursor-text'
                            : isActive && showDomHandles
                              ?'border-2 border-blue-400 bg-white/40 shadow-sm min-w-[50px] cursor-grab select-none'
                              :'border-2 border-transparent select-none',
                        !isEditing && !showDomHandles && isActive &&'bg-transparent',
                        ann.type ==='comment' ?'bg-yellow-100/95 text-sm shadow-sm' :''
                    )}
                    style={{
                        fontSize: `${(ann.fontSize || 16) * zoomScale}px`,
                        color: ann.color,
                        fontFamily: ann.fontFamily ||'sans-serif',
                        fontWeight: ann.isBold ?'bold' :'normal',
                        fontStyle: ann.isItalic ?'italic' :'normal',
                        textDecoration: ann.isUnderline ?'underline' :'none',
                        lineHeight: 1.4,
                        width: `${(ann.width || 180) * zoomScale}px`,
                        minHeight: `${(ann.height || (ann.fontSize || 16) * 1.5) * zoomScale}px`,
                        padding:'4px 8px',
                        maxWidth: `${Math.max(200, viewportWidth - (ann.x || 0) * zoomScale - 40)}px`,
                    }}
                    ref={(el) => {
                        if (el && isEditing && document.activeElement !== el) {
                            el.focus();
                            try {
                                const range = document.createRange();
                                const sel = window.getSelection();
                                range.selectNodeContents(el);
                                range.collapse(false);
                                sel?.removeAllRanges();
                                sel?.addRange(range);
                            } catch {
                                /* ignore selection errors */
                            }
                        }
                    }}
                    dangerouslySetInnerHTML={{ __html: escapeHtml(ann.text ||'') }}
                />
                {isActive && showDomHandles && (
                    <>
                        <div
                            className="absolute -top-1.5 -left-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white cursor-nwse-resize"
                            onMouseDown={handleResizeMouseDown('nw')}
                        />
                        <div
                            className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white cursor-nesw-resize"
                            onMouseDown={handleResizeMouseDown('ne')}
                        />
                        <div
                            className="absolute -bottom-1.5 -left-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white cursor-nesw-resize"
                            onMouseDown={handleResizeMouseDown('sw')}
                        />
                        <div
                            className="absolute -bottom-1.5 -right-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white cursor-nwse-resize"
                            onMouseDown={handleResizeMouseDown('se')}
                        />
                    </>
                )}
            </div>
        </div>
    );
};

// ─────────────────────────────────────────────────────────────────────
// Single page renderer
// ─────────────────────────────────────────────────────────────────────
const PdfPage = ({
    pdfDoc,
    pageNumber,
    zoomScale,
    rotation,
    pageRefSetter,
}: {
    pdfDoc: pdfjsLib.PDFDocumentProxy;
    pageNumber: number;
    zoomScale: number;
    rotation: number;
    pageRefSetter: (pageNumber: number, el: HTMLDivElement | null) => void;
}) => {
    const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
    const textLayerRef = useRef<HTMLDivElement>(null);
    const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);

    const [viewport, setViewport] = useState<any>(null);
    // Bumped every time the pdfjs TextLayer has finished rendering its spans.
    // Used to re-apply search highlighting after each text-layer rebuild.
    const [textLayerVersion, setTextLayerVersion] = useState(0);

    const {
        activeTool,
        annotations,
        addAnnotation,
        updateAnnotation,
        strokeColor,
        penMode,
        drawThickness,
        highlighterThickness,
        drawOpacity,
        highlightColor,
        markupStyle,
        fillColor,
        shapeType,
        fontSize,
        textColor,
        removeAnnotation,
        removeAnnotations,
        eraserSize,
        activeTextAnnotationId,
        setActiveTextAnnotationId,
        selectedAnnotationIds,
        setSelectedAnnotationIds,
        searchQuery,
        searchHits,
        currentSearchIndex,
        searchCaseSensitive,
        searchWholeWord,
        signatureDataUrl,
        setSignatureModalOpen,
        stampDataUrl,
    } = useEditorStore();

    const pageAnnotations = useMemo(
        () => annotations.filter((a) => a.pageIndex === pageNumber),
        [annotations, pageNumber]
    );

    // Drawing / interaction state (drawing-tool ephemeral)
    const [isDrawing, setIsDrawing] = useState(false);
    const [currentAnnotationId, setCurrentAnnotationId] = useState<string | null>(null);
    const drawStart = useRef<{ x: number; y: number } | null>(null);
    const isShiftRef = useRef(false);

    // Eraser preview & scrub state
    const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
    const [erasing, setErasing] = useState(false);
    const [pendingEraseIds, setPendingEraseIds] = useState<Set<string>>(new Set());

    // Marquee selection state (select tool)
    const [selectionBox, setSelectionBox] = useState<{
        startX: number;
        startY: number;
        endX: number;
        endY: number;
    } | null>(null);
    /** Double-click text/comment under Select enters edit mode via this id. */
    const [forceEditId, setForceEditId] = useState<string | null>(null);
    /** Visible highlight rects while selecting text with the caret tool (transparent glyphs hide ::selection). */
    const [caretSelRects, setCaretSelRects] = useState<
        { left: number; top: number; width: number; height: number }[]
    >([]);

    useEffect(() => {
        if (activeTool !== 'select') setForceEditId(null);
    }, [activeTool]);

    useEffect(() => {
        if (activeTool !== 'caret') {
            setCaretSelRects([]);
            return;
        }

        const updateCaretSelection = () => {
            const selection = window.getSelection();
            const layer = textLayerRef.current;
            if (!selection || selection.isCollapsed || selection.rangeCount === 0 || !layer) {
                setCaretSelRects([]);
                return;
            }

            let intersects = false;
            for (let i = 0; i < selection.rangeCount; i++) {
                const r = selection.getRangeAt(i);
                if (
                    layer.contains(r.commonAncestorContainer) ||
                    r.commonAncestorContainer === layer ||
                    r.intersectsNode(layer)
                ) {
                    intersects = true;
                    break;
                }
            }
            if (!intersects) {
                setCaretSelRects([]);
                return;
            }

            const range = selection.getRangeAt(0);
            const layerRect = layer.getBoundingClientRect();
            const next: { left: number; top: number; width: number; height: number }[] = [];
            const rects = range.getClientRects();
            for (let i = 0; i < rects.length; i++) {
                const r = rects[i];
                const left = Math.max(r.left, layerRect.left) - layerRect.left;
                const top = Math.max(r.top, layerRect.top) - layerRect.top;
                const right = Math.min(r.right, layerRect.right) - layerRect.left;
                const bottom = Math.min(r.bottom, layerRect.bottom) - layerRect.top;
                const width = right - left;
                const height = bottom - top;
                if (width > 0.5 && height > 0.5) next.push({ left, top, width, height });
            }
            setCaretSelRects(next);
        };

        document.addEventListener('selectionchange', updateCaretSelection);
        document.addEventListener('mouseup', updateCaretSelection);
        window.addEventListener('resize', updateCaretSelection);
        return () => {
            document.removeEventListener('selectionchange', updateCaretSelection);
            document.removeEventListener('mouseup', updateCaretSelection);
            window.removeEventListener('resize', updateCaretSelection);
        };
    }, [activeTool, textLayerVersion, zoomScale]);

    // Drag-to-move (select tool, shape/draw/sig/highlight annotations)
    const [draggingIds, setDraggingIds] = useState<string[]>([]);
    const dragRef = useRef<{
        startX: number;
        startY: number;
        originals: Record<string, Annotation>;
    } | null>(null);
    const [resizingSelection, setResizingSelection] = useState(false);
    const resizeRef = useRef<{
        startX: number;
        startY: number;
        handle: ResizeHandle;
        id: string;
        original: Annotation;
    } | null>(null);

    // Track shift key for shape constraints
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key ==='Shift') isShiftRef.current = true;
        };
        const onKeyUp = (e: KeyboardEvent) => {
            if (e.key ==='Shift') isShiftRef.current = false;
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };
    }, []);

    // Register/unregister with parent for IntersectionObserver
    useEffect(() => {
        pageRefSetter(pageNumber, wrapperRef.current);
        return () => pageRefSetter(pageNumber, null);
    }, [pageNumber, pageRefSetter]);

    // Render base PDF + text layer
    useEffect(() => {
        let cancelled = false;
        let renderTask: any;
        let textLayerCleanup: (() => void) | undefined;

        const render = async () => {
            if (!pdfCanvasRef.current || !textLayerRef.current || !overlayCanvasRef.current) return;

            const page = await pdfDoc.getPage(pageNumber);
            if (cancelled) return;
            // Add the user's rotation on top of the page's intrinsic /Rotate so
            // pages that are stored rotated render upright by default.
            const totalRotation = (((page.rotate + rotation) % 360) + 360) % 360;
            const vp = page.getViewport({ scale: zoomScale, rotation: totalRotation });
            setViewport(vp);

            const canvas = pdfCanvasRef.current;
            const overlay = overlayCanvasRef.current;
            const ctx = canvas.getContext('2d');
            if (!ctx || !canvas || !overlay || !textLayerRef.current) return;

            const dpr = window.devicePixelRatio || 1;
            canvas.height = Math.floor(vp.height * dpr);
            canvas.width = Math.floor(vp.width * dpr);
            canvas.style.height = `${vp.height}px`;
            canvas.style.width = `${vp.width}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            overlay.height = Math.floor(vp.height * dpr);
            overlay.width = Math.floor(vp.width * dpr);
            overlay.style.height = `${vp.height}px`;
            overlay.style.width = `${vp.width}px`;
            const octx = overlay.getContext('2d');
            if (octx) octx.setTransform(dpr, 0, 0, dpr, 0, 0);

            textLayerRef.current.innerHTML = '';
            textLayerRef.current.style.width = `${vp.width}px`;
            textLayerRef.current.style.height = `${vp.height}px`;

            renderTask = page.render({ canvasContext: ctx, viewport: vp, canvas } as any);
            try {
                await renderTask.promise;
            } catch (err: any) {
                // Re-renders (zoom/rotation) cancel in-flight render tasks.
                if (err?.name === 'RenderingCancelledException') return;
                throw err;
            }
            if (cancelled || !textLayerRef.current) return;

            try {
                const textContent = await page.getTextContent();
                if (cancelled || !textLayerRef.current) return;
                const container = textLayerRef.current;
                container.innerHTML = '';
                // TextLayer lives on pdfjs-dist (build), not pdf_viewer.mjs — the
                // viewer only exports TextLayerBuilder. Importing TextLayer from
                // the viewer left this container empty, so caret/highlight select
                // had nothing to hit.
                const textLayer = new pdfjsLib.TextLayer({
                    textContentSource: textContent,
                    container,
                    viewport: vp,
                });
                await textLayer.render();
                if (cancelled) return;

                // Mirror TextLayerBuilder: endOfContent covers gaps between
                // absolutely positioned spans while dragging a selection.
                const endOfContent = document.createElement('div');
                endOfContent.className = 'endOfContent';
                container.append(endOfContent);

                const onPointerDown = () => container.classList.add('selecting');
                const onPointerUp = () => {
                    if (!window.getSelection()?.toString()) {
                        container.classList.remove('selecting');
                    }
                };
                container.addEventListener('pointerdown', onPointerDown);
                document.addEventListener('pointerup', onPointerUp);
                textLayerCleanup = () => {
                    container.removeEventListener('pointerdown', onPointerDown);
                    document.removeEventListener('pointerup', onPointerUp);
                    container.classList.remove('selecting');
                };

                setTextLayerVersion((v) => v + 1);
            } catch (err) {
                console.warn('Text layer error:', err);
            }
        };

        render();
        return () => {
            cancelled = true;
            if (renderTask) renderTask.cancel();
            textLayerCleanup?.();
        };
    }, [pdfDoc, pageNumber, zoomScale, rotation]);

    // Search highlighting via DOM (text layer spans).
    // Re-runs whenever the text layer is rebuilt (textLayerVersion) so highlights
    // persist across zoom / rotation changes. Matches across multiple spans are
    // handled by concatenating leaf-span text and mapping match ranges back to
    // the spans they overlap.
    useEffect(() => {
        const layer = textLayerRef.current;
        if (!layer) return;
        layer
            .querySelectorAll('.search-match, .search-match-current')
            .forEach((el) => el.classList.remove('search-match','search-match-current'));

        if (!searchQuery.trim() || searchHits.length === 0) return;
        const hasHitOnThisPage = searchHits.some((h) => h.pageIndex === pageNumber);
        if (!hasHitOnThisPage) return;

        const leafSpans = Array.from(layer.querySelectorAll('span')).filter(
            (s) => s.children.length === 0 && (s.textContent ||'').length > 0
        ) as HTMLElement[];
        if (leafSpans.length === 0) return;

        const offsets: { start: number; end: number; span: HTMLElement }[] = [];
        let concat ='';
        leafSpans.forEach((s) => {
            const text = s.textContent ||'';
            offsets.push({ start: concat.length, end: concat.length + text.length, span: s });
            concat += text;
        });

        const escaped = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
        const pattern = searchWholeWord ? `\\b${escaped}\\b` : escaped;
        let re: RegExp;
        try {
            re = new RegExp(pattern, searchCaseSensitive ?'g' :'gi');
        } catch {
            return;
        }

        const currentHit = searchHits[currentSearchIndex];
        const isCurrentPage = currentHit?.pageIndex === pageNumber;
        const currentRankOnPage = isCurrentPage
            ? searchHits
                  .slice(0, currentSearchIndex + 1)
                  .filter((h) => h.pageIndex === pageNumber).length - 1
            : -1;

        let matchIdx = -1;
        let m: RegExpExecArray | null;
        while ((m = re.exec(concat)) !== null) {
            matchIdx++;
            const start = m.index;
            const end = m.index + m[0].length;
            const isCurrentMatch = matchIdx === currentRankOnPage;
            offsets.forEach(({ start: sStart, end: sEnd, span }) => {
                if (sStart < end && sEnd > start) {
                    span.classList.add('search-match');
                    if (isCurrentMatch) span.classList.add('search-match-current');
                }
            });
            if (m.index === re.lastIndex) re.lastIndex++;
        }
    }, [
        searchQuery,
        searchHits,
        currentSearchIndex,
        searchCaseSensitive,
        searchWholeWord,
        pageNumber,
        textLayerVersion,
    ]);

    // Render overlay (annotations canvas)
    useEffect(() => {
        const overlay = overlayCanvasRef.current;
        if (!overlay || !viewport) return;
        const ctx = overlay.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, overlay.width, overlay.height);

        const drawSmoothPath = (points: { x: number; y: number }[]) => {
            if (points.length === 0) return;
            ctx.beginPath();
            ctx.moveTo(points[0].x * zoomScale, points[0].y * zoomScale);
            if (points.length === 1) {
                ctx.arc(points[0].x * zoomScale, points[0].y * zoomScale, 0.5, 0, Math.PI * 2);
                return;
            }
            for (let i = 1; i < points.length - 1; i++) {
                const cx = (points[i].x + points[i + 1].x) / 2;
                const cy = (points[i].y + points[i + 1].y) / 2;
                ctx.quadraticCurveTo(
                    points[i].x * zoomScale,
                    points[i].y * zoomScale,
                    cx * zoomScale,
                    cy * zoomScale
                );
            }
            const last = points[points.length - 1];
            ctx.lineTo(last.x * zoomScale, last.y * zoomScale);
        };

        pageAnnotations.forEach((ann) => {
            const isErasing = pendingEraseIds.has(ann.id);
            const baseAlpha = isErasing ? 0.25 : 1.0;

            if (ann.type ==='draw') {
                if (!ann.points || ann.points.length < 1) return;
                ctx.save();
                ctx.globalAlpha = (ann.opacity ?? 1) * baseAlpha;
                ctx.strokeStyle = ann.color;
                ctx.lineWidth = (ann.thickness || 2) * zoomScale;
                ctx.lineCap ='round';
                ctx.lineJoin ='round';
                drawSmoothPath(ann.points);
                ctx.stroke();
                ctx.restore();
            } else if (ann.type ==='highlight') {
                if (!ann.points || ann.points.length < 1) return;
                ctx.save();
                ctx.globalAlpha = 0.4 * baseAlpha;
                ctx.globalCompositeOperation ='multiply';
                ctx.strokeStyle = ann.color;
                ctx.lineWidth = (ann.thickness || 16) * zoomScale;
                ctx.lineCap ='round';
                ctx.lineJoin ='round';
                drawSmoothPath(ann.points);
                ctx.stroke();
                ctx.restore();
            } else if (ann.type ==='text-highlight') {
                if (!ann.rects) return;
                ctx.save();
                ctx.globalAlpha = baseAlpha;
                const style = (ann.markupStyle as MarkupStyle) ||'highlight';
                if (style ==='highlight') {
                    ctx.globalCompositeOperation ='multiply';
                    ctx.fillStyle = ann.color;
                    ctx.globalAlpha = 0.45 * baseAlpha;
                    ann.rects.forEach((r) => {
                        ctx.fillRect(
                            r.x * zoomScale,
                            r.y * zoomScale,
                            r.w * zoomScale,
                            r.h * zoomScale
                        );
                    });
                } else if (style ==='underline') {
                    ctx.strokeStyle = ann.color;
                    ctx.lineWidth = Math.max(1.5, 2 * zoomScale);
                    ann.rects.forEach((r) => {
                        const y = (r.y + r.h - 1) * zoomScale + 0.5;
                        ctx.beginPath();
                        ctx.moveTo(r.x * zoomScale, y);
                        ctx.lineTo((r.x + r.w) * zoomScale, y);
                        ctx.stroke();
                    });
                } else if (style ==='strikethrough') {
                    ctx.strokeStyle = ann.color;
                    ctx.lineWidth = Math.max(1.5, 2 * zoomScale);
                    ann.rects.forEach((r) => {
                        const y = (r.y + r.h / 2) * zoomScale + 0.5;
                        ctx.beginPath();
                        ctx.moveTo(r.x * zoomScale, y);
                        ctx.lineTo((r.x + r.w) * zoomScale, y);
                        ctx.stroke();
                    });
                }
                ctx.restore();
            } else if (ann.type ==='caret') {
                if (ann.x === undefined || ann.y === undefined) return;
                ctx.save();
                ctx.globalAlpha = baseAlpha;
                const x = ann.x * zoomScale;
                const y = ann.y * zoomScale;
                const h = (ann.height || 14) * zoomScale;
                const bottom = y + h;
                ctx.strokeStyle = ann.color ||'#0F172A';
                ctx.lineWidth = 1.75 * zoomScale;
                ctx.lineCap ='round';
                ctx.lineJoin ='round';
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x, bottom);
                ctx.stroke();
                const wing = 5 * zoomScale;
                const tip = 7 * zoomScale;
                ctx.beginPath();
                ctx.moveTo(x - wing, bottom + tip);
                ctx.lineTo(x, bottom);
                ctx.lineTo(x + wing, bottom + tip);
                ctx.stroke();
                ctx.restore();
            } else if (ann.type ==='shape') {
                if (
                    ann.x === undefined ||
                    ann.y === undefined ||
                    ann.width === undefined ||
                    ann.height === undefined
                )
                    return;
                ctx.save();
                ctx.globalAlpha = baseAlpha;
                const x = ann.x * zoomScale;
                const y = ann.y * zoomScale;
                const w = ann.width * zoomScale;
                const h = ann.height * zoomScale;
                ctx.beginPath();
                if (ann.shapeType ==='rectangle') {
                    ctx.rect(x, y, w, h);
                } else if (ann.shapeType ==='circle') {
                    const rx = Math.abs(w / 2);
                    const ry = Math.abs(h / 2);
                    ctx.ellipse(x + w / 2, y + h / 2, rx, ry, 0, 0, 2 * Math.PI);
                } else if (ann.shapeType ==='line') {
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + w, y + h);
                } else if (ann.shapeType ==='arrow') {
                    const angle = Math.atan2(h, w);
                    const arrowSize = Math.max(8, (ann.thickness || 2) * 4);
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + w, y + h);
                    ctx.lineTo(
                        x + w - arrowSize * Math.cos(angle - Math.PI / 6),
                        y + h - arrowSize * Math.sin(angle - Math.PI / 6)
                    );
                    ctx.moveTo(x + w, y + h);
                    ctx.lineTo(
                        x + w - arrowSize * Math.cos(angle + Math.PI / 6),
                        y + h - arrowSize * Math.sin(angle + Math.PI / 6)
                    );
                }
                ctx.strokeStyle = ann.color;
                ctx.lineWidth = (ann.thickness || 2) * zoomScale;
                if (
                    ann.fillColor &&
                    ann.fillColor !=='transparent' &&
                    ann.shapeType !=='line' &&
                    ann.shapeType !=='arrow'
                ) {
                    ctx.fillStyle = ann.fillColor;
                    ctx.fill();
                }
                if (ann.color !=='transparent') ctx.stroke();
                ctx.restore();
            }
            // Comments render as DOM stickies — skip canvas pin to avoid double UI.
        });

        // Marquee selection box
        if (activeTool ==='select' && selectionBox) {
            ctx.save();
            ctx.fillStyle ='rgba(59, 130, 246, 0.12)';
            ctx.strokeStyle ='rgba(59, 130, 246, 0.7)';
            ctx.lineWidth = 1;
            const minX = Math.min(selectionBox.startX, selectionBox.endX) * zoomScale;
            const minY = Math.min(selectionBox.startY, selectionBox.endY) * zoomScale;
            const fw = Math.abs(selectionBox.endX - selectionBox.startX) * zoomScale;
            const fh = Math.abs(selectionBox.endY - selectionBox.startY) * zoomScale;
            ctx.fillRect(minX, minY, fw, fh);
            ctx.strokeRect(minX, minY, fw, fh);
            ctx.restore();
        }

        // Selection bounding boxes
        selectedAnnotationIds.forEach((id) => {
            const ann = pageAnnotations.find((a) => a.id === id);
            if (!ann) return;
            const b = annotationBounds(ann);
            if (!b) return;
            ctx.save();
            ctx.strokeStyle ='#3b82f6';
            ctx.lineWidth = 1;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(
                b.x * zoomScale - 4,
                b.y * zoomScale - 4,
                b.w * zoomScale + 8,
                b.h * zoomScale + 8
            );
            if (
                RESIZABLE_TYPES.has(ann.type) &&
                !(ann.type ==='shape' && (ann.shapeType ==='line' || ann.shapeType ==='arrow'))
            ) {
                ctx.setLineDash([]);
                ctx.fillStyle ='#3b82f6';
                ctx.strokeStyle ='#ffffff';
                ctx.lineWidth = 2;
                const size = RESIZE_HANDLE_SIZE;
                [
                    [b.x, b.y],
                    [b.x + b.w, b.y],
                    [b.x, b.y + b.h],
                    [b.x + b.w, b.y + b.h],
                ].forEach(([hx, hy]) => {
                    const sx = hx * zoomScale - size / 2;
                    const sy = hy * zoomScale - size / 2;
                    ctx.fillRect(sx, sy, size, size);
                    ctx.strokeRect(sx, sy, size, size);
                });
            }
            ctx.restore();
        });

        // Eraser cursor preview
        if (activeTool ==='eraser' && cursorPos) {
            ctx.save();
            ctx.strokeStyle ='rgba(15, 23, 42, 0.6)';
            ctx.fillStyle ='rgba(255, 255, 255, 0.4)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(cursorPos.x * zoomScale, cursorPos.y * zoomScale, eraserSize * zoomScale, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
    }, [
        pageAnnotations,
        zoomScale,
        viewport,
        activeTool,
        selectionBox,
        selectedAnnotationIds,
        cursorPos,
        eraserSize,
        pendingEraseIds,
    ]);

    // ── Text selection: Highlight marks up; Caret only selects (Select-for-text) ──
    useEffect(() => {
        if (activeTool !== 'highlight') return;

        const handleMouseUpGlobal = () => {
            const selection = window.getSelection();
            if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
            const textLayer = textLayerRef.current;
            if (!textLayer) return;

            let intersects = false;
            for (let i = 0; i < selection.rangeCount; i++) {
                const r = selection.getRangeAt(i);
                if (
                    textLayer.contains(r.commonAncestorContainer) ||
                    r.commonAncestorContainer === textLayer ||
                    r.intersectsNode(textLayer)
                ) {
                    intersects = true;
                    break;
                }
            }
            if (!intersects) return;

            const range = selection.getRangeAt(0);
            const rects = range.getClientRects();
            const layerRect = textLayer.getBoundingClientRect();
            const highlights: { x: number; y: number; w: number; h: number }[] = [];
            for (let i = 0; i < rects.length; i++) {
                const r = rects[i];
                const left = Math.max(r.left, layerRect.left);
                const right = Math.min(r.right, layerRect.right);
                const top = Math.max(r.top, layerRect.top);
                const bottom = Math.min(r.bottom, layerRect.bottom);
                if (right <= left || bottom <= top) continue;
                const x = (left - layerRect.left) / zoomScale;
                const y = (top - layerRect.top) / zoomScale;
                const w = (right - left) / zoomScale;
                const h = (bottom - top) / zoomScale;
                if (w > 1 && h > 1) highlights.push({ x, y, w, h });
            }

            if (highlights.length === 0) return;

            addAnnotation({
                id: crypto.randomUUID(),
                type: 'text-highlight',
                pageIndex: pageNumber,
                color: highlightColor,
                markupStyle,
                rects: highlights,
                text: range.toString().slice(0, 200),
            });
            selection.removeAllRanges();
        };

        document.addEventListener('mouseup', handleMouseUpGlobal);
        return () => document.removeEventListener('mouseup', handleMouseUpGlobal);
    }, [activeTool, highlightColor, markupStyle, zoomScale, pageNumber, addAnnotation]);

    const getMousePos = (e: ReactMouseEvent | MouseEvent) => {
        if (!overlayCanvasRef.current) return { x: 0, y: 0 };
        const rect = overlayCanvasRef.current.getBoundingClientRect();
        return { x: (e.clientX - rect.left) / zoomScale, y: (e.clientY - rect.top) / zoomScale };
    };

    // Apply shape constraint (Shift) given start point and current point
    const applyShapeConstraint = (
        start: { x: number; y: number },
        cur: { x: number; y: number }
    ) => {
        if (!isShiftRef.current) return cur;
        const dx = cur.x - start.x;
        const dy = cur.y - start.y;
        if (shapeType ==='line' || shapeType ==='arrow') {
            // snap to nearest 45°
            const ang = Math.atan2(dy, dx);
            const snapped = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
            const len = Math.hypot(dx, dy);
            return { x: start.x + Math.cos(snapped) * len, y: start.y + Math.sin(snapped) * len };
        }
        // rectangle/circle: square
        const size = Math.max(Math.abs(dx), Math.abs(dy));
        return {
            x: start.x + Math.sign(dx || 1) * size,
            y: start.y + Math.sign(dy || 1) * size,
        };
    };

    // ── Mouse down on overlay ──
    const handleMouseDown = (e: ReactMouseEvent) => {
        if (e.button !== 0) return;
        if (activeTool ==='pan' || activeTool ==='highlight' || activeTool ==='caret') return;

        const pos = getMousePos(e);

        // Register document-level listeners synchronously so the interaction
        // survives the cursor passing over a textbox or leaving the overlay.
        // mousedown is the only React event we rely on – move/up happen on
        // `document` from here on so higher-z-index overlays (e.g. textboxes)
        // can't intercept them.
        const onMove = (ev: MouseEvent) => handleMouseMoveRef.current(ev);
        const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            handleMouseUpRef.current();
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);

        // Clear stale text-edit state on any new canvas click
        if (activeTextAnnotationId) setActiveTextAnnotationId(null);

        // ── SELECT ──
        if (activeTool ==='select') {
            const resizeTarget = [...pageAnnotations]
                .reverse()
                .find((a) => selectedAnnotationIds.includes(a.id) && getResizeHandleAt(a, pos.x, pos.y, zoomScale));
            if (resizeTarget) {
                const handle = getResizeHandleAt(resizeTarget, pos.x, pos.y, zoomScale);
                if (handle) {
                    setSelectedAnnotationIds([resizeTarget.id]);
                    setResizingSelection(true);
                    resizeRef.current = {
                        startX: pos.x,
                        startY: pos.y,
                        handle,
                        id: resizeTarget.id,
                        original: resizeTarget,
                    };
                    e.preventDefault();
                    return;
                }
            }

            const hit = [...pageAnnotations]
                .reverse()
                .find((a) => hitTestAnnotation(a, pos.x, pos.y, 6,'select'));
            if (hit) {
                const isInSel = selectedAnnotationIds.includes(hit.id);
                const ids = e.shiftKey
                    ? isInSel
                        ? selectedAnnotationIds.filter((i) => i !== hit.id)
                        : [...selectedAnnotationIds, hit.id]
                    : isInSel
                        ? selectedAnnotationIds
                        : [hit.id];
                setSelectedAnnotationIds(ids);
                setForceEditId(null);
                if (hit.type ==='text' || hit.type ==='comment') {
                    setActiveTextAnnotationId(hit.id);
                } else {
                    setActiveTextAnnotationId(null);
                }

                // Set up drag for those annotations
                const originals: Record<string, Annotation> = {};
                ids.forEach((id) => {
                    const a = pageAnnotations.find((x) => x.id === id);
                    if (a) originals[id] = a;
                });
                setDraggingIds(ids);
                dragRef.current = { startX: pos.x, startY: pos.y, originals };
                e.preventDefault();
                return;
            }
            // Empty space: marquee
            setSelectedAnnotationIds([]);
            setActiveTextAnnotationId(null);
            setForceEditId(null);
            setSelectionBox({ startX: pos.x, startY: pos.y, endX: pos.x, endY: pos.y });
            return;
        }

        // ── ERASER ──
        if (activeTool ==='eraser') {
            setErasing(true);
            const initial = new Set<string>();
            pageAnnotations.forEach((a) => {
                if (a.type ==='text' || a.type ==='comment') return;
                if (hitTestAnnotation(a, pos.x, pos.y, eraserSize)) initial.add(a.id);
            });
            // Click-to-erase: also remove text/comment if hit by direct point
            const directHit = pageAnnotations.find(
                (a) =>
                    (a.type ==='text' || a.type ==='comment') &&
                    a.x !== undefined &&
                    a.y !== undefined &&
                    pos.x >= a.x &&
                    pos.x <= a.x + (a.width || 100) &&
                    pos.y >= a.y &&
                    pos.y <= a.y + (a.height || 20)
            );
            if (directHit) initial.add(directHit.id);
            setPendingEraseIds(initial);
            return;
        }

        // ── TYPE / COMMENT (click to place) ──
        if (activeTool ==='type' || activeTool ==='comment') {
            e.preventDefault();
            const id = crypto.randomUUID();
            const newAnn: Annotation = {
                id,
                type: activeTool ==='type' ?'text' :'comment',
                pageIndex: pageNumber,
                x: pos.x,
                y: pos.y,
                width: 180,
                height: fontSize * 1.5,
                color: activeTool ==='comment' ?'#0F172A' : textColor,
                fontSize,
                fontFamily: useEditorStore.getState().fontFamily,
                isBold: useEditorStore.getState().isBold,
                isItalic: useEditorStore.getState().isItalic,
                isUnderline: useEditorStore.getState().isUnderline,
                text:'',
            };
            addAnnotation(newAnn);
            setActiveTextAnnotationId(id);
            return;
        }

        // ── SIGNATURE / IMAGE STAMP ──
        if (activeTool ==='signature' || activeTool ==='image') {
            const dataUrl = activeTool ==='signature' ? signatureDataUrl : stampDataUrl;
            if (!dataUrl) {
                if (activeTool ==='signature') setSignatureModalOpen(true);
                else useEditorStore.getState().requestImagePicker();
                return;
            }
            const img = new Image();
            img.onload = () => {
                const naturalW = img.naturalWidth;
                const naturalH = img.naturalHeight;
                const targetW = activeTool ==='signature' ? 200 : Math.min(naturalW, 300);
                const targetH = (naturalH / naturalW) * targetW;
                addAnnotation({
                    id: crypto.randomUUID(),
                    type:'signature',
                    pageIndex: pageNumber,
                    x: pos.x - targetW / 2,
                    y: pos.y - targetH / 2,
                    width: targetW,
                    height: targetH,
                    color:'transparent',
                    imageDataUrl: dataUrl,
                });
            };
            img.src = dataUrl;
            return;
        }

        // ── DRAW / SHAPE ──
        const id = crypto.randomUUID();
        setIsDrawing(true);
        setCurrentAnnotationId(id);
        drawStart.current = pos;

        if (activeTool ==='draw') {
            if (penMode ==='highlighter') {
                addAnnotation({
                    id,
                    type:'highlight',
                    pageIndex: pageNumber,
                    points: [pos],
                    color: highlightColor,
                    thickness: highlighterThickness,
                });
            } else {
                addAnnotation({
                    id,
                    type:'draw',
                    pageIndex: pageNumber,
                    points: [pos],
                    color: strokeColor,
                    thickness: drawThickness,
                    opacity: drawOpacity,
                });
            }
        } else if (activeTool ==='shape') {
            addAnnotation({
                id,
                type:'shape',
                pageIndex: pageNumber,
                shapeType,
                x: pos.x,
                y: pos.y,
                width: 0,
                height: 0,
                color: strokeColor,
                fillColor: fillColor,
                thickness: drawThickness,
            });
        }
    };

    // ── Mouse move on overlay ──
    const handleMouseMove = (e: ReactMouseEvent | MouseEvent) => {
        const pos = getMousePos(e);

        if (activeTool ==='eraser') setCursorPos(pos);

        // Resize selected annotation
        if (resizingSelection && resizeRef.current) {
            const dx = pos.x - resizeRef.current.startX;
            const dy = pos.y - resizeRef.current.startY;
            updateAnnotation(
                resizeRef.current.id,
                resizeAnnotationFromHandle(
                    resizeRef.current.original,
                    resizeRef.current.handle,
                    dx,
                    dy
                ),
                false
            );
            return;
        }

        // Drag selected annotations
        if (draggingIds.length > 0 && dragRef.current) {
            const dx = pos.x - dragRef.current.startX;
            const dy = pos.y - dragRef.current.startY;
            draggingIds.forEach((id) => {
                const orig = dragRef.current!.originals[id];
                if (!orig) return;
                updateAnnotation(id, moveAnnotationBy(orig, dx, dy), false);
            });
            return;
        }

        // Marquee
        if (activeTool ==='select' && selectionBox) {
            setSelectionBox((prev) => (prev ? { ...prev, endX: pos.x, endY: pos.y } : null));
            return;
        }

        // Eraser scrub
        if (activeTool ==='eraser' && erasing) {
            const next = new Set(pendingEraseIds);
            pageAnnotations.forEach((a) => {
                if (a.type ==='text' || a.type ==='comment') return;
                if (next.has(a.id)) return;
                if (hitTestAnnotation(a, pos.x, pos.y, eraserSize)) next.add(a.id);
            });
            if (next.size !== pendingEraseIds.size) setPendingEraseIds(next);
            return;
        }

        if (!isDrawing || !currentAnnotationId) return;

        if (activeTool ==='draw') {
            const ann = pageAnnotations.find((a) => a.id === currentAnnotationId);
            if (ann && ann.points) {
                const last = ann.points[ann.points.length - 1];
                if (!last || dist(last.x, last.y, pos.x, pos.y) > 1.2 / zoomScale) {
                    updateAnnotation(currentAnnotationId, { points: [...ann.points, pos] }, false);
                }
            }
        } else if (activeTool ==='shape' && drawStart.current) {
            const target = applyShapeConstraint(drawStart.current, pos);
            updateAnnotation(
                currentAnnotationId,
                {
                    width: target.x - drawStart.current.x,
                    height: target.y - drawStart.current.y,
                },
                false
            );
        }
    };

    // ── Mouse up ──
    const handleMouseUp = () => {
        // End resize; commit a single history entry using the pre-resize annotation as undo state.
        if (resizingSelection && resizeRef.current) {
            const original = resizeRef.current.original;
            const moved = useEditorStore.getState().annotations.some((a) => {
                if (a.id !== resizeRef.current!.id) return false;
                return (
                    a.x !== original.x ||
                    a.y !== original.y ||
                    a.width !== original.width ||
                    a.height !== original.height
                );
            });
            if (moved) {
                useEditorStore.setState((state) => ({
                    pastAnnotations: [
                        ...state.pastAnnotations,
                        state.annotations.map((a) => (a.id === original.id ? original : a)),
                    ],
                    futureAnnotations: [],
                }));
            }
            setResizingSelection(false);
            resizeRef.current = null;
            return;
        }

        // End drag-to-move; commit a single history entry if anything moved
        if (draggingIds.length > 0 && dragRef.current) {
            const moved = useEditorStore.getState().annotations.some((a) => {
                const orig = dragRef.current!.originals[a.id];
                if (!orig) return false;
                if (orig.x !== a.x || orig.y !== a.y) return true;
                if (
                    JSON.stringify(orig.points) !== JSON.stringify(a.points) ||
                    JSON.stringify(orig.rects) !== JSON.stringify(a.rects)
                ) {
                    return true;
                }
                return false;
            });
            if (moved) {
                useEditorStore.setState((state) => ({
                    // Snapshot the pre-drag state for undo
                    pastAnnotations: [
                        ...state.pastAnnotations,
                        state.annotations.map((a) =>
                            dragRef.current!.originals[a.id] ? dragRef.current!.originals[a.id] : a
                        ),
                    ],
                    futureAnnotations: [],
                }));
            }
            setDraggingIds([]);
            dragRef.current = null;
            return;
        }

        // Marquee result
        if (activeTool ==='select' && selectionBox) {
            const minX = Math.min(selectionBox.startX, selectionBox.endX);
            const maxX = Math.max(selectionBox.startX, selectionBox.endX);
            const minY = Math.min(selectionBox.startY, selectionBox.endY);
            const maxY = Math.max(selectionBox.startY, selectionBox.endY);

            const ids: string[] = [];
            pageAnnotations.forEach((ann) => {
                const b = annotationBounds(ann);
                if (!b) return;
                if (b.x <= maxX && b.x + b.w >= minX && b.y <= maxY && b.y + b.h >= minY) {
                    ids.push(ann.id);
                }
            });
            if (ids.length > 0) {
                setSelectedAnnotationIds(ids);
                const sole = ids.length === 1 ? pageAnnotations.find((a) => a.id === ids[0]) : null;
                if (sole && (sole.type ==='text' || sole.type ==='comment')) {
                    setActiveTextAnnotationId(sole.id);
                } else {
                    setActiveTextAnnotationId(null);
                }
            }
            setForceEditId(null);
            setSelectionBox(null);
            return;
        }

        // Commit eraser scrub
        if (activeTool ==='eraser' && erasing) {
            const ids = Array.from(pendingEraseIds);
            if (ids.length > 0) removeAnnotations(ids);
            setPendingEraseIds(new Set());
            setErasing(false);
            return;
        }

        // Commit draw / shape (single history entry was already added by addAnnotation)
        // Drop tiny zero-length shapes
        if (currentAnnotationId && activeTool ==='shape') {
            const ann = pageAnnotations.find((a) => a.id === currentAnnotationId);
            if (
                ann &&
                Math.abs(ann.width || 0) < 2 &&
                Math.abs(ann.height || 0) < 2
            ) {
                removeAnnotation(currentAnnotationId);
            }
        }

        setIsDrawing(false);
        setCurrentAnnotationId(null);
        drawStart.current = null;
    };

    const handleMouseLeave = () => {
        if (activeTool ==='eraser') setCursorPos(null);
        // Don't terminate active drag/marquee/draw interactions just because the
        // cursor briefly left the overlay (e.g. moved across a textbox). Those
        // are kept alive by document-level listeners registered below.
    };

    const handleDoubleClick = (e: ReactMouseEvent) => {
        if (activeTool !=='select') return;
        const pos = getMousePos(e);
        const hit = [...pageAnnotations]
            .reverse()
            .find(
                (a) =>
                    (a.type ==='text' || a.type ==='comment') &&
                    hitTestAnnotation(a, pos.x, pos.y, 6,'select')
            );
        if (!hit) return;
        e.preventDefault();
        setSelectedAnnotationIds([hit.id]);
        setActiveTextAnnotationId(hit.id);
        setForceEditId(hit.id);
    };

    // Always invoke the latest closure for document-level handlers so they
    // observe the most recent state (e.g. selectionBox, pendingEraseIds).
    const handleMouseMoveRef = useRef(handleMouseMove);
    const handleMouseUpRef = useRef(handleMouseUp);
    handleMouseMoveRef.current = handleMouseMove;
    handleMouseUpRef.current = handleMouseUp;

    // Cursor + pointer-events policy
    const cursorClass = useMemo(() => {
        switch (activeTool) {
            case'pan':
                return'cursor-grab';
            case'draw':
            case'shape':
                return'cursor-crosshair';
            case'type':
            case'comment':
                return'cursor-text';
            case'eraser':
                return'cursor-none';
            case'signature':
            case'image':
                return'cursor-copy';
            case'highlight':
            case'caret':
                return'cursor-text';
            case'select':
                return'cursor-default';
            default:
                return'cursor-default';
        }
    }, [activeTool]);

    const overlayInteractive = useMemo<ToolType[]>(
        () => ['select','draw','shape','eraser','type','comment','signature','image'],
        []
    );

    // Highlight marks text; Caret selects text (Select-for-text). Both need the text layer.
    const textLayerInteractive = useMemo<ToolType[]>(() => ['highlight', 'caret'], []);

    return (
        <div
            ref={wrapperRef}
            data-page={pageNumber}
            className="relative shadow-md ring-1 ring-slate-300/40 bg-white mx-auto rounded-sm"
            style={{ width: viewport ? viewport.width :'auto' }}
        >
            {/* Page number badge */}
            <div className="absolute -left-12 top-2 hidden md:flex flex-col items-center text-[10px] font-semibold text-slate-400 select-none">
                <span>{pageNumber}</span>
            </div>

            {/* Base PDF canvas */}
            <canvas ref={pdfCanvasRef} className="block max-w-full" />

            {/* Text layer for native text selection (highlight + caret) */}
            <div
                ref={textLayerRef}
                className={clsx(
                    'textLayer absolute inset-0',
                    textLayerInteractive.includes(activeTool)
                        ? 'text-layer-active z-[40]'
                        : 'pointer-events-none z-[5]'
                )}
                style={{
                    opacity: activeTool === 'highlight' ? 0.45 : 1,
                    cursor:
                        activeTool === 'highlight' || activeTool === 'caret' ? 'text' : undefined,
                }}
            />

            {/* Caret tool: paint selection (transparent PDF glyphs hide native ::selection) */}
            {activeTool === 'caret' && caretSelRects.length > 0 && (
                <div className="absolute inset-0 z-[41] pointer-events-none" aria-hidden>
                    {caretSelRects.map((r, i) => (
                        <div
                            key={i}
                            className="absolute rounded-[1px]"
                            style={{
                                left: r.left,
                                top: r.top,
                                width: r.width,
                                height: r.height,
                                background: 'rgba(59, 130, 246, 0.4)',
                            }}
                        />
                    ))}
                </div>
            )}

            {/* Annotations + interaction overlay — under text layer when selecting text */}
            <canvas
                ref={overlayCanvasRef}
                className={clsx('absolute inset-0 z-10 block max-w-full', cursorClass)}
                style={{
                    pointerEvents: overlayInteractive.includes(activeTool) ? 'auto' : 'none',
                }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                onDoubleClick={handleDoubleClick}
            />

            {/* DOM-rendered signatures (so PNG transparency works) */}
            <div
                className={clsx(
                    'absolute inset-0 z-[11] pointer-events-none',
                    textLayerInteractive.includes(activeTool) && 'z-[1]'
                )}
            >
                {pageAnnotations
                    .filter((a) => a.type ==='signature' && a.imageDataUrl)
                    .map((ann) => {
                        const isErasing = pendingEraseIds.has(ann.id);
                        return (
                            <img
                                key={ann.id}
                                src={ann.imageDataUrl}
                                alt="signature"
                                className={clsx(
'absolute select-none transition-opacity',
                                    isErasing &&'opacity-25'
                                )}
                                draggable={false}
                                style={{
                                    left: (ann.x || 0) * zoomScale,
                                    top: (ann.y || 0) * zoomScale,
                                    width: (ann.width || 200) * zoomScale,
                                    height: (ann.height || 60) * zoomScale,
                                }}
                            />
                        );
                    })}
            </div>

            {/* DOM text annotations (text + comment) — stay under text layer while selecting text */}
            <div
                className={clsx(
                    'absolute inset-0 pointer-events-none',
                    textLayerInteractive.includes(activeTool) ? 'z-[1]' : 'z-20'
                )}
            >
                {pageAnnotations
                    .filter((a) => a.type ==='text' || a.type ==='comment')
                    .map((ann) => {
                        const selected = selectedAnnotationIds.includes(ann.id);
                        const active =
                            activeTextAnnotationId === ann.id ||
                            (activeTool ==='select' && selected);
                        // Select tool uses the overlay for hit/drag/resize; type/comment keep DOM interaction.
                        const hoverable =
                            activeTool ==='type' ||
                            activeTool ==='comment' ||
                            (activeTool ==='select' && forceEditId === ann.id);
                        return (
                            <TextAnnotationElement
                                key={ann.id}
                                ann={ann}
                                isActive={active}
                                isHoverable={hoverable}
                                forceEditing={forceEditId === ann.id}
                                showDomHandles={activeTool !=='select'}
                                zoomScale={zoomScale}
                                viewportWidth={viewport?.width || 800}
                                removeAnnotation={removeAnnotation}
                                updateAnnotation={updateAnnotation}
                                setActiveTextAnnotationId={setActiveTextAnnotationId}
                                onEditEnd={() =>
                                    setForceEditId((id) => (id === ann.id ? null : id))
                                }
                            />
                        );
                    })}
            </div>
        </div>
    );
};

// ─────────────────────────────────────────────────────────────────────
// Top-level canvas
// ─────────────────────────────────────────────────────────────────────
const PdfCanvas = forwardRef<PdfCanvasHandle, PdfCanvasProps>(
    ({ fileUrl, onPdfDocLoaded }, ref) => {
        const containerRef = useRef<HTMLDivElement>(null);
        const [loading, setLoading] = useState(true);
        const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
        const [numPagesLocal, setNumPagesLocal] = useState(0);
        const [firstPageSize, setFirstPageSize] = useState<{ width: number; height: number } | null>(
            null
        );

        const {
            zoomScale,
            setZoomScale,
            activeTool,
            setCurrentPage,
            pageRotations,
            fitMode,
        } = useEditorStore();

        const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

        const setPageRef = useCallback((pageNumber: number, el: HTMLDivElement | null) => {
            if (el) pageRefs.current.set(pageNumber, el);
            else pageRefs.current.delete(pageNumber);
        }, []);

        useImperativeHandle(ref, () => ({
            scrollToPage(page: number) {
                const el = pageRefs.current.get(page);
                const container = containerRef.current;
                if (el && container) {
                    const top = el.offsetTop - container.offsetTop - 24;
                    container.scrollTo({ top, behavior:'smooth' });
                }
            },
        }));

        // Keyboard: delete / escape / nudge / duplicate
        useEffect(() => {
            const NUDGE_KEYS: Record<string, [number, number]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
            };
            const inEditableField = () => {
                const ae = document.activeElement;
                return (
                    ae &&
                    (ae.tagName ==='INPUT' ||
                        ae.tagName ==='TEXTAREA' ||
                        ae.hasAttribute('contenteditable'))
                );
            };
            const handleKeyDown = (e: KeyboardEvent) => {
                if (e.key ==='Backspace' || e.key ==='Delete') {
                    if (inEditableField()) return;
                    const {
                        selectedAnnotationIds,
                        activeTextAnnotationId,
                        removeAnnotations,
                        removeAnnotation,
                        setActiveTextAnnotationId,
                    } = useEditorStore.getState();
                    if (selectedAnnotationIds.length > 0) {
                        removeAnnotations(selectedAnnotationIds);
                        return;
                    }
                    if (activeTextAnnotationId) {
                        removeAnnotation(activeTextAnnotationId);
                        setActiveTextAnnotationId(null);
                    }
                    return;
                }
                if (e.key ==='Escape') {
                    useEditorStore.getState().setSelectedAnnotationIds([]);
                    useEditorStore.getState().setActiveTextAnnotationId(null);
                    return;
                }
                // Arrow keys nudge selected annotations (Shift = 10px steps)
                if (NUDGE_KEYS[e.key]) {
                    if (inEditableField()) return;
                    const { selectedAnnotationIds } = useEditorStore.getState();
                    if (selectedAnnotationIds.length === 0) return;
                    e.preventDefault();
                    const step = e.shiftKey ? 10 : 1;
                    const [dx, dy] = NUDGE_KEYS[e.key].map((v) => v * step);
                    useEditorStore.setState((state) => ({
                        pastAnnotations: [...state.pastAnnotations, state.annotations],
                        futureAnnotations: [],
                        annotations: state.annotations.map((a) =>
                            selectedAnnotationIds.includes(a.id)
                                ? { ...a, ...moveAnnotationBy(a, dx, dy) }
                                : a
                        ),
                    }));
                    return;
                }
                // Ctrl/Cmd+D duplicates the selection
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() ==='d') {
                    if (inEditableField()) return;
                    const { selectedAnnotationIds } = useEditorStore.getState();
                    if (selectedAnnotationIds.length === 0) return;
                    e.preventDefault();
                    const newIds: string[] = [];
                    useEditorStore.setState((state) => {
                        const copies = state.annotations
                            .filter((a) => selectedAnnotationIds.includes(a.id))
                            .map((a) => {
                                const copy: Annotation = {
                                    ...a,
                                    ...moveAnnotationBy(a, 16, 16),
                                    id: crypto.randomUUID(),
                                    createdAt: new Date().toISOString(),
                                };
                                newIds.push(copy.id);
                                return copy;
                            });
                        return {
                            pastAnnotations: [...state.pastAnnotations, state.annotations],
                            futureAnnotations: [],
                            annotations: [...state.annotations, ...copies],
                            selectedAnnotationIds: newIds,
                        };
                    });
                }
            };
            document.addEventListener('keydown', handleKeyDown);
            return () => document.removeEventListener('keydown', handleKeyDown);
        }, []);

        // Load PDF
        useEffect(() => {
            if (!fileUrl) return;
            let cancelled = false;
            (async () => {
                setLoading(true);
                try {
                    const loadingTask = pdfjsLib.getDocument(fileUrl);
                    const pdf = await loadingTask.promise;
                    if (cancelled) return;
                    setPdfDoc(pdf);
                    setNumPagesLocal(pdf.numPages);
                    onPdfDocLoaded(pdf);
                    const first = await pdf.getPage(1);
                    const vp = first.getViewport({ scale: 1 });
                    setFirstPageSize({ width: vp.width, height: vp.height });
                } catch (e) {
                    console.error('Error loading PDF:', e);
                } finally {
                    if (!cancelled) setLoading(false);
                }
            })();
            return () => {
                cancelled = true;
            };
        }, [fileUrl, onPdfDocLoaded]);

        // Apply fit mode → compute zoomScale
        useEffect(() => {
            const container = containerRef.current;
            if (!container || !firstPageSize || fitMode ==='custom') return;

            const compute = () => {
                const cw = container.clientWidth - 80;
                const ch = container.clientHeight - 80;
                let scale = 1;
                if (fitMode ==='width') {
                    scale = cw / firstPageSize.width;
                } else if (fitMode ==='page') {
                    scale = Math.min(cw / firstPageSize.width, ch / firstPageSize.height);
                } else if (fitMode ==='auto') {
                    scale = Math.min(cw / firstPageSize.width, 1.5);
                }
                scale = Math.max(0.25, Math.min(4, scale));
                useEditorStore.setState({ zoomScale: scale });
            };

            compute();
            const ro = new ResizeObserver(compute);
            ro.observe(container);
            return () => ro.disconnect();
        }, [fitMode, firstPageSize]);

        // Ctrl+wheel zoom
        useEffect(() => {
            const container = containerRef.current;
            if (!container) return;
            const onWheel = (e: WheelEvent) => {
                if (e.ctrlKey) {
                    e.preventDefault();
                    const delta = e.deltaY > 0 ? -0.1 : 0.1;
                    setZoomScale((s) => Math.min(4, Math.max(0.25, s + delta)));
                }
            };
            container.addEventListener('wheel', onWheel, { passive: false });
            return () => container.removeEventListener('wheel', onWheel);
        }, [setZoomScale]);

        // Track current visible page
        useEffect(() => {
            const container = containerRef.current;
            if (!container || !pdfDoc) return;
            const observer = new IntersectionObserver(
                (entries) => {
                    let bestPage = 0;
                    let bestRatio = -1;
                    entries.forEach((en) => {
                        const p = parseInt(en.target.getAttribute('data-page') ||'0', 10);
                        if (!p) return;
                        if (en.intersectionRatio > bestRatio) {
                            bestRatio = en.intersectionRatio;
                            bestPage = p;
                        }
                    });
                    if (bestPage > 0 && bestRatio > 0.1) setCurrentPage(bestPage);
                },
                { root: container, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] }
            );
            pageRefs.current.forEach((el) => observer.observe(el));
            return () => observer.disconnect();
        }, [pdfDoc, numPagesLocal, setCurrentPage]);

        // Pan-tool: enable drag-to-scroll
        useEffect(() => {
            const container = containerRef.current;
            if (!container) return;
            if (activeTool !=='pan') return;

            let dragging = false;
            let startX = 0,
                startY = 0,
                sl = 0,
                st = 0;
            const onMouseDown = (e: MouseEvent) => {
                dragging = true;
                startX = e.clientX;
                startY = e.clientY;
                sl = container.scrollLeft;
                st = container.scrollTop;
                container.style.cursor ='grabbing';
            };
            const onMouseMove = (e: MouseEvent) => {
                if (!dragging) return;
                container.scrollLeft = sl - (e.clientX - startX);
                container.scrollTop = st - (e.clientY - startY);
            };
            const onMouseUp = () => {
                dragging = false;
                container.style.cursor ='grab';
            };
            container.addEventListener('mousedown', onMouseDown);
            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
            container.style.cursor ='grab';
            return () => {
                container.removeEventListener('mousedown', onMouseDown);
                document.removeEventListener('mousemove', onMouseMove);
                document.removeEventListener('mouseup', onMouseUp);
                container.style.cursor ='';
            };
        }, [activeTool]);

        // When current search hit changes, scroll to that page
        const currentSearchIndex = useEditorStore((s) => s.currentSearchIndex);
        const searchHits = useEditorStore((s) => s.searchHits);
        useEffect(() => {
            if (currentSearchIndex < 0 || !searchHits[currentSearchIndex]) return;
            const target = searchHits[currentSearchIndex];
            const el = pageRefs.current.get(target.pageIndex);
            const container = containerRef.current;
            if (el && container) {
                const top = el.offsetTop - container.offsetTop - 24;
                container.scrollTo({ top, behavior:'smooth' });
            }
        }, [currentSearchIndex, searchHits]);

        const pages = Array.from({ length: numPagesLocal }, (_, i) => i + 1);

        return (
            <div
                className={clsx(
'absolute inset-0 overflow-auto py-8 px-4 flex flex-col items-center gap-6',
                    activeTool ==='pan' &&'cursor-grab'
                )}
                ref={containerRef}
            >
                {loading ? (
                    <div className="flex flex-col items-center justify-center h-full m-auto mt-20">
                        <Loader2 className="w-10 h-10 animate-spin text-blue-600 mb-4" />
                        <p className="text-slate-500 font-medium text-sm">Loading document…</p>
                    </div>
                ) : (
                    <>
                        {pdfDoc &&
                            pages.map((pageNumber) => (
                                <PdfPage
                                    key={pageNumber}
                                    pdfDoc={pdfDoc}
                                    pageNumber={pageNumber}
                                    zoomScale={zoomScale}
                                    rotation={pageRotations[pageNumber] || 0}
                                    pageRefSetter={setPageRef}
                                />
                            ))}
                    </>
                )}
            </div>
        );
    }
);

PdfCanvas.displayName ='PdfCanvas';
export default PdfCanvas;
