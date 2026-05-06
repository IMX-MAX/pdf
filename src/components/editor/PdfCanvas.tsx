import React, {
    useEffect,
    useRef,
    useState,
    useImperativeHandle,
    forwardRef,
    MouseEvent as ReactMouseEvent,
    useCallback,
} from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import 'pdfjs-dist/web/pdf_viewer.css';
import { useEditorStore, Annotation } from '@/store/editorStore';
import { Loader2 } from 'lucide-react';
import clsx from 'clsx';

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
// Text Annotation overlay
// ─────────────────────────────────────────────────────────────────────
const TextAnnotationElement = ({
    ann,
    isActive,
    isHoverable,
    zoomScale,
    viewportWidth,
    removeAnnotation,
    updateAnnotation,
    setActiveTextAnnotationId,
}: {
    ann: Annotation;
    isActive: boolean;
    isHoverable: boolean;
    zoomScale: number;
    viewportWidth: number;
    removeAnnotation: (id: string) => void;
    updateAnnotation: (id: string, partial: Partial<Annotation>, saveHistory?: boolean) => void;
    setActiveTextAnnotationId: (id: string | null) => void;
}) => {
    const textRef = useRef(ann.text || '');
    const [isEditing, setIsEditing] = useState(false);

    const [isDragging, setIsDragging] = useState(false);
    const dragStartPos = useRef({ x: 0, y: 0, initialAnnX: 0, initialAnnY: 0 });

    useEffect(() => {
        if (!isActive) setIsEditing(false);
    }, [isActive]);

    useEffect(() => {
        const handleGlobalMouseMove = (e: MouseEvent) => {
            if (isDragging) {
                const dx = (e.clientX - dragStartPos.current.x) / zoomScale;
                const dy = (e.clientY - dragStartPos.current.y) / zoomScale;
                updateAnnotation(ann.id, {
                    x: dragStartPos.current.initialAnnX + dx,
                    y: dragStartPos.current.initialAnnY + dy,
                }, false);
            }
        };
        const handleGlobalMouseUp = (e: MouseEvent) => {
            if (isDragging) {
                setIsDragging(false);
                const dx = (e.clientX - dragStartPos.current.x) / zoomScale;
                const dy = (e.clientY - dragStartPos.current.y) / zoomScale;
                updateAnnotation(ann.id, {
                    x: dragStartPos.current.initialAnnX + dx,
                    y: dragStartPos.current.initialAnnY + dy,
                }, true);
            }
        };

        if (isDragging) {
            document.addEventListener('mousemove', handleGlobalMouseMove);
            document.addEventListener('mouseup', handleGlobalMouseUp);
        }
        return () => {
            document.removeEventListener('mousemove', handleGlobalMouseMove);
            document.removeEventListener('mouseup', handleGlobalMouseUp);
        };
    }, [isDragging, zoomScale, ann.id, updateAnnotation]);

    const handleMouseDown = (e: ReactMouseEvent) => {
        if (!isHoverable) return;
        e.stopPropagation();
        setActiveTextAnnotationId(ann.id);
        if (!isEditing || e.target === e.currentTarget || (e.target as HTMLElement).tagName !== 'DIV') {
            setIsDragging(true);
            dragStartPos.current = {
                x: e.clientX,
                y: e.clientY,
                initialAnnX: ann.x || 0,
                initialAnnY: ann.y || 0,
            };
        }
    };

    return (
        <div
            className={clsx(
                'absolute flex flex-col items-start group',
                isHoverable
                    ? isDragging
                        ? 'pointer-events-auto cursor-grabbing'
                        : 'pointer-events-auto cursor-grab'
                    : 'pointer-events-none'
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
                        setIsEditing(true);
                    }}
                    onBlur={() => {
                        setIsEditing(false);
                        const val = textRef.current;
                        if (!val.trim() && !ann.text) removeAnnotation(ann.id);
                        else if (val !== ann.text) updateAnnotation(ann.id, { text: val }, true);
                    }}
                    onMouseDown={(e) => {
                        if (isEditing) e.stopPropagation();
                    }}
                    onInput={(e) => {
                        textRef.current = e.currentTarget.innerText;
                    }}
                    className={clsx(
                        'outline-none bg-transparent break-words whitespace-pre-wrap rounded',
                        isActive
                            ? isEditing
                                ? 'border-2 border-blue-500 bg-white/85 shadow-md min-w-[100px] cursor-text'
                                : 'border-2 border-blue-400 bg-white/40 shadow-sm min-w-[50px] cursor-grab select-none'
                            : 'border-2 border-transparent hover:border-slate-300 select-none',
                        ann.type === 'comment' ? 'bg-yellow-100/95 text-sm shadow-sm' : ''
                    )}
                    style={{
                        fontSize: `${(ann.fontSize || 16) * zoomScale}px`,
                        color: ann.color,
                        fontFamily: ann.fontFamily || 'sans-serif',
                        fontWeight: ann.isBold ? 'bold' : 'normal',
                        fontStyle: ann.isItalic ? 'italic' : 'normal',
                        textDecoration: ann.isUnderline ? 'underline' : 'none',
                        lineHeight: 1.4,
                        minHeight: `${(ann.fontSize || 16) * 1.5 * zoomScale}px`,
                        padding: '4px 8px',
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
                            } catch {}
                        }
                    }}
                    dangerouslySetInnerHTML={{ __html: ann.text || '' }}
                />
                {isActive && (
                    <>
                        <div className="absolute -top-1.5 -left-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white" />
                        <div className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white" />
                        <div className="absolute -bottom-1.5 -left-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white" />
                        <div className="absolute -bottom-1.5 -right-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full ring-2 ring-white" />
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

    const {
        activeTool,
        annotations,
        addAnnotation,
        updateAnnotation,
        strokeColor,
        drawThickness,
        highlightColor,
        fillColor,
        shapeType,
        fontSize,
        textColor,
        removeAnnotation,
        eraserSize,
        activeTextAnnotationId,
        setActiveTextAnnotationId,
        selectedAnnotationIds,
        searchHits,
        currentSearchIndex,
    } = useEditorStore();

    const [isDrawing, setIsDrawing] = useState(false);
    const [currentAnnotationId, setCurrentAnnotationId] = useState<string | null>(null);
    const [selectionBox, setSelectionBox] = useState<{
        startX: number;
        startY: number;
        endX: number;
        endY: number;
    } | null>(null);

    const pageAnnotations = annotations.filter((a) => a.pageIndex === pageNumber);

    // Register/unregister with parent for IntersectionObserver
    useEffect(() => {
        pageRefSetter(pageNumber, wrapperRef.current);
        return () => pageRefSetter(pageNumber, null);
    }, [pageNumber, pageRefSetter]);

    // Render base PDF + text layer
    useEffect(() => {
        let renderTask: any;
        const render = async () => {
            if (!pdfCanvasRef.current || !textLayerRef.current || !overlayCanvasRef.current) return;

            const page = await pdfDoc.getPage(pageNumber);
            const vp = page.getViewport({ scale: zoomScale, rotation });
            setViewport(vp);

            const canvas = pdfCanvasRef.current;
            const overlay = overlayCanvasRef.current;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const dpr = window.devicePixelRatio || 1;
            canvas.height = vp.height * dpr;
            canvas.width = vp.width * dpr;
            canvas.style.height = `${vp.height}px`;
            canvas.style.width = `${vp.width}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            overlay.height = vp.height;
            overlay.width = vp.width;
            overlay.style.height = `${vp.height}px`;
            overlay.style.width = `${vp.width}px`;

            textLayerRef.current.innerHTML = '';
            textLayerRef.current.style.width = `${vp.width}px`;
            textLayerRef.current.style.height = `${vp.height}px`;

            renderTask = page.render({ canvasContext: ctx, viewport: vp });
            await renderTask.promise;

            try {
                const textContent = await page.getTextContent();
                textLayerRef.current.innerHTML = '';
                const { TextLayer } = await import('pdfjs-dist/web/pdf_viewer.mjs');
                const textLayer = new TextLayer({
                    textContentSource: textContent,
                    container: textLayerRef.current,
                    viewport: vp,
                });
                await textLayer.render();
            } catch (err) {
                console.warn('Text layer error:', err);
            }
        };

        render();
        return () => {
            if (renderTask) renderTask.cancel();
        };
    }, [pdfDoc, pageNumber, zoomScale, rotation]);

    // Search highlighting via DOM (text layer spans)
    useEffect(() => {
        const layer = textLayerRef.current;
        if (!layer) return;
        const allSpans = layer.querySelectorAll('span');
        allSpans.forEach((s) => {
            (s as HTMLElement).classList.remove('search-match', 'search-match-current');
        });

        const hit = searchHits[currentSearchIndex];
        const hitsThisPage = searchHits.filter((h) => h.pageIndex === pageNumber);
        if (hitsThisPage.length === 0) return;

        const term = hit?.text || hitsThisPage[0]?.text;
        if (!term) return;
        const lower = term.toLowerCase();

        allSpans.forEach((s) => {
            const t = (s.textContent || '').toLowerCase();
            if (t.includes(lower)) {
                (s as HTMLElement).classList.add('search-match');
                if (hit && hit.pageIndex === pageNumber) {
                    (s as HTMLElement).classList.add('search-match-current');
                }
            }
        });
    }, [searchHits, currentSearchIndex, pageNumber, zoomScale, rotation]);

    // Render overlay (annotations canvas)
    useEffect(() => {
        const overlay = overlayCanvasRef.current;
        if (!overlay || !viewport) return;
        const ctx = overlay.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, overlay.width, overlay.height);

        pageAnnotations.forEach((ann) => {
            if (ann.type === 'draw' || ann.type === 'highlight') {
                if (!ann.points || ann.points.length < 2) return;
                ctx.beginPath();
                ctx.moveTo(ann.points[0].x * zoomScale, ann.points[0].y * zoomScale);
                for (let i = 1; i < ann.points.length; i++) {
                    ctx.lineTo(ann.points[i].x * zoomScale, ann.points[i].y * zoomScale);
                }
                ctx.strokeStyle = ann.color;
                ctx.lineWidth = (ann.thickness || 2) * zoomScale;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                if (ann.type === 'highlight') {
                    ctx.globalAlpha = 0.4;
                    ctx.globalCompositeOperation = 'multiply';
                } else {
                    ctx.globalAlpha = 1.0;
                    ctx.globalCompositeOperation = 'source-over';
                }
                ctx.stroke();
                ctx.globalAlpha = 1.0;
                ctx.globalCompositeOperation = 'source-over';
            } else if (ann.type === 'text-highlight') {
                if (!ann.rects) return;
                ctx.globalCompositeOperation = 'multiply';
                ctx.globalAlpha = 0.4;
                ctx.fillStyle = ann.color;
                ann.rects.forEach((r) => {
                    ctx.fillRect(r.x * zoomScale, r.y * zoomScale, r.w * zoomScale, r.h * zoomScale);
                });
                ctx.globalAlpha = 1.0;
                ctx.globalCompositeOperation = 'source-over';
            } else if (ann.type === 'shape') {
                if (
                    ann.x === undefined ||
                    ann.y === undefined ||
                    ann.width === undefined ||
                    ann.height === undefined
                )
                    return;
                const x = ann.x * zoomScale;
                const y = ann.y * zoomScale;
                const w = ann.width * zoomScale;
                const h = ann.height * zoomScale;
                ctx.beginPath();
                if (ann.shapeType === 'rectangle') {
                    ctx.rect(x, y, w, h);
                } else if (ann.shapeType === 'circle') {
                    const rx = Math.abs(w / 2);
                    const ry = Math.abs(h / 2);
                    ctx.ellipse(x + w / 2, y + h / 2, rx, ry, 0, 0, 2 * Math.PI);
                } else if (ann.shapeType === 'line') {
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + w, y + h);
                } else if (ann.shapeType === 'arrow') {
                    const angle = Math.atan2(h, w);
                    const len = Math.hypot(w, h);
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
                if (ann.fillColor && ann.fillColor !== 'transparent' && ann.shapeType !== 'line' && ann.shapeType !== 'arrow') {
                    ctx.fillStyle = ann.fillColor;
                    ctx.fill();
                }
                ctx.stroke();
            } else if (ann.type === 'comment') {
                if (ann.x === undefined || ann.y === undefined) return;
                const x = ann.x * zoomScale;
                const y = ann.y * zoomScale;
                ctx.fillStyle = '#e11d48';
                ctx.beginPath();
                ctx.arc(x, y, 12 * zoomScale, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = 'white';
                ctx.font = `bold ${10 * zoomScale}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('+', x, y);
            }
        });

        // Selection box
        if (activeTool === 'select' && selectionBox) {
            ctx.fillStyle = 'rgba(59, 130, 246, 0.15)';
            ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
            ctx.lineWidth = 1;
            const minX = Math.min(selectionBox.startX, selectionBox.endX) * zoomScale;
            const minY = Math.min(selectionBox.startY, selectionBox.endY) * zoomScale;
            const fw = Math.abs(selectionBox.endX - selectionBox.startX) * zoomScale;
            const fh = Math.abs(selectionBox.endY - selectionBox.startY) * zoomScale;
            ctx.fillRect(minX, minY, fw, fh);
            ctx.strokeRect(minX, minY, fw, fh);
        }

        // Selection bounding boxes
        selectedAnnotationIds.forEach((id) => {
            const ann = pageAnnotations.find((a) => a.id === id);
            if (!ann) return;
            let minX = Infinity,
                maxX = -Infinity,
                minY = Infinity,
                maxY = -Infinity;
            if (
                ann.x !== undefined &&
                ann.y !== undefined &&
                ann.width !== undefined &&
                ann.height !== undefined
            ) {
                minX = ann.x;
                maxX = ann.x + ann.width;
                minY = ann.y;
                maxY = ann.y + ann.height;
            } else if (ann.points && ann.points.length > 0) {
                ann.points.forEach((p) => {
                    if (p.x < minX) minX = p.x;
                    if (p.x > maxX) maxX = p.x;
                    if (p.y < minY) minY = p.y;
                    if (p.y > maxY) maxY = p.y;
                });
            } else if (ann.x !== undefined && ann.y !== undefined) {
                minX = ann.x;
                maxX = ann.x + 100;
                minY = ann.y;
                maxY = ann.y + 20;
            }
            if (minX !== Infinity) {
                ctx.strokeStyle = '#3b82f6';
                ctx.lineWidth = 1;
                ctx.setLineDash([5, 5]);
                ctx.strokeRect(
                    minX * zoomScale - 4,
                    minY * zoomScale - 4,
                    (maxX - minX) * zoomScale + 8,
                    (maxY - minY) * zoomScale + 8
                );
                ctx.setLineDash([]);
            }
        });
    }, [pageAnnotations, zoomScale, viewport, activeTool, selectionBox, selectedAnnotationIds]);

    // Native text-highlight handler
    useEffect(() => {
        const handleMouseUpGlobal = () => {
            if (activeTool !== 'highlight') return;
            const selection = window.getSelection();
            if (!selection || selection.isCollapsed) return;
            const range = selection.getRangeAt(0);
            const rects = range.getClientRects();
            const textLayer = textLayerRef.current;
            if (!textLayer || !textLayer.contains(range.commonAncestorContainer)) return;

            const layerRect = textLayer.getBoundingClientRect();
            const newId = crypto.randomUUID();
            const highlights: { x: number; y: number; w: number; h: number }[] = [];
            for (let i = 0; i < rects.length; i++) {
                const r = rects[i];
                const x = (r.left - layerRect.left) / zoomScale;
                const y = (r.top - layerRect.top) / zoomScale;
                const w = r.width / zoomScale;
                const h = r.height / zoomScale;
                if (w > 0 && h > 0) highlights.push({ x, y, w, h });
            }
            if (highlights.length > 0) {
                addAnnotation({
                    id: newId,
                    type: 'text-highlight',
                    pageIndex: pageNumber,
                    color: highlightColor,
                    rects: highlights,
                });
            }
            selection.removeAllRanges();
        };
        document.addEventListener('mouseup', handleMouseUpGlobal);
        return () => document.removeEventListener('mouseup', handleMouseUpGlobal);
    }, [activeTool, highlightColor, zoomScale, pageNumber, addAnnotation]);

    const getMousePos = (e: ReactMouseEvent) => {
        if (!overlayCanvasRef.current) return { x: 0, y: 0 };
        const rect = overlayCanvasRef.current.getBoundingClientRect();
        return { x: (e.clientX - rect.left) / zoomScale, y: (e.clientY - rect.top) / zoomScale };
    };

    const handleMouseDown = (e: ReactMouseEvent) => {
        if (activeTool === 'pan') {
            if (activeTextAnnotationId) setActiveTextAnnotationId(null);
            return;
        }

        if (activeTextAnnotationId) {
            setActiveTextAnnotationId(null);
            if (activeTool === 'type' || activeTool === 'comment') return;
        }

        const pos = getMousePos(e);

        if (activeTool === 'select') {
            useEditorStore.getState().setSelectedAnnotationIds([]);
            setSelectionBox({ startX: pos.x, startY: pos.y, endX: pos.x, endY: pos.y });
            return;
        }

        const id = crypto.randomUUID();

        if (activeTool === 'eraser') {
            const clickedAnn = pageAnnotations.find((a) => {
                if (
                    a.x !== undefined &&
                    a.y !== undefined &&
                    a.width !== undefined &&
                    a.height !== undefined
                ) {
                    return (
                        pos.x >= a.x && pos.x <= a.x + a.width && pos.y >= a.y && pos.y <= a.y + a.height
                    );
                }
                if (a.points) {
                    return a.points.some(
                        (p) =>
                            Math.abs(p.x - pos.x) < eraserSize && Math.abs(p.y - pos.y) < eraserSize
                    );
                }
                return false;
            });
            if (clickedAnn) removeAnnotation(clickedAnn.id);
            return;
        }

        if (activeTool === 'type' || activeTool === 'comment') {
            e.preventDefault();
            const newAnn: Annotation = {
                id,
                type: activeTool === 'type' ? 'text' : 'comment',
                pageIndex: pageNumber,
                x: pos.x,
                y: pos.y,
                width: 150,
                height: fontSize * 1.5,
                color: activeTool === 'comment' ? '#e11d48' : textColor,
                fontSize,
                fontFamily: useEditorStore.getState().fontFamily,
                isBold: useEditorStore.getState().isBold,
                isItalic: useEditorStore.getState().isItalic,
                isUnderline: useEditorStore.getState().isUnderline,
                text: '',
            };
            addAnnotation(newAnn);
            if (activeTool === 'type') setActiveTextAnnotationId(id);
            return;
        }

        setIsDrawing(true);
        setCurrentAnnotationId(id);

        if (activeTool === 'draw' || activeTool === 'highlight') {
            addAnnotation({
                id,
                type: activeTool,
                pageIndex: pageNumber,
                points: [pos],
                color: activeTool === 'highlight' ? highlightColor : strokeColor,
                thickness: activeTool === 'highlight' ? 16 : drawThickness,
            });
        } else if (activeTool === 'shape') {
            addAnnotation({
                id,
                type: 'shape',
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

    const handleMouseMove = (e: ReactMouseEvent) => {
        const pos = getMousePos(e);
        if (activeTool === 'select' && selectionBox) {
            setSelectionBox((prev) => (prev ? { ...prev, endX: pos.x, endY: pos.y } : null));
            return;
        }
        if (!isDrawing || !currentAnnotationId) return;

        if (activeTool === 'draw' || activeTool === 'highlight') {
            const ann = pageAnnotations.find((a) => a.id === currentAnnotationId);
            if (ann && ann.points) {
                updateAnnotation(currentAnnotationId, { points: [...ann.points, pos] });
            }
        } else if (activeTool === 'shape') {
            const ann = pageAnnotations.find((a) => a.id === currentAnnotationId);
            if (ann && ann.x !== undefined && ann.y !== undefined) {
                updateAnnotation(currentAnnotationId, {
                    width: pos.x - ann.x,
                    height: pos.y - ann.y,
                });
            }
        }
    };

    const handleMouseUp = () => {
        if (activeTool === 'select' && selectionBox) {
            const minX = Math.min(selectionBox.startX, selectionBox.endX);
            const maxX = Math.max(selectionBox.startX, selectionBox.endX);
            const minY = Math.min(selectionBox.startY, selectionBox.endY);
            const maxY = Math.max(selectionBox.startY, selectionBox.endY);

            const ids: string[] = [];
            pageAnnotations.forEach((ann) => {
                let aMinX = Infinity,
                    aMaxX = -Infinity,
                    aMinY = Infinity,
                    aMaxY = -Infinity;
                if (
                    ann.x !== undefined &&
                    ann.y !== undefined &&
                    ann.width !== undefined &&
                    ann.height !== undefined
                ) {
                    aMinX = ann.x;
                    aMaxX = ann.x + ann.width;
                    aMinY = ann.y;
                    aMaxY = ann.y + ann.height;
                } else if (ann.points && ann.points.length > 0) {
                    ann.points.forEach((p) => {
                        if (p.x < aMinX) aMinX = p.x;
                        if (p.x > aMaxX) aMaxX = p.x;
                        if (p.y < aMinY) aMinY = p.y;
                        if (p.y > aMaxY) aMaxY = p.y;
                    });
                } else if (ann.x !== undefined && ann.y !== undefined) {
                    aMinX = ann.x;
                    aMaxX = ann.x + 100;
                    aMinY = ann.y;
                    aMaxY = ann.y + 20;
                }
                if (aMinX <= maxX && aMaxX >= minX && aMinY <= maxY && aMaxY >= minY) {
                    ids.push(ann.id);
                }
            });
            if (ids.length > 0) useEditorStore.getState().setSelectedAnnotationIds(ids);
            setSelectionBox(null);
            return;
        }
        setIsDrawing(false);
        setCurrentAnnotationId(null);
    };

    const getCursor = () => {
        switch (activeTool) {
            case 'pan':
                return 'cursor-grab';
            case 'draw':
            case 'shape':
            case 'highlight':
                return 'cursor-crosshair';
            case 'type':
            case 'comment':
                return 'cursor-text';
            case 'eraser':
                return 'cursor-not-allowed';
            default:
                return 'cursor-default';
        }
    };

    return (
        <div
            ref={wrapperRef}
            data-page={pageNumber}
            className="relative shadow-md ring-1 ring-slate-300/40 bg-white mx-auto rounded-sm"
            style={{ width: viewport ? viewport.width : 'auto' }}
        >
            {/* Page number badge */}
            <div className="absolute -left-12 top-2 hidden md:flex flex-col items-center text-[10px] font-semibold text-slate-400 select-none">
                <span>{pageNumber}</span>
            </div>

            <canvas ref={pdfCanvasRef} className="block max-w-full" />

            <div
                ref={textLayerRef}
                className={clsx(
                    'textLayer absolute inset-0 z-15',
                    activeTool === 'select' || activeTool === 'highlight' || activeTool === 'type'
                        ? 'text-layer-active'
                        : 'pointer-events-none'
                )}
                style={{ opacity: activeTool === 'highlight' ? 0.4 : 1 }}
                onMouseDown={(e) => {
                    if (activeTextAnnotationId) {
                        useEditorStore.getState().setActiveTextAnnotationId(null);
                        if (activeTool === 'type' || activeTool === 'comment') {
                            if ((e.target as HTMLElement).tagName !== 'SPAN') {
                                e.stopPropagation();
                                e.preventDefault();
                                return;
                            }
                        }
                    }
                    if (activeTool === 'type') {
                        if ((e.target as HTMLElement).tagName === 'SPAN') {
                            const span = e.target as HTMLElement;
                            const r = span.getBoundingClientRect();
                            const cr = textLayerRef.current?.getBoundingClientRect();
                            if (!cr) return;
                            const x = (r.left - cr.left) / zoomScale;
                            const y = (r.top - cr.top) / zoomScale;
                            const width = r.width / zoomScale;
                            const height = r.height / zoomScale;
                            const t = span.innerText || span.textContent || '';
                            if (!t.trim()) return;
                            const cs = window.getComputedStyle(span);
                            const sFont = parseFloat(cs.fontSize) / zoomScale || 16;
                            const woId = crypto.randomUUID();
                            addAnnotation({
                                id: woId,
                                type: 'shape',
                                shapeType: 'rectangle',
                                pageIndex: pageNumber,
                                x,
                                y,
                                width,
                                height,
                                color: 'transparent',
                                fillColor: '#ffffff',
                            });
                            const taId = crypto.randomUUID();
                            addAnnotation({
                                id: taId,
                                type: 'text',
                                pageIndex: pageNumber,
                                x,
                                y,
                                width,
                                height: Math.max(height, sFont * 1.5),
                                text: t,
                                fontSize: sFont,
                                color: cs.color,
                                fontFamily: cs.fontFamily,
                                isBold: cs.fontWeight === 'bold' || parseInt(cs.fontWeight) >= 700,
                                isItalic: cs.fontStyle === 'italic',
                                isUnderline: cs.textDecoration.includes('underline'),
                            });
                            setActiveTextAnnotationId(taId);
                            e.stopPropagation();
                            e.preventDefault();
                        }
                    }
                }}
            />

            <canvas
                ref={overlayCanvasRef}
                className={clsx('absolute inset-0 z-10 block max-w-full', getCursor())}
                style={{ pointerEvents: activeTool === 'select' ? 'none' : 'auto' }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
            />

            <div className="absolute inset-0 z-20 pointer-events-none">
                {pageAnnotations
                    .filter((a) => a.type === 'text' || a.type === 'comment')
                    .map((ann) => (
                        <TextAnnotationElement
                            key={ann.id}
                            ann={ann}
                            isActive={activeTextAnnotationId === ann.id}
                            isHoverable={
                                activeTool === 'select' ||
                                activeTool === 'type' ||
                                activeTool === 'comment'
                            }
                            zoomScale={zoomScale}
                            viewportWidth={viewport?.width || 800}
                            removeAnnotation={removeAnnotation}
                            updateAnnotation={updateAnnotation}
                            setActiveTextAnnotationId={setActiveTextAnnotationId}
                        />
                    ))}
            </div>
        </div>
    );
};

// ─────────────────────────────────────────────────────────────────────
// Top-level canvas
// ─────────────────────────────────────────────────────────────────────
const PdfCanvas = forwardRef<PdfCanvasHandle, PdfCanvasProps>(({ fileUrl, onPdfDocLoaded }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(true);
    const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
    const [numPagesLocal, setNumPagesLocal] = useState(0);
    const [firstPageSize, setFirstPageSize] = useState<{ width: number; height: number } | null>(null);

    const {
        zoomScale,
        setZoomScale,
        activeTool,
        setCurrentPage,
        pageRotations,
        fitMode,
        setFitMode,
    } = useEditorStore();

    const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

    const setPageRef = useCallback((pageNumber: number, el: HTMLDivElement | null) => {
        if (el) pageRefs.current.set(pageNumber, el);
        else pageRefs.current.delete(pageNumber);
    }, []);

    // Imperative scroll-to-page
    useImperativeHandle(ref, () => ({
        scrollToPage(page: number) {
            const el = pageRefs.current.get(page);
            const container = containerRef.current;
            if (el && container) {
                const top = el.offsetTop - container.offsetTop - 24;
                container.scrollTo({ top, behavior: 'smooth' });
            }
        },
    }));

    // Delete keyboard
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Backspace' || e.key === 'Delete') {
                const ae = document.activeElement;
                if (
                    ae &&
                    (ae.tagName === 'INPUT' ||
                        ae.tagName === 'TEXTAREA' ||
                        ae.hasAttribute('contenteditable'))
                )
                    return;
                const { selectedAnnotationIds, removeAnnotations } = useEditorStore.getState();
                if (selectedAnnotationIds.length > 0) removeAnnotations(selectedAnnotationIds);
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
        if (!container || !firstPageSize || fitMode === 'custom') return;

        const compute = () => {
            const cw = container.clientWidth - 80; // padding
            const ch = container.clientHeight - 80;
            let scale = 1;
            if (fitMode === 'width') {
                scale = cw / firstPageSize.width;
            } else if (fitMode === 'page') {
                scale = Math.min(cw / firstPageSize.width, ch / firstPageSize.height);
            } else if (fitMode === 'auto') {
                // Comfortable margin
                scale = Math.min(cw / firstPageSize.width, 1.5);
            }
            scale = Math.max(0.25, Math.min(4, scale));
            // bypass setZoomScale's auto-flip-to-custom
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
                let best: { page: number; ratio: number } | null = null;
                entries.forEach((en) => {
                    const p = parseInt(en.target.getAttribute('data-page') || '0', 10);
                    if (!p) return;
                    if (!best || en.intersectionRatio > best.ratio) {
                        best = { page: p, ratio: en.intersectionRatio };
                    }
                });
                if (best && best.ratio > 0.1) setCurrentPage(best.page);
            },
            { root: container, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] }
        );
        // observe all current page wrappers
        pageRefs.current.forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, [pdfDoc, numPagesLocal, setCurrentPage]);

    // Pan-tool: enable drag-to-scroll
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        if (activeTool !== 'pan') return;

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
            container.style.cursor = 'grabbing';
        };
        const onMouseMove = (e: MouseEvent) => {
            if (!dragging) return;
            container.scrollLeft = sl - (e.clientX - startX);
            container.scrollTop = st - (e.clientY - startY);
        };
        const onMouseUp = () => {
            dragging = false;
            container.style.cursor = 'grab';
        };
        container.addEventListener('mousedown', onMouseDown);
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        container.style.cursor = 'grab';
        return () => {
            container.removeEventListener('mousedown', onMouseDown);
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            container.style.cursor = '';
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
            container.scrollTo({ top, behavior: 'smooth' });
        }
    }, [currentSearchIndex, searchHits]);

    const pages = Array.from({ length: numPagesLocal }, (_, i) => i + 1);

    return (
        <div
            className={clsx(
                'absolute inset-0 overflow-auto py-8 px-4 flex flex-col items-center gap-6',
                activeTool === 'pan' && 'cursor-grab'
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
});

PdfCanvas.displayName = 'PdfCanvas';
export default PdfCanvas;
