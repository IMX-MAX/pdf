import { PDFDocument, rgb, StandardFonts, degrees, LineCapStyle } from 'pdf-lib';
import { Annotation } from '@/store/editorStore';

export const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

const hexToRgb = (hex: string) => {
    if (!hex || !hex.startsWith('#')) return rgb(0, 0, 0);
    let h = hex.slice(1);
    if (h.length === 3) {
        h = h
            .split('')
            .map((c) => c + c)
            .join('');
    }
    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;
    return rgb(r, g, b);
};

const fontCategoryFor = (family?: string): 'sans-serif' | 'serif' | 'monospace' => {
    if (!family) return 'sans-serif';
    const f = family.toLowerCase();
    if (f.includes('mono') || f.includes('courier')) return 'monospace';
    if (f.includes('serif') && !f.includes('sans')) return 'serif';
    return 'sans-serif';
};

const dataUrlToUint8 = (dataUrl: string): { bytes: Uint8Array; mime: string } => {
    const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
    if (!match) return { bytes: new Uint8Array(), mime: '' };
    const mime = match[1];
    const bin = atob(match[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, mime };
};

// Build an SVG path string that mirrors the on-screen quadratic-curve smoothing
// used by PdfCanvas.tsx (drawSmoothPath). Using a single smooth path keeps
// freehand strokes round and continuous on export instead of being rasterised
// into a chain of separate line segments (which is what produced the blocky
// look reported by users).
const buildSmoothSvgPath = (points: { x: number; y: number }[]): string => {
    if (points.length === 0) return '';
    if (points.length === 1) {
        const p = points[0];
        return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
    }
    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
        const cx = (points[i].x + points[i + 1].x) / 2;
        const cy = (points[i].y + points[i + 1].y) / 2;
        path += ` Q ${points[i].x} ${points[i].y} ${cx} ${cy}`;
    }
    const last = points[points.length - 1];
    path += ` L ${last.x} ${last.y}`;
    return path;
};

