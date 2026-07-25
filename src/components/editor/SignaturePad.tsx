import React, { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '@/store/editorStore';
import { Pen, Type as TypeIcon, Upload, X, Eraser } from 'lucide-react';
import clsx from 'clsx';

type Tab = 'draw' | 'type' | 'upload';

const SIG_FONTS = [
    { label: 'Script', value: '"Segoe Script", "Brush Script MT", cursive' },
    { label: 'Italic', value: 'Georgia, "Times New Roman", serif' },
    { label: 'Sans', value: '"Satoshi", system-ui, sans-serif' },
];

const INK_COLORS = ['#0F172A', '#1D4ED8', '#9F1239'];

export default function SignaturePad() {
    const {
        signatureModalOpen,
        setSignatureModalOpen,
        setSignatureDataUrl,
        setActiveTool,
    } = useEditorStore();

    const [tab, setTab] = useState<Tab>('draw');
    const [typedName, setTypedName] = useState('');
    const [typedFont, setTypedFont] = useState(SIG_FONTS[0].value);
    const [ink, setIink] = useState(INK_COLORS[0]);

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawing = useRef(false);
    const lastPos = useRef<{ x: number; y: number } | null>(null);
    const hasInkRef = useRef(false);
    const [hasInk, setHasInk] = useState(false);

    const PAD_WIDTH = 520;
    const PAD_HEIGHT = 200;

    const resetPad = () => {
        const c = canvasRef.current;
        if (!c) return;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, c.width, c.height);
        hasInkRef.current = false;
        setHasInk(false);
    };

    useEffect(() => {
        if (signatureModalOpen) {
            setTimeout(() => resetPad(), 0);
        }
    }, [signatureModalOpen, tab]);

    const pointerToCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const c = canvasRef.current!;
        const r = c.getBoundingClientRect();
        const scaleX = c.width / r.width;
        const scaleY = c.height / r.height;
        return {
            x: (e.clientX - r.left) * scaleX,
            y: (e.clientY - r.top) * scaleY,
            scale: (scaleX + scaleY) / 2,
        };
    };

    const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const c = canvasRef.current;
        if (!c) return;
        c.setPointerCapture(e.pointerId);
        drawing.current = true;
        const p = pointerToCanvas(e);
        lastPos.current = { x: p.x, y: p.y };
    };

    const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!drawing.current) return;
        const c = canvasRef.current;
        if (!c) return;
        const ctx = c.getContext('2d');
        if (!ctx || !lastPos.current) return;
        const p = pointerToCanvas(e);
        const pressure = e.pressure ? Math.max(0.4, e.pressure) : 1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.2 * pressure * p.scale;
        ctx.beginPath();
        ctx.moveTo(lastPos.current.x, lastPos.current.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        lastPos.current = { x: p.x, y: p.y };
        hasInkRef.current = true;
        setHasInk(true);
    };

    const endDraw = () => {
        drawing.current = false;
        lastPos.current = null;
    };

    const tightCrop = (canvas: HTMLCanvasElement): HTMLCanvasElement => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return canvas;
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let minX = canvas.width, minY = canvas.height, maxX = 0, maxY = 0;
        let found = false;
        for (let y = 0; y < canvas.height; y++) {
            for (let x = 0; x < canvas.width; x++) {
                const i = (y * canvas.width + x) * 4 + 3;
                if (data[i] > 8) {
                    if (x < minX) minX = x;
                    if (y < minY) minY = y;
                    if (x > maxX) maxX = x;
                    if (y > maxY) maxY = y;
                    found = true;
                }
            }
        }
        if (!found) return canvas;
        const pad = 6;
        minX = Math.max(0, minX - pad);
        minY = Math.max(0, minY - pad);
        maxX = Math.min(canvas.width - 1, maxX + pad);
        maxY = Math.min(canvas.height - 1, maxY + pad);
        const w = Math.max(1, maxX - minX);
        const h = Math.max(1, maxY - minY);
        const cropped = document.createElement('canvas');
        cropped.width = w;
        cropped.height = h;
        const cctx = cropped.getContext('2d');
        if (!cctx) return canvas;
        cctx.drawImage(canvas, minX, minY, w, h, 0, 0, w, h);
        return cropped;
    };

    const handleApply = async () => {
        let dataUrl: string | null = null;

        if (tab === 'draw') {
            if (!hasInkRef.current) return;
            const c = canvasRef.current;
            if (!c) return;
            dataUrl = tightCrop(c).toDataURL('image/png');
        } else if (tab === 'type') {
            if (!typedName.trim()) return;
            const off = document.createElement('canvas');
            off.width = 1024;
            off.height = 256;
            const ctx = off.getContext('2d');
            if (!ctx) return;
            ctx.fillStyle = ink;
            ctx.font = `60px ${typedFont}`;
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            ctx.fillText(typedName, off.width / 2, off.height / 2);
            dataUrl = tightCrop(off).toDataURL('image/png');
        } else if (tab === 'upload') {
            const inp = document.getElementById('sig-file-input') as HTMLInputElement | null;
            if (!inp || !inp.files || !inp.files[0]) return;
            const file = inp.files[0];
            dataUrl = await new Promise<string>((res) => {
                const reader = new FileReader();
                reader.onload = () => res(String(reader.result));
                reader.readAsDataURL(file);
            });
        }

        if (!dataUrl) return;
        setSignatureDataUrl(dataUrl);
        setSignatureModalOpen(false);
        setActiveTool('signature');
    };

    if (!signatureModalOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) setSignatureModalOpen(false);
            }}
        >
            <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900">Create your signature</h3>
                    <button
                        onClick={() => setSignatureModalOpen(false)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                    >
                        <X size={16} />
                    </button>
                </div>

                <div className="flex items-center gap-1 px-4 pt-3">
                    <TabBtn label="Draw" icon={Pen} active={tab === 'draw'} onClick={() => setTab('draw')} />
                    <TabBtn label="Type" icon={TypeIcon} active={tab === 'type'} onClick={() => setTab('type')} />
                    <TabBtn label="Upload" icon={Upload} active={tab === 'upload'} onClick={() => setTab('upload')} />
                </div>

                <div className="p-5">
                    {tab === 'draw' && (
                        <div>
                            <div className="border border-slate-200 rounded-lg overflow-hidden bg-white relative">
                                <canvas
                                    ref={canvasRef}
                                    width={PAD_WIDTH}
                                    height={PAD_HEIGHT}
                                    className="block w-full touch-none cursor-crosshair"
                                    style={{ maxWidth: '100%', height: PAD_HEIGHT }}
                                    onPointerDown={startDraw}
                                    onPointerMove={moveDraw}
                                    onPointerUp={endDraw}
                                    onPointerCancel={endDraw}
                                />
                                <div className="absolute left-0 right-0 bottom-3 flex justify-center pointer-events-none">
                                    <div className="text-[10px] text-slate-300 tracking-widest uppercase">Sign here</div>
                                </div>
                            </div>
                            <div className="flex items-center justify-between mt-3">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] uppercase tracking-wide text-slate-400">Ink</span>
                                    {INK_COLORS.map((c) => (
                                        <button
                                            key={c}
                                            onClick={() => setIink(c)}
                                            className={clsx(
                                                'w-5 h-5 rounded-full border transition-all',
                                                ink === c
                                                    ? 'ring-2 ring-slate-700 ring-offset-1 border-white'
                                                    : 'border-slate-200 hover:scale-110'
                                            )}
                                            style={{ background: c }}
                                        />
                                    ))}
                                </div>
                                <button
                                    onClick={resetPad}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 rounded-md"
                                >
                                    <Eraser size={12} /> Clear
                                </button>
                            </div>
                        </div>
                    )}

                    {tab === 'type' && (
                        <div>
                            <input
                                value={typedName}
                                onChange={(e) => setTypedName(e.target.value)}
                                placeholder="Type your name"
                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-200 focus:border-slate-900"
                            />
                            <div
                                className="mt-3 h-32 flex items-center justify-center border border-dashed border-slate-200 rounded-lg bg-slate-50/60"
                                style={{ color: ink, fontFamily: typedFont, fontSize: 44 }}
                            >
                                {typedName || <span className="text-slate-300 text-base">Preview</span>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-3">
                                {SIG_FONTS.map((f) => (
                                    <button
                                        key={f.label}
                                        onClick={() => setTypedFont(f.value)}
                                        className={clsx(
                                            'px-2.5 py-1 text-[11px] rounded-md border',
                                            typedFont === f.value
                                                ? 'border-slate-900 bg-slate-100 text-slate-900'
                                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                        )}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                                <div className="flex items-center gap-1.5 ml-auto">
                                    {INK_COLORS.map((c) => (
                                        <button
                                            key={c}
                                            onClick={() => setIink(c)}
                                            className={clsx(
                                                'w-5 h-5 rounded-full border transition-all',
                                                ink === c
                                                    ? 'ring-2 ring-slate-700 ring-offset-1 border-white'
                                                    : 'border-slate-200 hover:scale-110'
                                            )}
                                            style={{ background: c }}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {tab === 'upload' && (
                        <div>
                            <label
                                htmlFor="sig-file-input"
                                className="flex flex-col items-center justify-center gap-2 h-40 border-2 border-dashed border-slate-200 hover:border-slate-400 rounded-lg cursor-pointer text-slate-500 hover:text-slate-700"
                            >
                                <Upload size={20} />
                                <span className="text-sm">Click to upload PNG / JPG</span>
                                <span className="text-[11px] text-slate-400">A transparent PNG works best</span>
                            </label>
                            <input
                                id="sig-file-input"
                                type="file"
                                accept="image/png,image/jpeg"
                                className="hidden"
                            />
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/60">
                    <button
                        onClick={() => setSignatureModalOpen(false)}
                        className="px-3 py-1.5 text-[12px] text-slate-600 hover:bg-slate-200/60 rounded-md"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleApply}
                        className="px-4 py-1.5 text-[12px] font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                    >
                        Apply signature
                    </button>
                </div>
            </div>
        </div>
    );
}

function TabBtn({
    label,
    icon: Icon,
    active,
    onClick,
}: {
    label: string;
    icon: any;
    active: boolean;
    onClick: () => void;
}) {
    return (
        <button
            onClick={onClick}
            className={clsx(
                'inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors',
                active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
            )}
        >
            <Icon size={13} />
            {label}
        </button>
    );
}
