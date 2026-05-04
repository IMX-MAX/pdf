import React, { useState } from 'react';
import { useEditorStore } from '@/store/editorStore';
import {
    MousePointer2, Hand, Undo2, Redo2, Eraser, Square, Circle,
    Minus, MoveUpRight, Type, Highlighter, Pen, ChevronDown, MessageSquarePlus, Sparkles,
    Bold, Italic, Underline
} from 'lucide-react';
import clsx from 'clsx';

export default function Toolbar() {
    const {
        activeTool, setActiveTool,
        eraserSize, setEraserSize,
        shapeType, setShapeType,
        strokeColor, setStrokeColor,
        fillColor, setFillColor,
        highlightColor, setHighlightColor,
        drawThickness, setDrawThickness,
        fontSize, setFontSize,
        textColor, setTextColor,
        fontFamily, setFontFamily,
        isBold, setIsBold,
        isItalic, setIsItalic,
        isUnderline, setIsUnderline,
        activeTextAnnotationId, updateActiveTextAnnotation,
        annotations,
        undo, redo, pastAnnotations, futureAnnotations
    } = useEditorStore();

    const [openDropdown, setOpenDropdown] = useState<string | null>(null);

    React.useEffect(() => {
        const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
            // Only trigger if not editing text inside an input/textarea/contenteditable
            const target = e.target as HTMLElement;
            if (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                if (e.shiftKey) {
                    e.preventDefault();
                    if (futureAnnotations.length > 0) redo();
                } else {
                    e.preventDefault();
                    if (pastAnnotations.length > 0) undo();
                }
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                if (futureAnnotations.length > 0) redo();
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [undo, redo, pastAnnotations.length, futureAnnotations.length]);

    const toggleDropdown = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setOpenDropdown(openDropdown === id ? null : id);
    };

    React.useEffect(() => {
        const handleClickOutside = () => setOpenDropdown(null);
        window.addEventListener('click', handleClickOutside);
        return () => window.removeEventListener('click', handleClickOutside);
    }, []);

    React.useEffect(() => {
        if (activeTextAnnotationId) {
            const ann = useEditorStore.getState().annotations.find(a => a.id === activeTextAnnotationId);
            if (ann) {
                if (ann.fontSize) setFontSize(ann.fontSize);
                if (ann.color) setTextColor(ann.color);
                if (ann.fontFamily) setFontFamily(ann.fontFamily);
                setIsBold(!!ann.isBold);
                setIsItalic(!!ann.isItalic);
                setIsUnderline(!!ann.isUnderline);
            }
        }
    }, [activeTextAnnotationId, setFontSize, setTextColor, setFontFamily, setIsBold, setIsItalic, setIsUnderline]);

    const handleFontSizeChange = (val: number) => {
        setFontSize(val);
        if (activeTextAnnotationId) updateActiveTextAnnotation({ fontSize: val });
    };
    
    const handleTextColorChange = (val: string) => {
        setTextColor(val);
        if (activeTextAnnotationId) updateActiveTextAnnotation({ color: val });
    };

    const handleFontFamilyChange = (val: string) => {
        setFontFamily(val);
        if (activeTextAnnotationId) updateActiveTextAnnotation({ fontFamily: val });
    };

    const handleToggleBold = () => {
        const next = !isBold;
        setIsBold(next);
        if (activeTextAnnotationId) updateActiveTextAnnotation({ isBold: next });
    };

    const handleToggleItalic = () => {
        const next = !isItalic;
        setIsItalic(next);
        if (activeTextAnnotationId) updateActiveTextAnnotation({ isItalic: next });
    };

    const handleToggleUnderline = () => {
        const next = !isUnderline;
        setIsUnderline(next);
        if (activeTextAnnotationId) updateActiveTextAnnotation({ isUnderline: next });
    };

    const ToolButton = ({
        id, icon: Icon, title, hasDropdown = false, textLabel
    }: {
        id: string; icon: any; title: string; hasDropdown?: boolean; textLabel?: string;
    }) => {
        const isActive = activeTool === id;
        return (
            <div className="relative flex items-center h-full">
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        setActiveTool(id as any);
                        if (!hasDropdown) setOpenDropdown(null);
                    }}
                    className={clsx(
                        "flex items-center justify-center px-2 py-1.5 rounded-md transition-colors gap-1.5",
                        isActive ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                    title={title}
                >
                    <Icon size={16} />
                    {textLabel && <span className="text-[11px] font-medium hidden lg:inline">{textLabel}</span>}
                </button>
                {hasDropdown && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            setActiveTool(id as any);
                            toggleDropdown(id, e);
                        }}
                        className={clsx(
                            "flex items-center justify-center p-1 rounded-md transition-colors ml-[-2px]",
                            isActive ? "text-blue-600 hover:bg-blue-100" : "text-slate-400 hover:bg-slate-200"
                        )}
                    >
                        <ChevronDown size={12} />
                    </button>
                )}
                
                {/* Dropdowns */}
                {openDropdown === id && hasDropdown && (
                    <div
                        className="absolute top-full right-0 lg:left-0 mt-2 bg-white rounded-xl shadow-xl border border-slate-200 p-4 min-w-[200px] z-50 flex flex-col gap-3"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {id === 'eraser' && (
                            <div>
                                <label className="text-xs font-semibold text-slate-500 mb-2 block">Eraser Size</label>
                                <input type="range" min="5" max="50" value={eraserSize} onChange={(e) => setEraserSize(Number(e.target.value))} className="w-full" />
                            </div>
                        )}
                        {id === 'shape' && (
                            <>
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Shape Type</label>
                                    <div className="flex gap-2">
                                        {['rectangle', 'circle', 'line', 'arrow'].map((type) => (
                                            <button
                                                key={type}
                                                onClick={() => setShapeType(type as any)}
                                                className={clsx("p-2 rounded", shapeType === type ? "bg-blue-100 text-blue-600" : "bg-slate-50 hover:bg-slate-100")}
                                            >
                                                {type === 'rectangle' && <Square size={16} />}
                                                {type === 'circle' && <Circle size={16} />}
                                                {type === 'line' && <Minus size={16} />}
                                                {type === 'arrow' && <MoveUpRight size={16} />}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex gap-4">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-500 mb-1 block">Stroke</label>
                                        <input type="color" value={strokeColor} onChange={(e) => setStrokeColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-500 mb-1 block">Fill</label>
                                        <input type="color" value={fillColor === 'transparent' ? '#ffffff' : fillColor} onChange={(e) => setFillColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer" />
                                    </div>
                                </div>
                            </>
                        )}
                        {id === 'highlight' && (
                            <div>
                                <label className="text-xs font-semibold text-slate-500 mb-2 block">Color</label>
                                <input type="color" value={highlightColor} onChange={(e) => setHighlightColor(e.target.value)} className="w-full h-8 rounded cursor-pointer" />
                            </div>
                        )}
                        {id === 'draw' && (
                            <>
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Color</label>
                                    <input type="color" value={strokeColor} onChange={(e) => setStrokeColor(e.target.value)} className="w-full h-8 rounded cursor-pointer" />
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Thickness ({drawThickness}px)</label>
                                    <input type="range" min="1" max="20" value={drawThickness} onChange={(e) => setDrawThickness(Number(e.target.value))} className="w-full" />
                                </div>
                            </>
                        )}
                        {id === 'type' && (
                            <>
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Font Family</label>
                                    <select 
                                        value={fontFamily} 
                                        onChange={(e) => handleFontFamilyChange(e.target.value)} 
                                        className="w-full text-sm border-slate-200 rounded p-1 mb-2"
                                    >
                                        <option value="sans-serif">Sans-Serif</option>
                                        <option value="serif">Serif</option>
                                        <option value="monospace">Monospace</option>
                                    </select>
                                </div>
                                <div className="flex gap-2 mb-2">
                                    <button 
                                        onClick={handleToggleBold} 
                                        className={clsx("p-1.5 rounded flex-1 flex justify-center", isBold ? "bg-slate-200 text-slate-800" : "bg-slate-50 text-slate-500 hover:bg-slate-100")}
                                    >
                                        <Bold size={16} />
                                    </button>
                                    <button 
                                        onClick={handleToggleItalic} 
                                        className={clsx("p-1.5 rounded flex-1 flex justify-center", isItalic ? "bg-slate-200 text-slate-800" : "bg-slate-50 text-slate-500 hover:bg-slate-100")}
                                    >
                                        <Italic size={16} />
                                    </button>
                                    <button 
                                        onClick={handleToggleUnderline} 
                                        className={clsx("p-1.5 rounded flex-1 flex justify-center", isUnderline ? "bg-slate-200 text-slate-800" : "bg-slate-50 text-slate-500 hover:bg-slate-100")}
                                    >
                                        <Underline size={16} />
                                    </button>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Font Size ({fontSize}px)</label>
                                    <input type="range" min="8" max="72" value={fontSize} onChange={(e) => handleFontSizeChange(Number(e.target.value))} className="w-full" />
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Color</label>
                                    <input type="color" value={textColor} onChange={(e) => handleTextColorChange(e.target.value)} className="w-full h-8 rounded cursor-pointer" />
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="h-12 bg-white border-b border-slate-200 px-4 flex items-center justify-between z-30 shrink-0">
            {/* Left Side: Zoom and Basic Tools */}
            <div className="flex items-center gap-1 h-full">
                <button className="flex items-center gap-1 px-2 py-1 hover:bg-slate-100 rounded-md text-slate-600 text-[11px] font-medium mr-2">
                    {Math.round(useEditorStore(state => state.zoomScale) * 100)}% <ChevronDown size={12} />
                </button>
                <button 
                    onClick={undo}
                    disabled={pastAnnotations.length === 0}
                    className={clsx("p-1.5 rounded-md", pastAnnotations.length === 0 ? "text-slate-300 cursor-not-allowed" : "text-slate-500 hover:bg-slate-100")} 
                    title="Undo"
                >
                    <Undo2 size={16} />
                </button>
                <button 
                    onClick={redo}
                    disabled={futureAnnotations.length === 0}
                    className={clsx("p-1.5 rounded-md mr-2", futureAnnotations.length === 0 ? "text-slate-300 cursor-not-allowed" : "text-slate-500 hover:bg-slate-100")} 
                    title="Redo"
                >
                    <Redo2 size={16} />
                </button>
                
                <ToolButton id="select" icon={MousePointer2} title="Select Tool" />
                <ToolButton id="pan" icon={Hand} title="Pan Tool" />
                <button className="p-1.5 text-slate-400 hover:text-slate-600" title="Refresh">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21v-5h5"/></svg>
                </button>
            </div>

            {/* Right Side: Annotation Tools */}
            <div className="flex items-center gap-1 h-full">
                <ToolButton id="eraser" icon={Eraser} title="Eraser Tool" textLabel="Eraser" hasDropdown />
                <div className="w-px h-5 bg-slate-200 mx-1" />
                <ToolButton id="shape" icon={Square} title="Shape Tool" textLabel="Shape" hasDropdown />
                <div className="w-px h-5 bg-slate-200 mx-1" />
                <ToolButton id="highlight" icon={Highlighter} title="Text Highlight" textLabel="Text highlight" hasDropdown />
                <div className="w-px h-5 bg-slate-200 mx-1" />
                <ToolButton id="draw" icon={Pen} title="Draw Tool" textLabel="Draw" hasDropdown />
                <div className="w-px h-5 bg-slate-200 mx-1" />
                <ToolButton id="type" icon={Type} title="Type Tool" textLabel="Type" hasDropdown />
                <div className="w-px h-5 bg-slate-200 mx-1" />
                <button 
                    onClick={() => setActiveTool('comment')}
                    className={clsx(
                        "flex items-center gap-1.5 px-2 py-1.5 rounded-md transition-colors",
                        activeTool === 'comment' ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                >
                    <MessageSquarePlus size={16} />
                    <span className="text-[11px] font-medium hidden lg:inline">Add comment</span>
                </button>
                <div className="w-px h-5 bg-slate-200 mx-1" />
                <button className="p-1.5 text-purple-500 hover:bg-purple-50 rounded-md ml-1" title="AI Tools">
                    <Sparkles size={16} />
                </button>
            </div>
        </div>
    );
}
