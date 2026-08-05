import {
    PDFDocument,
    PDFPage,
    rgb,
    StandardFonts,
    degrees,
    LineCapStyle,
    BlendMode,
} from 'pdf-lib';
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

// ─────────────────────────────────────────────────────────────────────
// Coordinate transforms
//
// Annotations are stored in "viewport space": top-left origin, y-down,
// scale=1 CSS pixels of the page *as displayed* (i.e. after the page's
// intrinsic /Rotate plus any rotation the user applied in the editor).
// pdf-lib draws in PDF user space: bottom-left origin, y-up, unrotated.
// ─────────────────────────────────────────────────────────────────────

interface PageSpace {
    /** viewport point -> PDF user-space point */
    toPdf: (vx: number, vy: number) => { x: number; y: number };
    /** CCW rotation (deg) to apply to text/images so they read upright on screen */
    rotation: number;
    /** PDF user-space page size */
    pageWidth: number;
    pageHeight: number;
}

const makePageSpace = (page: PDFPage, displayRotation: number): PageSpace => {
    const { width: w, height: h } = page.getSize();
    const r = ((displayRotation % 360) + 360) % 360;
    let toPdf: PageSpace['toPdf'];
    switch (r) {
        case 90:
            toPdf = (vx, vy) => ({ x: vy, y: vx });
            break;
        case 180:
            toPdf = (vx, vy) => ({ x: w - vx, y: vy });
            break;
        case 270:
            toPdf = (vx, vy) => ({ x: w - vy, y: h - vx });
            break;
        default:
            toPdf = (vx, vy) => ({ x: vx, y: h - vy });
            break;
    }
    return { toPdf, rotation: r, pageWidth: w, pageHeight: h };
};

/** Transform a viewport-space rect into a pdf-lib rect (x/y = bottom-left corner). */
const rectToPdf = (
    space: PageSpace,
    vx: number,
    vy: number,
    vw: number,
    vh: number
) => {
    const c1 = space.toPdf(vx, vy);
    const c2 = space.toPdf(vx + vw, vy + vh);
    return {
        x: Math.min(c1.x, c2.x),
        y: Math.min(c1.y, c2.y),
        width: Math.abs(c2.x - c1.x),
        height: Math.abs(c2.y - c1.y),
    };
};

// Build an SVG path string mirroring the on-screen quadratic-curve smoothing
// used by PdfCanvas.tsx (drawSmoothPath). Points are mapped through the page
// transform so strokes land exactly where they appear on screen, including on
// rotated pages. The path is expressed in SVG space anchored at the page's
// top-left (drawSvgPath at x:0, y:pageHeight maps SVG (sx,sy) -> user
// (sx, pageHeight - sy)).
const buildSmoothSvgPath = (
    points: { x: number; y: number }[],
    space: PageSpace
): string => {
    const toSvg = (p: { x: number; y: number }) => {
        const u = space.toPdf(p.x, p.y);
        return { x: u.x, y: space.pageHeight - u.y };
    };
    const pts = points.map(toSvg);
    if (pts.length === 0) return '';
    if (pts.length === 1) {
        const p = pts[0];
        return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
    }
    let path = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
        const cx = (pts[i].x + pts[i + 1].x) / 2;
        const cy = (pts[i].y + pts[i + 1].y) / 2;
        path += ` Q ${pts[i].x} ${pts[i].y} ${cx} ${cy}`;
    }
    const last = pts[pts.length - 1];
    path += ` L ${last.x} ${last.y}`;
    return path;
};

