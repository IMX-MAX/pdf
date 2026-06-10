import React from 'react';
import { useEditorStore, Annotation, MarkupStyle, PenMode } from '@/store/editorStore';
import {
    PanelRightClose,
    Bold,
    Italic,
    Underline,
    Square,
    Circle,
    Minus,
    MoveUpRight,
    Trash2,
    RotateCw,
    RotateCcw,
    Highlighter,
    Strikethrough,
    PenLine,
    ImagePlus,
} from 'lucide-react';
import clsx from 'clsx';

const STROKE_SWATCHES = [
    '#0F172A',
    '#EF4444',
    '#F97316',
    '#EAB308',
    '#22C55E',
    '#06B6D4',
    '#3B82F6',
    '#8B5CF6',
    '#EC4899',
    '#FFFFFF',
];

const HIGHLIGHT_SWATCHES = [
    '#FDE68A',
    '#FECACA',
    '#FED7AA',
    '#BBF7D0',
    '#BAE6FD',
    '#DDD6FE',
    '#FBCFE8',
];

const FONT_FAMILIES = [
    { value: 'sans-serif', label: 'Sans Serif' },
    { value: 'serif', label: 'Serif' },
    { value: 'monospace', label: 'Monospace' },
];

export default function PropertiesPanel() {
    const {
        activeTool,
        toggleRightPanel,
        // tool state
        strokeColor,
        setStrokeColor,
        fillColor,
        setFillColor,
        highlightColor,
        setHighlightColor,
        markupStyle,
        setMarkupStyle,
        penMode,
        setPenMode,
        drawThickness,
        setDrawThickness,
        highlighterThickness,
        setHighlighterThickness,
        drawOpacity,
        setDrawOpacity,
        eraserSize,
        setEraserSize,
        shapeType,
        setShapeType,
        fontSize,
        setFontSize,
        textColor,
        setTextColor,
        fontFamily,
        setFontFamily,
        isBold,
        setIsBold,
        isItalic,
        setIsItalic,
        isUnderline,
        setIsUnderline,
        // signature / image
        signatureDataUrl,
        setSignatureDataUrl,
        setSignatureModalOpen,
        stampDataUrl,
        setStampDataUrl,
        // selection
        annotations,
        selectedAnnotationIds,
        activeTextAnnotationId,
        updateAnnotation,
        removeAnnotation,
        currentPage,
        rotatePage,
        pageRotations,
        updateActiveTextAnnotation,
    } = useEditorStore();

    const selectedId = activeTextAnnotationId || selectedAnnotationIds[0];
    const selected = selectedId ? annotations.find((a) => a.id === selectedId) : null;

    const onTextProp = (partial: Partial<Annotation>) => {
        if (activeTextAnnotationId) {
            updateActiveTextAnnotation(partial);
        } else if (selected) {
            updateAnnotation(selected.id, partial, true);
        }
    };

    return (
        <aside className="w-72 bg-white border-l border-slate-200 flex flex-col shrink-0 overflow-hidden">
            {/* Header */}
            <div className="h-10 px-3 border-b border-slate-200 flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-slate-700 uppercase font-['Satoshi']">
                    Properties
                </span>
                <button
                    onClick={toggleRightPanel}
                    className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded"
                    title="Hide panel"
                >
                    <PanelRightClose size={14} />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-5">
                {/* If something is selected, prefer showing its properties */}
                {selected ? (
                    <SelectedAnnotationProps
                        ann={selected}
                        onUpdate={(p) => updateAnnotation(selected.id, p, true)}
                        onRemove={() => removeAnnotation(selected.id)}
                        onTextProp={onTextProp}
                    />
                ) : (
                    <ToolProperties
                        activeTool={activeTool}
                        strokeColor={strokeColor}
                        setStrokeColor={setStrokeColor}
                        fillColor={fillColor}
                        setFillColor={setFillColor}
                        highlightColor={highlightColor}
                        setHighlightColor={setHighlightColor}
                        markupStyle={markupStyle}
                        setMarkupStyle={setMarkupStyle}
                        penMode={penMode}
                        setPenMode={setPenMode}
                        drawThickness={drawThickness}
                        setDrawThickness={setDrawThickness}
                        highlighterThickness={highlighterThickness}
                        setHighlighterThickness={setHighlighterThickness}
                        drawOpacity={drawOpacity}
                        setDrawOpacity={setDrawOpacity}
                        eraserSize={eraserSize}
                        setEraserSize={setEraserSize}
                        shapeType={shapeType}
                        setShapeType={setShapeType}
                        fontSize={fontSize}
                        setFontSize={setFontSize}
                        textColor={textColor}
                        setTextColor={setTextColor}
                        fontFamily={fontFamily}
                        setFontFamily={setFontFamily}
                        isBold={isBold}
                        setIsBold={setIsBold}
                        isItalic={isItalic}
                        setIsItalic={setIsItalic}
                        isUnderline={isUnderline}
                        setIsUnderline={setIsUnderline}
                        signatureDataUrl={signatureDataUrl}
                        openSignatureModal={() => setSignatureModalOpen(true)}
                        clearSignature={() => setSignatureDataUrl(null)}
                        stampDataUrl={stampDataUrl}
                        setStampDataUrl={setStampDataUrl}
                    />
                )}

                {/* Always show: page section */}
                <Section title="Current Page">
                    <div className="text-[11px] text-slate-500 mb-2 font-['Satoshi']">
                        Rotation: {pageRotations[currentPage] || 0}°
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => rotatePage(currentPage, -90)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700 font-['Satoshi']"
                        >
                            <RotateCcw size={12} /> Rotate left
                        </button>
                        <button
                            onClick={() => rotatePage(currentPage, 90)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700 font-['Satoshi']"
                        >
                            <RotateCw size={12} /> Rotate right
                        </button>
                    </div>
                </Section>
            </div>
        </aside>
    );
}

// ─────────────────────────────────────────────────────────────────────
// Tool Properties (no annotation selected)
// ─────────────────────────────────────────────────────────────────────
function ToolProperties(props: any) {
    const {
        activeTool,
        strokeColor,
        setStrokeColor,
        fillColor,
        setFillColor,
        highlightColor,
        setHighlightColor,
        markupStyle,
        setMarkupStyle,
        penMode,
        setPenMode,
        drawThickness,
        setDrawThickness,
        highlighterThickness,
        setHighlighterThickness,
        drawOpacity,
        setDrawOpacity,
        eraserSize,
        setEraserSize,
        shapeType,
        setShapeType,
        fontSize,
        setFontSize,
        textColor,
        setTextColor,
        fontFamily,
        setFontFamily,
        isBold,
        setIsBold,
        isItalic,
        setIsItalic,
        isUnderline,
        setIsUnderline,
        signatureDataUrl,
        openSignatureModal,
        clearSignature,
        stampDataUrl,
        setStampDataUrl,
    } = props;

    const stampInputRef = React.useRef<HTMLInputElement>(null);
    const onStampFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') setStampDataUrl(reader.result);
        };
        reader.readAsDataURL(file);
    };

    if (activeTool === 'select' || activeTool === 'pan') {
        return (
            <Section title="Tool">
                <p className="text-[11px] text-slate-500 font-['Satoshi']">
                    {activeTool === 'select'
                        ? 'Click to select annotations. Drag a marquee to multi-select. Press ⌫ to delete.'
                        : 'Click and drag to pan around the document.'}
                </p>
            </Section>
        );
    }

    if (activeTool === 'draw') {
        const modes: { id: PenMode; label: string; icon: any }[] = [
            { id: 'pen', label: 'Pen', icon: PenLine },
            { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
        ];
        return (
            <>
                <Section title="Mode">
                    <div className="grid grid-cols-2 gap-1.5">
                        {modes.map(({ id, label, icon: Icon }) => (
                            <button
                                key={id}
                                onClick={() => setPenMode(id)}
                                className={clsx(
                                    'flex flex-col items-center justify-center gap-1 py-2 rounded-md border text-[10px] transition-colors',
                                    penMode === id
                                        ? 'border-slate-900 bg-slate-100 text-slate-900'
                                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                                )}
                            >
                                <Icon size={14} />
                                {label}
                            </button>
                        ))}
                    </div>
                </Section>
                {penMode === 'highlighter' ? (
                    <>
                        <Section title="Highlighter Color">
                            <Swatches
                                value={highlightColor}
                                onChange={setHighlightColor}
                                colors={HIGHLIGHT_SWATCHES}
                            />
                            <ColorInput value={highlightColor} onChange={setHighlightColor} />
                        </Section>
                        <Section title={`Thickness · ${highlighterThickness}px`}>
                            <Slider
                                min={6}
                                max={40}
                                value={highlighterThickness}
                                onChange={setHighlighterThickness}
                            />
                        </Section>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                            Draw freehand marker strokes anywhere on the page — great for
                            scanned documents where text can't be selected.
                        </p>
                    </>
                ) : (
                    <>
                        <Section title="Pen Color">
                            <Swatches value={strokeColor} onChange={setStrokeColor} colors={STROKE_SWATCHES} />
                            <ColorInput value={strokeColor} onChange={setStrokeColor} />
                        </Section>
                        <Section title={`Thickness · ${drawThickness}px`}>
                            <Slider
                                min={1}
                                max={20}
                                value={drawThickness}
                                onChange={setDrawThickness}
                            />
                        </Section>
                        <Section title={`Opacity · ${Math.round((drawOpacity ?? 1) * 100)}%`}>
                            <Slider
                                min={10}
                                max={100}
                                value={Math.round((drawOpacity ?? 1) * 100)}
                                onChange={(v: number) => setDrawOpacity(v / 100)}
                            />
                        </Section>
                    </>
                )}
            </>
        );
    }

    if (activeTool === 'highlight') {
        const styles: { id: MarkupStyle; label: string; icon: any }[] = [
            { id: 'highlight', label: 'Highlight', icon: Highlighter },
            { id: 'underline', label: 'Underline', icon: Underline },
            { id: 'strikethrough', label: 'Strike', icon: Strikethrough },
        ];
        return (
            <>
                <Section title="Markup Style">
                    <div className="grid grid-cols-3 gap-1.5">
                        {styles.map(({ id, label, icon: Icon }) => (
                            <button
                                key={id}
                                onClick={() => setMarkupStyle(id)}
                                className={clsx(
                                    'flex flex-col items-center justify-center gap-1 py-2 rounded-md border text-[10px] transition-colors',
                                    markupStyle === id
                                        ? 'border-slate-900 bg-slate-100 text-slate-900'
                                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                                )}
                            >
                                <Icon size={14} />
                                {label}
                            </button>
                        ))}
                    </div>
                </Section>
                <Section title="Color">
                    <Swatches
                        value={highlightColor}
                        onChange={setHighlightColor}
                        colors={HIGHLIGHT_SWATCHES}
                    />
                    <ColorInput value={highlightColor} onChange={setHighlightColor} />
                </Section>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                    Drag across text in the document to highlight, underline, or strike it through.
                </p>
            </>
        );
    }

    if (activeTool === 'shape') {
        return (
            <>
                <Section title="Shape">
                    <div className="grid grid-cols-4 gap-1.5">
                        {[
                            { id: 'rectangle', icon: Square, label: 'Rect' },
                            { id: 'circle', icon: Circle, label: 'Circle' },
                            { id: 'line', icon: Minus, label: 'Line' },
                            { id: 'arrow', icon: MoveUpRight, label: 'Arrow' },
                        ].map(({ id, icon: Icon, label }) => (
                            <button
                                key={id}
                                onClick={() => setShapeType(id)}
                                className={clsx(
                                    'flex flex-col items-center justify-center gap-1 py-2 rounded-md border text-[10px] transition-colors',
                                    shapeType === id
                                        ? 'border-slate-900 bg-slate-100 text-slate-900'
                                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                                )}
                            >
                                <Icon size={14} />
                                {label}
                            </button>
                        ))}
                    </div>
                </Section>
                <Section title="Stroke">
                    <Swatches value={strokeColor} onChange={setStrokeColor} colors={STROKE_SWATCHES} />
                    <ColorInput value={strokeColor} onChange={setStrokeColor} />
                </Section>
                <Section title="Fill">
                    <div className="flex gap-2 mb-2">
                        <button
                            onClick={() => setFillColor('transparent')}
                            className={clsx(
                                'flex-1 px-2 py-1 text-[11px] rounded-md border',
                                fillColor === 'transparent'
                                    ? 'border-slate-900 bg-slate-100 text-slate-900'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            )}
                        >
                            None
                        </button>
                        <ColorInput
                            value={fillColor === 'transparent' ? '#ffffff' : fillColor}
                            onChange={setFillColor}
                            inline
                        />
                    </div>
                </Section>
                <Section title={`Stroke Width · ${drawThickness}px`}>
                    <Slider min={1} max={12} value={drawThickness} onChange={setDrawThickness} />
                </Section>
            </>
        );
    }

    if (activeTool === 'type' || activeTool === 'comment') {
        return (
            <>
                <Section title="Font">
                    <select
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value)}
                        className="w-full text-xs border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-slate-200 focus:border-slate-900 mb-2"
                    >
                        {FONT_FAMILIES.map((f) => (
                            <option key={f.value} value={f.value}>
                                {f.label}
                            </option>
                        ))}
                    </select>
                    <div className="flex items-center gap-1.5 mb-2">
                        <button
                            onClick={() => setIsBold(!isBold)}
                            className={clsx(
                                'flex-1 flex items-center justify-center py-1.5 rounded-md border',
                                isBold
                                    ? 'border-slate-900 bg-slate-100 text-slate-900'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            )}
                        >
                            <Bold size={13} />
                        </button>
                        <button
                            onClick={() => setIsItalic(!isItalic)}
                            className={clsx(
                                'flex-1 flex items-center justify-center py-1.5 rounded-md border',
                                isItalic
                                    ? 'border-slate-900 bg-slate-100 text-slate-900'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            )}
                        >
                            <Italic size={13} />
                        </button>
                        <button
                            onClick={() => setIsUnderline(!isUnderline)}
                            className={clsx(
                                'flex-1 flex items-center justify-center py-1.5 rounded-md border',
                                isUnderline
                                    ? 'border-slate-900 bg-slate-100 text-slate-900'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            )}
                        >
                            <Underline size={13} />
                        </button>
                    </div>
                </Section>
                <Section title={`Size · ${fontSize}px`}>
                    <Slider min={8} max={72} value={fontSize} onChange={setFontSize} />
                </Section>
                <Section title="Color">
                    <Swatches value={textColor} onChange={setTextColor} colors={STROKE_SWATCHES} />
                    <ColorInput value={textColor} onChange={setTextColor} />
                </Section>
            </>
        );
    }

    if (activeTool === 'eraser') {
        return (
            <Section title={`Eraser size · ${eraserSize}px`}>
                <Slider min={5} max={80} value={eraserSize} onChange={setEraserSize} />
                <p className="mt-2 text-[11px] text-slate-500 leading-relaxed">
                    Click or drag across drawings, shapes, and highlights to erase them.
                </p>
            </Section>
        );
    }

    if (activeTool === 'signature') {
        return (
            <>
                <Section title="Signature">
                    {signatureDataUrl ? (
                        <div className="border border-slate-200 rounded-md p-2 bg-slate-50/40 flex items-center justify-center">
                            <img
                                src={signatureDataUrl}
                                alt="Saved signature"
                                className="max-h-16 object-contain"
                            />
                        </div>
                    ) : (
                        <div className="border border-dashed border-slate-200 rounded-md py-5 text-center text-[11px] text-slate-400">
                            No signature saved
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-1.5 mt-2">
                        <button
                            onClick={openSignatureModal}
                            className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                        >
                            <PenLine size={12} />
                            {signatureDataUrl ? 'Replace' : 'Create'}
                        </button>
                        <button
                            onClick={clearSignature}
                            disabled={!signatureDataUrl}
                            className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:hover:bg-transparent"
                        >
                            <Trash2 size={12} />
                            Clear
                        </button>
                    </div>
                </Section>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                    Click anywhere on the page to drop your signature. You can drag it to reposition
                    after placement.
                </p>
            </>
        );
    }

    if (activeTool === 'image') {
        return (
            <>
                <input
                    ref={stampInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={onStampFile}
                />
                <Section title="Image">
                    {stampDataUrl ? (
                        <div className="border border-slate-200 rounded-md p-2 bg-slate-50/40 flex items-center justify-center">
                            <img
                                src={stampDataUrl}
                                alt="Image to place"
                                className="max-h-24 object-contain"
                            />
                        </div>
                    ) : (
                        <div className="border border-dashed border-slate-200 rounded-md py-5 text-center text-[11px] text-slate-400">
                            No image selected
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-1.5 mt-2">
                        <button
                            onClick={() => stampInputRef.current?.click()}
                            className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                        >
                            <ImagePlus size={12} />
                            {stampDataUrl ? 'Replace' : 'Choose image'}
                        </button>
                        <button
                            onClick={() => setStampDataUrl(null)}
                            disabled={!stampDataUrl}
                            className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:hover:bg-transparent"
                        >
                            <Trash2 size={12} />
                            Clear
                        </button>
                    </div>
                </Section>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                    Click anywhere on the page to place the image. Drag to move, or use the corner
                    handles to resize.
                </p>
            </>
        );
    }

    return null;
}

// ─────────────────────────────────────────────────────────────────────
// Selected annotation props editor
// ─────────────────────────────────────────────────────────────────────
function SelectedAnnotationProps({
    ann,
    onUpdate,
    onRemove,
    onTextProp,
}: {
    ann: Annotation;
    onUpdate: (p: Partial<Annotation>) => void;
    onRemove: () => void;
    onTextProp: (p: Partial<Annotation>) => void;
}) {
    return (
        <>
            <Section title={`${ann.type === 'text' ? 'Text' : ann.type === 'comment' ? 'Comment' : ann.type} on page ${ann.pageIndex}`}>
                <button
                    onClick={onRemove}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-md"
                >
                    <Trash2 size={12} /> Delete
                </button>
            </Section>

            {(ann.type === 'text' || ann.type === 'comment') && (
                <>
                    <Section title="Font">
                        <select
                            value={ann.fontFamily || 'sans-serif'}
                            onChange={(e) => onTextProp({ fontFamily: e.target.value })}
                            className="w-full text-xs border border-slate-200 rounded-md px-2 py-1.5 mb-2"
                        >
                            {FONT_FAMILIES.map((f) => (
                                <option key={f.value} value={f.value}>
                                    {f.label}
                                </option>
                            ))}
                        </select>
                        <div className="flex items-center gap-1.5">
                            <button
                                onClick={() => onTextProp({ isBold: !ann.isBold })}
                                className={clsx(
                                    'flex-1 flex items-center justify-center py-1.5 rounded-md border',
                                    ann.isBold
                                        ? 'border-slate-900 bg-slate-100 text-slate-900'
                                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                )}
                            >
                                <Bold size={13} />
                            </button>
                            <button
                                onClick={() => onTextProp({ isItalic: !ann.isItalic })}
                                className={clsx(
                                    'flex-1 flex items-center justify-center py-1.5 rounded-md border',
                                    ann.isItalic
                                        ? 'border-slate-900 bg-slate-100 text-slate-900'
                                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                )}
                            >
                                <Italic size={13} />
                            </button>
                            <button
                                onClick={() => onTextProp({ isUnderline: !ann.isUnderline })}
                                className={clsx(
                                    'flex-1 flex items-center justify-center py-1.5 rounded-md border',
                                    ann.isUnderline
                                        ? 'border-slate-900 bg-slate-100 text-slate-900'
                                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                )}
                            >
                                <Underline size={13} />
                            </button>
                        </div>
                    </Section>
                    <Section title={`Size · ${ann.fontSize || 16}px`}>
                        <Slider
                            min={8}
                            max={72}
                            value={ann.fontSize || 16}
                            onChange={(v) => onTextProp({ fontSize: v })}
                        />
                    </Section>
                    <Section title="Color">
                        <Swatches
                            value={ann.color}
                            onChange={(c) => onTextProp({ color: c })}
                            colors={STROKE_SWATCHES}
                        />
                        <ColorInput value={ann.color} onChange={(c) => onTextProp({ color: c })} />
                    </Section>
                </>
            )}

            {(ann.type === 'shape' || ann.type === 'draw') && (
                <>
                    <Section title="Stroke">
                        <Swatches
                            value={ann.color}
                            onChange={(c) => onUpdate({ color: c })}
                            colors={STROKE_SWATCHES}
                        />
                        <ColorInput value={ann.color} onChange={(c) => onUpdate({ color: c })} />
                    </Section>
                    {ann.type === 'shape' && (
                        <Section title="Fill">
                            <div className="flex gap-2 mb-2">
                                <button
                                    onClick={() => onUpdate({ fillColor: 'transparent' })}
                                    className={clsx(
                                        'flex-1 px-2 py-1 text-[11px] rounded-md border',
                                        (ann.fillColor || 'transparent') === 'transparent'
                                            ? 'border-slate-900 bg-slate-100 text-slate-900'
                                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                    )}
                                >
                                    None
                                </button>
                                <ColorInput
                                    value={ann.fillColor && ann.fillColor !== 'transparent' ? ann.fillColor : '#ffffff'}
                                    onChange={(c) => onUpdate({ fillColor: c })}
                                    inline
                                />
                            </div>
                        </Section>
                    )}
                    <Section title={`Stroke Width · ${ann.thickness || 2}px`}>
                        <Slider
                            min={1}
                            max={20}
                            value={ann.thickness || 2}
                            onChange={(v) => onUpdate({ thickness: v })}
                        />
                    </Section>
                </>
            )}

            {(ann.type === 'highlight' || ann.type === 'text-highlight') && (
                <>
                    {ann.type === 'text-highlight' && (
                        <Section title="Markup Style">
                            <div className="grid grid-cols-3 gap-1.5">
                                {[
                                    { id: 'highlight' as MarkupStyle, label: 'Fill', icon: Highlighter },
                                    { id: 'underline' as MarkupStyle, label: 'Under', icon: Underline },
                                    { id: 'strikethrough' as MarkupStyle, label: 'Strike', icon: Strikethrough },
                                ].map(({ id, label, icon: Icon }) => (
                                    <button
                                        key={id}
                                        onClick={() => onUpdate({ markupStyle: id })}
                                        className={clsx(
                                            'flex flex-col items-center justify-center gap-1 py-2 rounded-md border text-[10px] transition-colors',
                                            (ann.markupStyle || 'highlight') === id
                                                ? 'border-slate-900 bg-slate-100 text-slate-900'
                                                : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                                        )}
                                    >
                                        <Icon size={14} />
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </Section>
                    )}
                    <Section title="Color">
                        <Swatches
                            value={ann.color}
                            onChange={(c) => onUpdate({ color: c })}
                            colors={HIGHLIGHT_SWATCHES}
                        />
                        <ColorInput value={ann.color} onChange={(c) => onUpdate({ color: c })} />
                    </Section>
                    {ann.type === 'highlight' && (
                        <Section title={`Thickness · ${ann.thickness || 16}px`}>
                            <Slider
                                min={6}
                                max={40}
                                value={ann.thickness || 16}
                                onChange={(v) => onUpdate({ thickness: v })}
                            />
                        </Section>
                    )}
                </>
            )}

            {ann.type === 'signature' && (
                <Section title="Size">
                    <p className="text-[11px] text-slate-500 mb-2">
                        {Math.round(ann.width || 0)} × {Math.round(ann.height || 0)}px
                    </p>
                    <div className="flex gap-2">
                        <button
                            onClick={() => {
                                const w = (ann.width || 200) * 0.85;
                                const ratio = (ann.height || 60) / (ann.width || 200);
                                onUpdate({ width: w, height: w * ratio });
                            }}
                            className="flex-1 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                        >
                            Smaller
                        </button>
                        <button
                            onClick={() => {
                                const w = (ann.width || 200) * 1.18;
                                const ratio = (ann.height || 60) / (ann.width || 200);
                                onUpdate({ width: w, height: w * ratio });
                            }}
                            className="flex-1 px-2 py-1.5 text-[11px] font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                        >
                            Larger
                        </button>
                    </div>
                </Section>
            )}
        </>
    );
}

// ─────────────────────────────────────────────────────────────────────
// Atoms
// ─────────────────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div>
            <h3 className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase mb-2 font-['Satoshi']">
                {title}
            </h3>
            {children}
        </div>
    );
}

function Swatches({
    value,
    onChange,
    colors,
}: {
    value: string;
    onChange: (c: string) => void;
    colors: string[];
}) {
    return (
        <div className="flex flex-wrap gap-1.5 mb-2">
            {colors.map((c) => (
                <button
                    key={c}
                    onClick={() => onChange(c)}
                    className={clsx(
                        'w-5 h-5 rounded-full border transition-all',
                        value.toLowerCase() === c.toLowerCase()
                            ? 'ring-2 ring-slate-700 ring-offset-1 border-white'
                            : 'border-slate-200 hover:scale-110'
                    )}
                    style={{ background: c }}
                    title={c}
                />
            ))}
        </div>
    );
}

function ColorInput({
    value,
    onChange,
    inline,
}: {
    value: string;
    onChange: (c: string) => void;
    inline?: boolean;
}) {
    return (
        <div className={clsx('flex items-center gap-2', inline ? 'flex-1' : 'w-full')}>
            <input
                type="color"
                value={value && value.startsWith('#') ? value : '#000000'}
                onChange={(e) => onChange(e.target.value)}
                className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
            />
            <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="flex-1 text-[11px] font-mono border border-slate-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-slate-200 focus:border-slate-900"
            />
        </div>
    );
}

function Slider({
    min,
    max,
    value,
    onChange,
}: {
    min: number;
    max: number;
    value: number;
    onChange: (v: number) => void;
}) {
    return (
        <input
            type="range"
            min={min}
            max={max}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-full accent-slate-900"
        />
    );
}
