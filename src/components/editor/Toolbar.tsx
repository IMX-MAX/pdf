import React from 'react';
import { useEditorStore, ToolType } from '@/store/editorStore';
import {
    MousePointer2,
    Hand,
    Undo2,
    Redo2,
    Eraser,
    Square,
    Type,
    Highlighter,
    Pen,
    MessageSquarePlus,
    Sparkles,
    PenLine,
    Image as ImageIcon,
} from 'lucide-react';
import clsx from 'clsx';

interface ToolDef {
    id: ToolType;
    icon: any;
    label: string;
    shortcut: string;
}

const TOOLS: ToolDef[] = [
    { id: 'select', icon: MousePointer2, label: 'Select', shortcut: 'V' },
    { id: 'pan', icon: Hand, label: 'Pan', shortcut: 'H' },
];

const ANNOTATION_TOOLS: ToolDef[] = [
    { id: 'type', icon: Type, label: 'Text', shortcut: 'T' },
    { id: 'highlight', icon: Highlighter, label: 'Highlight', shortcut: 'L' },
    { id: 'draw', icon: Pen, label: 'Draw', shortcut: 'D' },
    { id: 'shape', icon: Square, label: 'Shape', shortcut: 'S' },
    { id: 'comment', icon: MessageSquarePlus, label: 'Comment', shortcut: 'C' },
    { id: 'signature', icon: PenLine, label: 'Signature', shortcut: 'G' },
    { id: 'image', icon: ImageIcon, label: 'Image', shortcut: 'I' },
    { id: 'eraser', icon: Eraser, label: 'Eraser', shortcut: 'E' },
];

export default function Toolbar() {
    const {
        activeTool,
        setActiveTool,
        undo,
        redo,
        pastAnnotations,
        futureAnnotations,
        setSignatureModalOpen,
        setStampDataUrl,
    } = useEditorStore();

    const imageInputRef = React.useRef<HTMLInputElement>(null);

    const onSelectTool = (id: ToolType) => {
        setActiveTool(id);
        // Read latest values so keyboard-shortcut closures never go stale.
        const state = useEditorStore.getState();
        if (id === 'signature' && !state.signatureDataUrl) {
            setSignatureModalOpen(true);
        }
        if (id === 'image' && !state.stampDataUrl) {
            imageInputRef.current?.click();
        }
    };

    const onImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') setStampDataUrl(reader.result);
        };
        reader.readAsDataURL(file);
    };

    React.useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement;
            if (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;

            // Undo / Redo
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) {
                    if (futureAnnotations.length > 0) redo();
                } else if (pastAnnotations.length > 0) undo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                if (futureAnnotations.length > 0) redo();
                return;
            }

            // Tool shortcuts (single key, no modifier)
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const map: Record<string, ToolType> = {
                v: 'select',
                h: 'pan',
                t: 'type',
                l: 'highlight',
                d: 'draw',
                s: 'shape',
                c: 'comment',
                g: 'signature',
                i: 'image',
                e: 'eraser',
            };
            const key = e.key.toLowerCase();
            if (map[key]) {
                e.preventDefault();
                onSelectTool(map[key]);
            }
        };

        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [undo, redo, pastAnnotations.length, futureAnnotations.length, setActiveTool]);

    return (
        <div className="h-12 bg-white border-b border-slate-200 px-3 flex items-center justify-between z-30 shrink-0">
            <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={onImageFile}
            />
            {/* LEFT: navigation tools */}
            <div className="flex items-center gap-0.5">
                <button
                    onClick={undo}
                    disabled={pastAnnotations.length === 0}
                    className={clsx(
                        'p-2 rounded-md transition-colors',
                        pastAnnotations.length === 0
                            ? 'text-slate-300 cursor-not-allowed'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    )}
                    title="Undo (Ctrl+Z)"
                >
                    <Undo2 size={16} />
                </button>
                <button
                    onClick={redo}
                    disabled={futureAnnotations.length === 0}
                    className={clsx(
                        'p-2 rounded-md transition-colors',
                        futureAnnotations.length === 0
                            ? 'text-slate-300 cursor-not-allowed'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    )}
                    title="Redo (Ctrl+Shift+Z)"
                >
                    <Redo2 size={16} />
                </button>

                <Divider />

                {TOOLS.map((t) => (
                    <ToolButton
                        key={t.id}
                        tool={t}
                        active={activeTool === t.id}
                        onClick={() => onSelectTool(t.id)}
                    />
                ))}
            </div>

            {/* CENTER: annotation tools (the main ribbon) */}
            <div className="flex items-center gap-0.5 bg-slate-50 rounded-lg px-1.5 py-1 border border-slate-200/60">
                {ANNOTATION_TOOLS.map((t, i) => (
                    <React.Fragment key={t.id}>
                        {i > 0 && i % 5 === 0 && <Divider light />}
                        <ToolButton
                            tool={t}
                            active={activeTool === t.id}
                            onClick={() => onSelectTool(t.id)}
                            showLabel
                        />
                    </React.Fragment>
                ))}
            </div>

            {/* RIGHT: AI / extras */}
            <div className="flex items-center gap-0.5">
                <button
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-purple-600 hover:bg-purple-50 transition-colors"
                    title="AI Tools"
                >
                    <Sparkles size={15} />
                    <span className="text-[12px] font-medium hidden md:inline">AI</span>
                </button>
            </div>
        </div>
    );
}

function ToolButton({
    tool,
    active,
    onClick,
    showLabel,
}: {
    tool: ToolDef;
    active: boolean;
    onClick: () => void;
    showLabel?: boolean;
}) {
    const Icon = tool.icon;
    return (
        <button
            onClick={onClick}
            className={clsx(
                'group relative inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md transition-colors',
                active
                    ? 'bg-white shadow-sm text-slate-900 ring-1 ring-slate-200'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
            )}
            title={`${tool.label} (${tool.shortcut})`}
        >
            <Icon size={15} />
            {showLabel && (
                <span className="text-[12px] font-medium hidden md:inline font-['Satoshi']">{tool.label}</span>
            )}
        </button>
    );
}

function Divider({ light }: { light?: boolean }) {
    return <div className={clsx('w-px h-5 mx-1', light ? 'bg-slate-200/70' : 'bg-slate-200')} />;
}