export const downloadPdfWithEdits = async (
    originalBlob: Blob,
    filename: string,
    annotations: Annotation[]
) => {
    try {
        const arrayBuffer = await originalBlob.arrayBuffer();
        const pdfDoc = await PDFDocument.load(arrayBuffer);
        const pages = pdfDoc.getPages();

        const fonts = {
            'sans-serif': {
                normal: await pdfDoc.embedFont(StandardFonts.Helvetica),
                bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
                italic: await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
                boldItalic: await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
            },
            serif: {
                normal: await pdfDoc.embedFont(StandardFonts.TimesRoman),
                bold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
                italic: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
                boldItalic: await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
            },
            monospace: {
                normal: await pdfDoc.embedFont(StandardFonts.Courier),
                bold: await pdfDoc.embedFont(StandardFonts.CourierBold),
                italic: await pdfDoc.embedFont(StandardFonts.CourierOblique),
                boldItalic: await pdfDoc.embedFont(StandardFonts.CourierBoldOblique),
            },
        };

        // pdf-lib: y origin is bottom-left. Our overlay coords are top-left in CSS pixels at scale=1.
        // We assume 1 css px ≈ 1 pdf point (this matches getViewport({scale:1})).

        for (const ann of annotations) {
            const pageIndex = ann.pageIndex - 1;
            if (pageIndex < 0 || pageIndex >= pages.length) continue;

            const page = pages[pageIndex];
            const { height } = page.getSize();
            const color = ann.color && ann.color !== 'transparent' ? hexToRgb(ann.color) : rgb(0, 0, 0);

            // ── TEXT ──────────────────────────────────────────────
            if (ann.type === 'text' && ann.text && ann.x !== undefined && ann.y !== undefined) {
                const textSize = ann.fontSize || 16;
                const cat = fontCategoryFor(ann.fontFamily);
                let pdfFont = fonts[cat].normal;
                if (ann.isBold && ann.isItalic) pdfFont = fonts[cat].boldItalic;
                else if (ann.isBold) pdfFont = fonts[cat].bold;
                else if (ann.isItalic) pdfFont = fonts[cat].italic;

                const xCanvas = ann.x;
                const yCanvas = ann.y;
                const baseY = height - yCanvas - textSize * 0.9;

                // Render each line so newlines are preserved
                const lines = ann.text.split(/\r?\n/);
                lines.forEach((line, i) => {
                    page.drawText(line, {
                        x: xCanvas + 8, // align with the 8px left padding of the editable div
                        y: baseY - i * textSize * 1.4,
                        size: textSize,
                        color,
                        font: pdfFont,
                    });
                    if (ann.isUnderline) {
                        const w = pdfFont.widthOfTextAtSize(line, textSize);
                        page.drawLine({
                            start: { x: xCanvas + 8, y: baseY - i * textSize * 1.4 - 2 },
                            end: { x: xCanvas + 8 + w, y: baseY - i * textSize * 1.4 - 2 },
                            thickness: Math.max(1, textSize * 0.05),
                            color,
                        });
                    }
                });
            }

            // ── COMMENT (sticky pin) ──────────────────────────────
            else if (ann.type === 'comment' && ann.x !== undefined && ann.y !== undefined) {
                const cx = ann.x;
                const cy = height - ann.y;
                page.drawCircle({
                    x: cx,
                    y: cy,
                    size: 12,
                    color: rgb(0.882, 0.114, 0.282),
                });
                if (ann.text) {
                    const sansFont = fonts['sans-serif'].normal;
                    page.drawText(ann.text, {
                        x: cx + 18,
                        y: cy - 4,
                        size: 10,
                        font: sansFont,
                        color: rgb(0.05, 0.09, 0.15),
                    });
                }
            }

            // ── DRAW (freehand) ───────────────────────────────────
            else if (ann.type === 'draw' && ann.points && ann.points.length > 1) {
                const opacity = ann.opacity ?? 1;
                // pdf-lib's drawSvgPath defaults to (x=0, y=page.height) so the
                // SVG path's (0,0) maps to the visual top-left of the page – the
                // same origin our overlay uses, so canvas coordinates work as-is.
                page.drawSvgPath(buildSmoothSvgPath(ann.points), {
                    borderColor: color,
                    borderWidth: ann.thickness || 2,
                    borderOpacity: opacity,
                    borderLineCap: LineCapStyle.Round,
                });
            }

            // ── HIGHLIGHT (freehand marker) ───────────────────────
            else if (ann.type === 'highlight' && ann.points && ann.points.length > 1) {
                page.drawSvgPath(buildSmoothSvgPath(ann.points), {
                    borderColor: color,
                    borderWidth: ann.thickness || 16,
                    borderOpacity: 0.4,
                    borderLineCap: LineCapStyle.Round,
                });
            }

            // ── TEXT-HIGHLIGHT / UNDERLINE / STRIKETHROUGH ────────
            else if (ann.type === 'text-highlight' && ann.rects) {
                const style = ann.markupStyle || 'highlight';
                ann.rects.forEach((r) => {
                    if (style === 'highlight') {
                        page.drawRectangle({
                            x: r.x,
                            y: height - r.y - r.h,
                            width: r.w,
                            height: r.h,
                            color,
                            opacity: 0.4,
                        });
                    } else if (style === 'underline') {
                        page.drawLine({
                            start: { x: r.x, y: height - r.y - r.h + 1 },
                            end: { x: r.x + r.w, y: height - r.y - r.h + 1 },
                            thickness: 1.5,
                            color,
                        });
                    } else if (style === 'strikethrough') {
                        page.drawLine({
                            start: { x: r.x, y: height - r.y - r.h / 2 },
                            end: { x: r.x + r.w, y: height - r.y - r.h / 2 },
                            thickness: 1.5,
                            color,
                        });
                    }
                });
            }

            // ── SHAPES ────────────────────────────────────────────
            else if (
                ann.type === 'shape' &&
                ann.x !== undefined &&
                ann.y !== undefined &&
                ann.width !== undefined &&
                ann.height !== undefined
            ) {
                const x0 = ann.width < 0 ? ann.x + ann.width : ann.x;
                const y0Canvas = ann.height < 0 ? ann.y + ann.height : ann.y;
                const w = Math.abs(ann.width);
                const h = Math.abs(ann.height);
                const fill =
                    ann.fillColor && ann.fillColor !== 'transparent'
                        ? hexToRgb(ann.fillColor)
                        : undefined;
                const borderWidth = ann.thickness || 2;

                if (ann.shapeType === 'rectangle') {
                    page.drawRectangle({
                        x: x0,
                        y: height - y0Canvas - h,
                        width: w,
                        height: h,
                        borderColor: ann.color === 'transparent' ? undefined : color,
                        borderWidth: ann.color === 'transparent' ? 0 : borderWidth,
                        color: fill,
                    });
                } else if (ann.shapeType === 'circle') {
                    page.drawEllipse({
                        x: x0 + w / 2,
                        y: height - y0Canvas - h / 2,
                        xScale: w / 2,
                        yScale: h / 2,
                        borderColor: color,
                        borderWidth,
                        color: fill,
                    });
                } else if (ann.shapeType === 'line') {
                    page.drawLine({
                        start: { x: ann.x, y: height - ann.y },
                        end: { x: ann.x + ann.width, y: height - (ann.y + ann.height) },
                        thickness: borderWidth,
                        color,
                    });
                } else if (ann.shapeType === 'arrow') {
                    const sx = ann.x;
                    const sy = height - ann.y;
                    const ex = ann.x + ann.width;
                    const ey = height - (ann.y + ann.height);
                    page.drawLine({
                        start: { x: sx, y: sy },
                        end: { x: ex, y: ey },
                        thickness: borderWidth,
                        color,
                    });
                    const angle = Math.atan2(ey - sy, ex - sx);
                    const arrowSize = Math.max(8, borderWidth * 4);
                    page.drawLine({
                        start: { x: ex, y: ey },
                        end: {
                            x: ex - arrowSize * Math.cos(angle - Math.PI / 6),
                            y: ey - arrowSize * Math.sin(angle - Math.PI / 6),
                        },
                        thickness: borderWidth,
                        color,
                    });
                    page.drawLine({
                        start: { x: ex, y: ey },
                        end: {
                            x: ex - arrowSize * Math.cos(angle + Math.PI / 6),
                            y: ey - arrowSize * Math.sin(angle + Math.PI / 6),
                        },
                        thickness: borderWidth,
                        color,
                    });
                }
            }

            // ── SIGNATURE (image) ─────────────────────────────────
            else if (
                ann.type === 'signature' &&
                ann.imageDataUrl &&
                ann.x !== undefined &&
                ann.y !== undefined
            ) {
                const { bytes, mime } = dataUrlToUint8(ann.imageDataUrl);
                if (!bytes.length) continue;
                const img = mime.includes('png')
                    ? await pdfDoc.embedPng(bytes)
                    : await pdfDoc.embedJpg(bytes);
                const w = ann.width || 200;
                const h = ann.height || (img.height / img.width) * w;
                page.drawImage(img, {
                    x: ann.x,
                    y: height - ann.y - h,
                    width: w,
                    height: h,
                    rotate: degrees(0),
                });
            }
        }

        const pdfBytes = await pdfDoc.save();
        const modifiedBlob = new Blob([pdfBytes as BlobPart], { type: 'application/pdf' });
        downloadBlob(modifiedBlob, filename.replace('.pdf', '_edited.pdf'));
    } catch (e) {
        console.error('Failed to apply edits to PDF', e);
        alert('Failed to compile edited PDF.');
    }
};
