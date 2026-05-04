import React, { useEffect, useRef, useState, MouseEvent as ReactMouseEvent, KeyboardEvent } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import 'pdfjs-dist/web/pdf_viewer.css';
import { useEditorStore, Point, Annotation } from '@/store/editorStore';
import { Loader2, Minus, Plus, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RefreshCw } from 'lucide-react';
import clsx from 'clsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url
).toString();

interface PdfCanvasProps {
    fileUrl: string | null;
}

// Text Annotation Component
const TextAnnotationElement = ({ 
    ann, 
    isActive, 
    isHoverable, 
    zoomScale, 
    viewportWidth, 
    removeAnnotation, 
    updateAnnotation, 
    setActiveTextAnnotationId 
}: { 
    ann: Annotation, 
    isActive: boolean, 
    isHoverable: boolean, 
    zoomScale: number, 
    viewportWidth: number,
    removeAnnotation: (id: string) => void,
    updateAnnotation: (id: string, partial: Partial<Annotation>, saveHistory?: boolean) => void,
    setActiveTextAnnotationId: (id: string | null) => void
}) => {
    const textRef = useRef(ann.text || '');
    const [isEditing, setIsEditing] = useState(false);
    
    // Dragging state
    const [isDragging, setIsDragging] = useState(false);
    const dragStartPos = useRef({ x: 0, y: 0, initialAnnX: 0, initialAnnY: 0 });

    useEffect(() => {
        if (!isActive) {
            setIsEditing(false);
            // DO NOT reset textRef.current here so onBlur can save the new typed text
        }
    }, [isActive]);

    useEffect(() => {
        const handleGlobalMouseMove = (e: MouseEvent) => {
            if (isDragging) {
                const dx = (e.clientX - dragStartPos.current.x) / zoomScale;
                const dy = (e.clientY - dragStartPos.current.y) / zoomScale;
                updateAnnotation(ann.id, { 
                    x: dragStartPos.current.initialAnnX + dx,
                    y: dragStartPos.current.initialAnnY + dy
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
                    y: dragStartPos.current.initialAnnY + dy
                }, true); // Save state to history on end drag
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
        if (isHoverable) {
            e.stopPropagation();
            setActiveTextAnnotationId(ann.id);
            // Allow drag if not currently editing, or if clicking the padding/wrapper
            if (!isEditing || e.target === e.currentTarget || (e.target as HTMLElement).tagName !== 'DIV') {
                setIsDragging(true);
                dragStartPos.current = {
                    x: e.clientX,
                    y: e.clientY,
                    initialAnnX: ann.x || 0,
                    initialAnnY: ann.y || 0
                };
            }
        }
    };

    return (
        <div 
            className={clsx(
                "absolute flex flex-col items-start group",
                isHoverable ? (isDragging ? "pointer-events-auto cursor-grabbing" : "pointer-events-auto cursor-grab") : "pointer-events-none"
            )}
            style={{ 
                left: (ann.x || 0) * zoomScale, 
                top: (ann.y || 0) * zoomScale,
            }}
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
                    onBlur={(e) => {
                        setIsEditing(false);
                        const val = textRef.current;
                        if (!val.trim() && !ann.text) {
                            removeAnnotation(ann.id);
                        } else if (val !== ann.text) {
                            updateAnnotation(ann.id, { text: val }, true);
                        }
                    }}
                    onMouseDown={(e) => {
                        if (isEditing) e.stopPropagation();
                    }}
                    onInput={(e) => {
                        const newText = e.currentTarget.innerText;
                        textRef.current = newText;
                    }}
                    data-placeholder={isEditing ? "Type something..." : ""}
                    className={clsx(
                        "outline-none bg-transparent break-words whitespace-pre-wrap",
                        isActive ? (isEditing ? "border-2 border-blue-500 bg-white/80 shadow-md min-w-[100px] cursor-text" : "border-2 border-blue-400 bg-white/50 shadow-sm min-w-[50px] cursor-grab select-none") : "border-2 border-transparent hover:border-slate-300 select-none",
                        ann.type === 'comment' ? "bg-yellow-100/90 text-sm shadow-sm" : ""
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
                        borderRadius: '4px',
                        maxWidth: `${Math.max(200, viewportWidth - (ann.x || 0) * zoomScale - 40)}px`
                    }}
                    ref={(el) => {
                        if (el && isEditing && document.activeElement !== el) {
                            el.focus();
                            // Move cursor to end
                            try {
                                const range = document.createRange();
                                const sel = window.getSelection();
                                range.selectNodeContents(el);
                                range.collapse(false);
                                sel?.removeAllRanges();
                                sel?.addRange(range);
                            } catch (e) {}
                        }
                    }}
                    dangerouslySetInnerHTML={{ __html: ann.text || '' }}
                />
                
                {/* Resizable Handles */}
                {isActive && (
                    <>
                        <div className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-blue-500 shadow-sm rounded-full" />
                        <div className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-blue-500 shadow-sm rounded-full" />
                        <div className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-blue-500 shadow-sm rounded-full" />
                        <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-blue-500 shadow-sm rounded-full" />
                    </>
                )}
            </div>
            
            {/* Actions */}
            {isActive && (
                <div className="absolute -top-8 right-0 p-1.5 bg-white border border-slate-200 rounded-md shadow-md cursor-pointer text-red-500 hover:text-red-700 hover:bg-slate-50 transition-colors" onClick={(e) => { e.stopPropagation(); removeAnnotation(ann.id); setActiveTextAnnotationId(null); }} title="Delete annotation">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                </div>
            )}
        </div>
    );
}

// Sub-component for individual pages
const PdfPage = ({ 
    pdfDoc, 
    pageNumber, 
    zoomScale 
}: { 
    pdfDoc: pdfjsLib.PDFDocumentProxy; 
    pageNumber: number; 
    zoomScale: number; 
}) => {
    const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
    const textLayerRef = useRef<HTMLDivElement>(null);
    const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
    
    const [viewport, setViewport] = useState<any>(null);

    const { 
        activeTool, annotations, addAnnotation, updateAnnotation,
        strokeColor, drawThickness, highlightColor, fillColor, shapeType, fontSize, textColor,
        removeAnnotation, eraserSize, activeTextAnnotationId, setActiveTextAnnotationId,
        selectedAnnotationIds
    } = useEditorStore();

    const [isDrawing, setIsDrawing] = useState(false);
    const [currentAnnotationId, setCurrentAnnotationId] = useState<string | null>(null);
    const [selectionBox, setSelectionBox] = useState<{startX: number, startY: number, endX: number, endY: number} | null>(null);

    // Filter annotations for this specific page
    const pageAnnotations = annotations.filter(a => a.pageIndex === pageNumber);

    // Render Base PDF and Text Layer
    useEffect(() => {
        let renderTask: any;
        const render = async () => {
            if (!pdfCanvasRef.current || !textLayerRef.current || !overlayCanvasRef.current) return;
            
            const page = await pdfDoc.getPage(pageNumber);
            const vp = page.getViewport({ scale: zoomScale });
            setViewport(vp);
            
            const canvas = pdfCanvasRef.current;
            const overlay = overlayCanvasRef.current;
            const context = canvas.getContext('2d');
            if (!context) return;
            
            canvas.height = vp.height;
            canvas.width = vp.width;
            overlay.height = vp.height;
            overlay.width = vp.width;

            // Clear text layer
            textLayerRef.current.innerHTML = '';
            textLayerRef.current.style.width = `${vp.width}px`;
            textLayerRef.current.style.height = `${vp.height}px`;

            renderTask = page.render({
                canvasContext: context,
                viewport: vp
            });

            await renderTask.promise;

            try {
                // To avoid "renderTextLayer is not exported", we use the TextLayerBuilder from pdfjs viewer 
                // However, modern pdfjs-dist often uses this approach:
                const textContent = await page.getTextContent();
                
                // Clear and prepare text container
                textLayerRef.current.innerHTML = '';
                
                if (typeof pdfjsLib.renderTextLayer === 'function') {
                    pdfjsLib.renderTextLayer({
                        textContentSource: textContent,
                        container: textLayerRef.current,
                        viewport: vp,
                        textDivs: []
                    });
                } else {
                    // Fallback for newer pdfjs-dist versions where renderTextLayer is removed from root
                    const { TextLayer } = await import('pdfjs-dist/web/pdf_viewer.mjs');
                    const textLayer = new TextLayer({
                        textContentSource: textContent,
                        container: textLayerRef.current,
                        viewport: vp,
                    });
                    await textLayer.render();
                }
            } catch (err) {
                console.warn("Text layer error:", err);
            }
        };

        render();

        return () => {
            if (renderTask) renderTask.cancel();
        };
    }, [pdfDoc, pageNumber, zoomScale]);

    // Render Overlay Annotations
    useEffect(() => {
        const overlay = overlayCanvasRef.current;
        if (!overlay || !viewport) return;
        const ctx = overlay.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, overlay.width, overlay.height);

        pageAnnotations.forEach(ann => {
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
                    ctx.strokeStyle = ann.color; 
                    ctx.globalCompositeOperation = "multiply"; 
                } else {
                    ctx.globalAlpha = 1.0;
                    ctx.globalCompositeOperation = "source-over";
                }
                ctx.stroke();
                ctx.globalAlpha = 1.0;
                ctx.globalCompositeOperation = "source-over";
            }
            else if (ann.type === 'text-highlight') {
                if (!ann.rects) return;
                ctx.globalCompositeOperation = "multiply";
                ctx.globalAlpha = 0.4;
                ctx.fillStyle = ann.color;
                
                ann.rects.forEach(rect => {
                    ctx.fillRect(rect.x * zoomScale, rect.y * zoomScale, rect.w * zoomScale, rect.h * zoomScale);
                });
                
                ctx.globalAlpha = 1.0;
                ctx.globalCompositeOperation = "source-over";
            }
            else if (ann.type === 'shape') {
                if (ann.x === undefined || ann.y === undefined || ann.width === undefined || ann.height === undefined) return;
                const x = ann.x * zoomScale;
                const y = ann.y * zoomScale;
                const w = ann.width * zoomScale;
                const h = ann.height * zoomScale;

                ctx.beginPath();
                if (ann.shapeType === 'rectangle') {
                    ctx.rect(x, y, w, h);
                } else if (ann.shapeType === 'circle') {
                    const radiusX = Math.abs(w / 2);
                    const radiusY = Math.abs(h / 2);
                    ctx.ellipse(x + w/2, y + h/2, radiusX, radiusY, 0, 0, 2 * Math.PI);
                } else if (ann.shapeType === 'line') {
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + w, y + h);
                }

                ctx.strokeStyle = ann.color;
                ctx.lineWidth = (ann.thickness || 2) * zoomScale;
                if (ann.fillColor && ann.fillColor !== 'transparent') {
                    ctx.fillStyle = ann.fillColor;
                    ctx.fill();
                }
                ctx.stroke();
            }
            else if (ann.type === 'comment') {
                if (ann.x === undefined || ann.y === undefined) return;
                const x = ann.x * zoomScale;
                const y = ann.y * zoomScale;
                
                ctx.fillStyle = '#e11d48'; // red indicator
                ctx.beginPath();
                ctx.arc(x, y, 12 * zoomScale, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = 'white';
                ctx.font = `bold ${10 * zoomScale}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('+', x, y);
            }
            // Notice: Text annotations are not drawn on canvas anymore.
            // They are rendered as overlay HTML elements below for true live-text interactability.
        });

        // Render selection box
        if (activeTool === 'select' && selectionBox) {
            ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
            ctx.strokeStyle = 'rgba(59, 130, 246, 0.8)';
            ctx.lineWidth = 1;
            const minX = Math.min(selectionBox.startX, selectionBox.endX) * zoomScale;
            const minY = Math.min(selectionBox.startY, selectionBox.endY) * zoomScale;
            const fw = Math.abs(selectionBox.endX - selectionBox.startX) * zoomScale;
            const fh = Math.abs(selectionBox.endY - selectionBox.startY) * zoomScale;
            ctx.fillRect(minX, minY, fw, fh);
            ctx.strokeRect(minX, minY, fw, fh);
        }

        // Draw bounding boxes for selected annotations
        const { selectedAnnotationIds } = useEditorStore.getState();
        selectedAnnotationIds.forEach(id => {
            const ann = pageAnnotations.find(a => a.id === id);
            if (!ann) return;
            
            let annMinX = Infinity, annMaxX = -Infinity, annMinY = Infinity, annMaxY = -Infinity;
            if (ann.x !== undefined && ann.y !== undefined && ann.width !== undefined && ann.height !== undefined) {
                annMinX = ann.x;
                annMaxX = ann.x + ann.width;
                annMinY = ann.y;
                annMaxY = ann.y + ann.height;
            } else if (ann.points && ann.points.length > 0) {
                ann.points.forEach(p => {
                    if (p.x < annMinX) annMinX = p.x;
                    if (p.x > annMaxX) annMaxX = p.x;
                    if (p.y < annMinY) annMinY = p.y;
                    if (p.y > annMaxY) annMaxY = p.y;
                });
            } else if (ann.x !== undefined && ann.y !== undefined) {
                annMinX = ann.x;
                annMaxX = ann.x + 100;
                annMinY = ann.y;
                annMaxY = ann.y + 20;
            }

            if (annMinX !== Infinity) {
                ctx.strokeStyle = '#3b82f6';
                ctx.lineWidth = 1;
                ctx.setLineDash([5, 5]);
                ctx.strokeRect(annMinX * zoomScale - 4, annMinY * zoomScale - 4, (annMaxX - annMinX) * zoomScale + 8, (annMaxY - annMinY) * zoomScale + 8);
                ctx.setLineDash([]);
            }
        });

    }, [pageAnnotations, zoomScale, viewport, activeTool, selectionBox, selectedAnnotationIds]);

    // Handle Native Text Highlighting
    useEffect(() => {
        const handleMouseUpGlobal = (e: MouseEvent) => {
            if (activeTool !== 'highlight') return;
            const selection = window.getSelection();
            if (!selection || selection.isCollapsed) return;

            const range = selection.getRangeAt(0);
            const rects = range.getClientRects();
            const textLayer = textLayerRef.current;
            if (!textLayer) return;
            
            // Validate the selection is actually inside our text layer
            if (!textLayer.contains(range.commonAncestorContainer)) return;

            const textLayerRect = textLayer.getBoundingClientRect();
            const newId = crypto.randomUUID();
            const highlights: {x: number, y: number, w: number, h: number}[] = [];
            
            for (let i = 0; i < rects.length; i++) {
                const rect = rects[i];
                const x = (rect.left - textLayerRect.left) / zoomScale;
                const y = (rect.top - textLayerRect.top) / zoomScale;
                const w = rect.width / zoomScale;
                const h = rect.height / zoomScale;
                
                if (w > 0 && h > 0) {
                    highlights.push({ x, y, w, h });
                }
            }

            if (highlights.length > 0) {
                addAnnotation({
                    id: newId,
                    type: 'text-highlight',
                    pageIndex: pageNumber,
                    color: highlightColor,
                    rects: highlights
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
        return {
            x: (e.clientX - rect.left) / zoomScale,
            y: (e.clientY - rect.top) / zoomScale
        };
    };

    const handleMouseDown = (e: ReactMouseEvent) => {
        if (activeTool === 'pan') {
            // Unfocus active text if clicking canvas while in pan
            if (activeTextAnnotationId) setActiveTextAnnotationId(null);
            return;
        }

        if (activeTextAnnotationId) {
            setActiveTextAnnotationId(null);
            if (activeTool === 'type' || activeTool === 'comment') {
                return; // Just unfocus, don't create a new one
            }
        }

        const pos = getMousePos(e);

        if (activeTool === 'select') {
            if (activeTextAnnotationId) setActiveTextAnnotationId(null);
            useEditorStore.getState().setSelectedAnnotationIds([]);
            setSelectionBox({ startX: pos.x, startY: pos.y, endX: pos.x, endY: pos.y });
            return;
        }
        
        const id = crypto.randomUUID();
        
        if (activeTool === 'eraser') {
            const clickedAnn = pageAnnotations.find(a => {
                if (a.x !== undefined && a.y !== undefined && a.width !== undefined && a.height !== undefined) {
                    return pos.x >= a.x && pos.x <= a.x + a.width && pos.y >= a.y && pos.y <= a.y + a.height;
                }
                if (a.points) {
                    return a.points.some(p => Math.abs(p.x - pos.x) < eraserSize && Math.abs(p.y - pos.y) < eraserSize);
                }
                return false;
            });
            if (clickedAnn) removeAnnotation(clickedAnn.id);
            return;
        }

        if (activeTool === 'type' || activeTool === 'comment') {
            e.preventDefault(); // Prevents the browser from stealing focus back to the body right after the new input mounts and calls .focus()
            const newAnn: Annotation = {
                id,
                type: activeTool === 'type' ? 'text' : 'comment',
                pageIndex: pageNumber,
                x: pos.x,
                y: pos.y,
                width: 150, // default width
                height: fontSize * 1.5,
                color: activeTool === 'comment' ? '#e11d48' : textColor,
                fontSize,
                fontFamily: useEditorStore.getState().fontFamily,
                isBold: useEditorStore.getState().isBold,
                isItalic: useEditorStore.getState().isItalic,
                isUnderline: useEditorStore.getState().isUnderline,
                text: ''
            };
            addAnnotation(newAnn);
            if (activeTool === 'type') {
                setActiveTextAnnotationId(id);
            }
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
                thickness: activeTool === 'highlight' ? 16 : drawThickness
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
                thickness: drawThickness
            });
        }
    };

    const handleMouseMove = (e: ReactMouseEvent) => {
        const pos = getMousePos(e);

        if (activeTool === 'select' && selectionBox) {
            setSelectionBox(prev => prev ? { ...prev, endX: pos.x, endY: pos.y } : null);
            return;
        }

        if (!isDrawing || !currentAnnotationId) return;

        if (activeTool === 'draw' || activeTool === 'highlight') {
            const ann = pageAnnotations.find(a => a.id === currentAnnotationId);
            if (ann && ann.points) {
                updateAnnotation(currentAnnotationId, { points: [...ann.points, pos] });
            }
        } else if (activeTool === 'shape') {
            const ann = pageAnnotations.find(a => a.id === currentAnnotationId);
            if (ann && ann.x !== undefined && ann.y !== undefined) {
                updateAnnotation(currentAnnotationId, {
                    width: pos.x - ann.x,
                    height: pos.y - ann.y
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

            const selectedIds: string[] = [];
            pageAnnotations.forEach(ann => {
                let annMinX = Infinity, annMaxX = -Infinity, annMinY = Infinity, annMaxY = -Infinity;
                if (ann.x !== undefined && ann.y !== undefined && ann.width !== undefined && ann.height !== undefined) {
                    annMinX = ann.x;
                    annMaxX = ann.x + ann.width;
                    annMinY = ann.y;
                    annMaxY = ann.y + ann.height;
                } else if (ann.points && ann.points.length > 0) {
                    ann.points.forEach(p => {
                        if (p.x < annMinX) annMinX = p.x;
                        if (p.x > annMaxX) annMaxX = p.x;
                        if (p.y < annMinY) annMinY = p.y;
                        if (p.y > annMaxY) annMaxY = p.y;
                    });
                } else if (ann.x !== undefined && ann.y !== undefined) {
                    annMinX = ann.x;
                    annMaxX = ann.x + 100;
                    annMinY = ann.y;
                    annMaxY = ann.y + 20;
                }

                if (annMinX <= maxX && annMaxX >= minX && annMinY <= maxY && annMaxY >= minY) {
                    selectedIds.push(ann.id);
                }
            });

            if (selectedIds.length > 0) {
                useEditorStore.getState().setSelectedAnnotationIds(selectedIds);
            }
            setSelectionBox(null);
            return;
        }

        setIsDrawing(false);
        setCurrentAnnotationId(null);
    };

    const getCursor = () => {
        switch (activeTool) {
            case 'pan': return 'cursor-grab';
            case 'draw': 
            case 'shape':
            case 'highlight': return 'cursor-crosshair';
            case 'type': return 'cursor-text';
            case 'eraser': return 'cursor-not-allowed';
            default: return 'cursor-default';
        }
    };

    return (
        <div className="relative shadow-sm border border-slate-200 rounded-sm bg-white mb-6 mx-auto" style={{ width: viewport ? viewport.width : 'auto' }}>
            {/* Base PDF Canvas */}
            <canvas ref={pdfCanvasRef} className="block max-w-full" />
            
            {/* Native Text Layer (invisible text you can select) */}
            <div 
                ref={textLayerRef} 
                className={clsx(
                    "textLayer absolute inset-0 z-15", 
                    (activeTool === 'select' || activeTool === 'highlight' || activeTool === 'type') ? "text-layer-active" : "pointer-events-none"
                )}
                style={{ 
                    opacity: activeTool === 'highlight' ? 0.4 : 1
                }} 
                onMouseDown={(e) => {
                    if (activeTextAnnotationId) {
                        // Clicked off on text layer, unfocus current text box
                        useEditorStore.getState().setActiveTextAnnotationId(null);
                        if (activeTool === 'type' || activeTool === 'comment') {
                            if ((e.target as HTMLElement).tagName !== 'SPAN') {
                                // Block new created immediately since we just clicked off
                                e.stopPropagation();
                                e.preventDefault();
                                return;
                            }
                        }
                    }

                    if (activeTool === 'type') {
                        if ((e.target as HTMLElement).tagName === 'SPAN') {
                            const span = e.target as HTMLElement;
                            const rect = span.getBoundingClientRect();
                            const containerRect = textLayerRef.current?.getBoundingClientRect();
                            if (!containerRect) return;

                            const x = (rect.left - containerRect.left) / zoomScale;
                            const y = (rect.top - containerRect.top) / zoomScale;
                            const width = rect.width / zoomScale;
                            const height = rect.height / zoomScale;
                            
                            const textContent = span.innerText || span.textContent || '';
                            if (!textContent.trim()) return;

                            const computedStyle = window.getComputedStyle(span);
                            const currentZoom = zoomScale;
                            const spanFontSize = parseFloat(computedStyle.fontSize) / currentZoom || 16;
                            
                            const whiteOutId = crypto.randomUUID();
                            addAnnotation({
                                id: whiteOutId,
                                type: 'shape',
                                shapeType: 'rectangle',
                                pageIndex: pageNumber,
                                x, y, width, height,
                                color: 'transparent',
                                fillColor: '#ffffff',
                            });

                            const textAnnId = crypto.randomUUID();
                            addAnnotation({
                                id: textAnnId,
                                type: 'text',
                                pageIndex: pageNumber,
                                x, y, width, height: Math.max(height, spanFontSize * 1.5),
                                text: textContent,
                                fontSize: spanFontSize,
                                color: computedStyle.color,
                                fontFamily: computedStyle.fontFamily,
                                isBold: computedStyle.fontWeight === 'bold' || parseInt(computedStyle.fontWeight) >= 700,
                                isItalic: computedStyle.fontStyle === 'italic',
                                isUnderline: computedStyle.textDecoration.includes('underline')
                            });
                            
                            setActiveTextAnnotationId(textAnnId);
                            e.stopPropagation();
                            e.preventDefault();
                        }
                    }
                }}
            />
            
            {/* Interactive Overlay Canvas for shapes/drawings */}
            <canvas 
                ref={overlayCanvasRef} 
                className={`absolute inset-0 z-10 block max-w-full ${getCursor()}`}
                style={{ pointerEvents: (activeTool === 'select') ? 'none' : 'auto' }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
            />

            {/* Live Text Overlay Layers */}
            <div className="absolute inset-0 z-20 pointer-events-none">
                {pageAnnotations.filter(a => a.type === 'text' || a.type === 'comment').map(ann => (
                    <TextAnnotationElement
                        key={ann.id}
                        ann={ann}
                        isActive={activeTextAnnotationId === ann.id}
                        isHoverable={activeTool === 'select' || activeTool === 'type' || activeTool === 'comment'}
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

export default function PdfCanvas({ fileUrl }: PdfCanvasProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(true);
    const [numPages, setNumPages] = useState(0);
    const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);

    const { zoomScale, setZoomScale, activeTool } = useEditorStore();

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Backspace' || e.key === 'Delete') {
                const activeEl = document.activeElement;
                if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.hasAttribute('contenteditable'))) return;
                
                const { selectedAnnotationIds, removeAnnotations } = useEditorStore.getState();
                if (selectedAnnotationIds.length > 0) {
                    removeAnnotations(selectedAnnotationIds);
                }
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, []);

    useEffect(() => {
        if (!fileUrl) return;

        const loadPdf = async () => {
            setLoading(true);
            try {
                const loadingTask = pdfjsLib.getDocument(fileUrl);
                const pdf = await loadingTask.promise;
                setPdfDoc(pdf);
                setNumPages(pdf.numPages);
            } catch (error) {
                console.error('Error loading PDF:', error);
            } finally {
                setLoading(false);
            }
        };

        loadPdf();
    }, [fileUrl]);

    // Native pinch-to-zoom / Ctrl+Scroll wheel
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const handleWheel = (e: WheelEvent) => {
            if (e.ctrlKey) {
                e.preventDefault();
                const delta = e.deltaY > 0 ? -0.1 : 0.1;
                setZoomScale(s => Math.min(3.0, Math.max(0.5, s + delta)));
            }
        };

        container.addEventListener('wheel', handleWheel, { passive: false });
        return () => container.removeEventListener('wheel', handleWheel);
    }, [setZoomScale]);

    const pages = Array.from(new Array(numPages), (el, index) => index + 1);

    return (
        <div 
            className={clsx(
                "absolute inset-0 flex flex-col items-center overflow-auto pb-32 pt-8",
                activeTool === 'pan' ? "cursor-grab" : ""
            )} 
            ref={containerRef}
        >
            {loading ? (
                <div className="flex flex-col items-center justify-center h-full m-auto mt-20">
                    <Loader2 className="w-10 h-10 animate-spin text-blue-600 mb-4" />
                    <p className="text-slate-500 font-medium text-sm">Loading document...</p>
                </div>
            ) : (
                <div className="w-full flex flex-col items-center">
                    {pdfDoc && pages.map(pageNumber => (
                        <PdfPage 
                            key={pageNumber} 
                            pdfDoc={pdfDoc} 
                            pageNumber={pageNumber} 
                            zoomScale={zoomScale} 
                        />
                    ))}

                    {/* Bottom Floating Bar */}
                    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white rounded-full shadow border border-slate-200 px-2 py-1.5 flex items-center gap-1 z-30">
                        <button 
                            className="p-1 text-slate-500 hover:bg-slate-100 rounded-full transition-colors"
                            onClick={() => setZoomScale(s => Math.max(0.5, s - 0.25))}
                        >
                            <Minus size={14} />
                        </button>
                        <span className="text-[11px] font-medium text-slate-700 px-2 min-w-[40px] text-center">
                            {Math.round(zoomScale * 100)}%
                        </span>
                        <button 
                            className="p-1 text-slate-500 hover:bg-slate-100 rounded-full transition-colors"
                            onClick={() => setZoomScale(s => Math.min(3.0, s + 0.25))}
                        >
                            <Plus size={14} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