export const downloadPdfWithEdits = async (
    originalBlob: Blob,
    filename: string,
    annotations: Annotation[],
    pageRotations: Record<number, number> = {}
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

        // Compute the display rotation of every page (intrinsic /Rotate plus
        // user rotation from the editor) and bake the user delta into the page
        // so the exported file opens in the same orientation as the editor.
        const pageSpaces: PageSpace[] = pages.map((page, i) => {
            const intrinsic = ((page.getRotation().angle % 360) + 360) % 360;
            const delta = ((pageRotations[i + 1] || 0) % 360 + 360) % 360;
            const display = (intrinsic + delta) % 360;
            if (delta !== 0) page.setRotation(degrees(display));
            return makePageSpace(page, display);
        });

        for (const ann of annotations) {
            const pageIndex = ann.pageIndex - 1;
            if (pageIndex < 0 || pageIndex >= pages.length) continue;

            const page = pages[pageIndex];
            const space = pageSpaces[pageIndex];
            const textRotation = degrees(space.rotation);
            const color = ann.color && ann.color !== 'transparent' ? hexToRgb(ann.color) : rgb(0, 0, 0);

            // ── TEXT ──────────────────────────────────────────────
            if (ann.type === 'text' && ann.text && ann.x !== undefined && ann.y !== undefined) {
                const textSize = ann.fontSize || 16;
                const cat = fontCategoryFor(ann.fontFamily);
                let pdfFont = fonts[cat].normal;
                if (ann.isBold && ann.isItalic) pdfFont = fonts[cat].boldItalic;
                else if (ann.isBold) pdfFont = fonts[cat].bold;
                else if (ann.isItalic) pdfFont = fonts[cat].italic;

                // The editable div has 4px top / 8px left padding and 1.4 line
                // height; the first baseline sits ~1.05em below the line-box top.
                const lineHeight = textSize * 1.4;
                const lines = ann.text.split(/\r?\n/);
                lines.forEach((line, i) => {
                    const baselineV = (ann.y || 0) + 4 + textSize * 1.05 + i * lineHeight;
                    const anchor = space.toPdf((ann.x || 0) + 8, baselineV);
                    page.drawText(line, {
                        x: anchor.x,
                        y: anchor.y,
                        size: textSize,
                        color,
                        font: pdfFont,
                        rotate: textRotation,
                    });
                    if (ann.isUnderline && line.length > 0) {
                        const w = pdfFont.widthOfTextAtSize(line, textSize);
                        const startU = space.toPdf((ann.x || 0) + 8, baselineV + 2);
                        const endU = space.toPdf((ann.x || 0) + 8 + w, baselineV + 2);
                        page.drawLine({
                            start: startU,
                            end: endU,
                            thickness: Math.max(1, textSize * 0.05),
                            color,
                        });
                    }
                });
            }

            // ── COMMENT (sticky pin) ──────────────────────────────
            else if (ann.type === 'comment' && ann.x !== undefined && ann.y !== undefined) {
                const center = space.toPdf(ann.x, ann.y);
                page.drawCircle({
                    x: center.x,
                    y: center.y,
                    size: 12,
                    color: rgb(0.882, 0.114, 0.282),
                });
                if (ann.text) {
                    const anchor = space.toPdf(ann.x + 18, ann.y + 4);
                    page.drawText(ann.text, {
                        x: anchor.x,
                        y: anchor.y,
                        size: 10,
                        font: fonts['sans-serif'].normal,
                        color: rgb(0.05, 0.09, 0.15),
                        rotate: textRotation,
                    });
                }
            }

            // ── CARET (insert mark) ───────────────────────────────
            else if (ann.type === 'caret' && ann.x !== undefined && ann.y !== undefined) {
                const h = ann.height || 14;
                const top = space.toPdf(ann.x, ann.y);
                const bottom = space.toPdf(ann.x, ann.y + h);
                const left = space.toPdf(ann.x - 5, ann.y + h + 7);
                const right = space.toPdf(ann.x + 5, ann.y + h + 7);
                page.drawLine({
                    start: top,
                    end: bottom,
                    thickness: 1.5,
                    color,
                    lineCap: LineCapStyle.Round,
                });
                page.drawLine({
                    start: left,
                    end: bottom,
                    thickness: 1.5,
                    color,
                    lineCap: LineCapStyle.Round,
                });
                page.drawLine({
                    start: right,
                    end: bottom,
                    thickness: 1.5,
                    color,
                    lineCap: LineCapStyle.Round,
                });
            }

            // ── DRAW (freehand pen) ───────────────────────────────
            else if (ann.type === 'draw' && ann.points && ann.points.length > 0) {
                const opacity = ann.opacity ?? 1;
                const thickness = ann.thickness || 2;
                if (ann.points.length === 1) {
                    // A tap leaves a dot on screen – export it as a filled circle.
                    const p = space.toPdf(ann.points[0].x, ann.points[0].y);
                    page.drawCircle({
                        x: p.x,
                        y: p.y,
                        size: Math.max(0.5, thickness / 2),
                        color,
                        opacity,
                    });
                } else {
                    // drawSvgPath maps SVG y-down coords from its (x, y) anchor,
                    // so anchor at the page's visual top-left: (0, pageHeight).
                    page.drawSvgPath(buildSmoothSvgPath(ann.points, space), {
                        x: 0,
                        y: space.pageHeight,
                        borderColor: color,
                        borderWidth: thickness,
                        borderOpacity: opacity,
                        borderLineCap: LineCapStyle.Round,
                    });
                }
            }

            // ── HIGHLIGHT (freehand marker) ───────────────────────
            else if (ann.type === 'highlight' && ann.points && ann.points.length > 0) {
                const thickness = ann.thickness || 16;
                if (ann.points.length === 1) {
                    const p = space.toPdf(ann.points[0].x, ann.points[0].y);
                    page.drawCircle({
                        x: p.x,
                        y: p.y,
                        size: Math.max(0.5, thickness / 2),
                        color,
                        opacity: 0.4,
                        blendMode: BlendMode.Multiply,
                    });
                } else {
                    page.drawSvgPath(buildSmoothSvgPath(ann.points, space), {
                        x: 0,
                        y: space.pageHeight,
                        borderColor: color,
                        borderWidth: thickness,
                        borderOpacity: 0.4,
                        borderLineCap: LineCapStyle.Round,
                        blendMode: BlendMode.Multiply,
                    });
                }
            }

            // ── TEXT-HIGHLIGHT / UNDERLINE / STRIKETHROUGH ────────
            else if (ann.type === 'text-highlight' && ann.rects) {
                const style = ann.markupStyle || 'highlight';
                ann.rects.forEach((r) => {
                    if (style === 'highlight') {
                        // Multiply blend keeps the text legible underneath,
                        // matching the on-screen canvas compositing.
                        page.drawRectangle({
                            ...rectToPdf(space, r.x, r.y, r.w, r.h),
                            color,
                            opacity: 0.45,
                            blendMode: BlendMode.Multiply,
                        });
                    } else if (style === 'underline') {
                        const yV = r.y + r.h - 1;
                        page.drawLine({
                            start: space.toPdf(r.x, yV),
                            end: space.toPdf(r.x + r.w, yV),
                            thickness: 1.5,
                            color,
                        });
                    } else if (style === 'strikethrough') {
                        const yV = r.y + r.h / 2;
                        page.drawLine({
                            start: space.toPdf(r.x, yV),
                            end: space.toPdf(r.x + r.w, yV),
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
                const fill =
                    ann.fillColor && ann.fillColor !== 'transparent'
                        ? hexToRgb(ann.fillColor)
                        : undefined;
                const hasStroke = ann.color !== 'transparent';
                const borderWidth = ann.thickness || 2;

                if (ann.shapeType === 'rectangle') {
                    page.drawRectangle({
                        ...rectToPdf(space, ann.x, ann.y, ann.width, ann.height),
                        borderColor: hasStroke ? color : undefined,
                        borderWidth: hasStroke ? borderWidth : 0,
                        color: fill,
                    });
                } else if (ann.shapeType === 'circle') {
                    const rect = rectToPdf(space, ann.x, ann.y, ann.width, ann.height);
                    page.drawEllipse({
                        x: rect.x + rect.width / 2,
                        y: rect.y + rect.height / 2,
                        xScale: rect.width / 2,
                        yScale: rect.height / 2,
                        borderColor: hasStroke ? color : undefined,
                        borderWidth: hasStroke ? borderWidth : 0,
                        color: fill,
                    });
                } else if (ann.shapeType === 'line') {
                    page.drawLine({
                        start: space.toPdf(ann.x, ann.y),
                        end: space.toPdf(ann.x + ann.width, ann.y + ann.height),
                        thickness: borderWidth,
                        color,
                    });
                } else if (ann.shapeType === 'arrow') {
                    const start = space.toPdf(ann.x, ann.y);
                    const end = space.toPdf(ann.x + ann.width, ann.y + ann.height);
                    page.drawLine({ start, end, thickness: borderWidth, color });
                    const angle = Math.atan2(end.y - start.y, end.x - start.x);
                    const arrowSize = Math.max(8, borderWidth * 4);
                    page.drawLine({
                        start: end,
                        end: {
                            x: end.x - arrowSize * Math.cos(angle - Math.PI / 6),
                            y: end.y - arrowSize * Math.sin(angle - Math.PI / 6),
                        },
                        thickness: borderWidth,
                        color,
                    });
                    page.drawLine({
                        start: end,
                        end: {
                            x: end.x - arrowSize * Math.cos(angle + Math.PI / 6),
                            y: end.y - arrowSize * Math.sin(angle + Math.PI / 6),
                        },
                        thickness: borderWidth,
                        color,
                    });
                }
            }

            // ── SIGNATURE / IMAGE STAMP ───────────────────────────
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
                // drawImage rotates around the image's bottom-left corner, so
                // anchor that corner (viewport bottom-left of the placed rect).
                const anchor = space.toPdf(ann.x, ann.y + h);
                page.drawImage(img, {
                    x: anchor.x,
                    y: anchor.y,
                    width: w,
                    height: h,
                    rotate: textRotation,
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
