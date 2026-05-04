import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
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

export const downloadPdfWithEdits = async (originalBlob: Blob, filename: string, annotations: Annotation[]) => {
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
            'serif': {
                normal: await pdfDoc.embedFont(StandardFonts.TimesRoman),
                bold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
                italic: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
                boldItalic: await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
            },
            'monospace': {
                normal: await pdfDoc.embedFont(StandardFonts.Courier),
                bold: await pdfDoc.embedFont(StandardFonts.CourierBold),
                italic: await pdfDoc.embedFont(StandardFonts.CourierOblique),
                boldItalic: await pdfDoc.embedFont(StandardFonts.CourierBoldOblique),
            }
        };

        // pdf-lib's coordinate system starts at the bottom-left. 
        // Our canvas coordinates start at top-left.
        
        for (const ann of annotations) {
            // zero-indexed page
            const pageIndex = ann.pageIndex - 1;
            if (pageIndex < 0 || pageIndex >= pages.length) continue;
            
            const page = pages[pageIndex];
            const { height } = page.getSize();
            
            // Helper to parse hex colors
            const hexToRgb = (hex: string) => {
                const r = parseInt(hex.slice(1, 3), 16) / 255;
                const g = parseInt(hex.slice(3, 5), 16) / 255;
                const b = parseInt(hex.slice(5, 7), 16) / 255;
                return rgb(r, g, b);
            };

            const color = ann.color ? hexToRgb(ann.color) : rgb(0, 0, 0);

            if (ann.type === 'text' && ann.text && ann.x !== undefined && ann.y !== undefined) {
                // Map coordinates properly to pdf-lib. Note that base scale depends on PDF properties.
                // Usually pdf-lib works closely with points. We can assume 1x scale corresponds to 72 or 96 dpi.
                // Text scale might need adjustments. Let's use `height - y` for correct flipping.
                const scaleFactor = 1; 
                
                const pdfX = ann.x * scaleFactor;
                // pdf-lib y goes UP from bottom.
                const scaledY = ann.y * scaleFactor;
                const pdfY = height - scaledY;

                // Adjust for visual differences between browser text baseline vs pdf-lib baseline
                const textSize = (ann.fontSize || 16) * scaleFactor;
                
                let fontCategory = 'sans-serif';
                if (ann.fontFamily && ann.fontFamily.toLowerCase().includes('serif') && !ann.fontFamily.toLowerCase().includes('sans')) {
                    fontCategory = 'serif';
                } else if (ann.fontFamily && ann.fontFamily.toLowerCase().includes('mono')) {
                    fontCategory = 'monospace';
                }
                
                let pdfFont = fonts[fontCategory as keyof typeof fonts].normal;
                if (ann.isBold && ann.isItalic) {
                    pdfFont = fonts[fontCategory as keyof typeof fonts].boldItalic;
                } else if (ann.isBold) {
                    pdfFont = fonts[fontCategory as keyof typeof fonts].bold;
                } else if (ann.isItalic) {
                    pdfFont = fonts[fontCategory as keyof typeof fonts].italic;
                }

                page.drawText(ann.text, {
                    x: pdfX,
                    y: pdfY - (textSize * 0.9), // adjust baseline drop correctly
                    size: textSize,
                    color: color,
                    font: pdfFont
                });

                if (ann.isUnderline) {
                    const textWidth = pdfFont.widthOfTextAtSize(ann.text, textSize);
                    page.drawLine({
                        start: { x: pdfX, y: pdfY - (textSize * 1.05) },
                        end: { x: pdfX + textWidth, y: pdfY - (textSize * 1.05) },
                        thickness: Math.max(1, textSize * 0.05),
                        color: color
                    });
                }
            } else if (ann.type === 'draw' && ann.points && ann.points.length > 1) {
                const scaleFactor = 1;
                // Approximate freehand as a sequence of lines
                for (let i = 1; i < ann.points.length; i++) {
                    page.drawLine({
                        start: { x: ann.points[i - 1].x * scaleFactor, y: height - (ann.points[i - 1].y * scaleFactor) },
                        end: { x: ann.points[i].x * scaleFactor, y: height - (ann.points[i].y * scaleFactor) },
                        thickness: (ann.thickness || 2) * scaleFactor,
                        color: color,
                    });
                }
            } else if (ann.type === 'shape' && ann.shapeType === 'rectangle' && ann.x !== undefined && ann.y !== undefined && ann.width && ann.height) {
                const scaleFactor = 1;
                // If width/height is negative, pdf-lib might not like it, so normalize:
                const x = ann.width < 0 ? ann.x + ann.width : ann.x;
                const y = ann.height < 0 ? ann.y + ann.height : ann.y;
                const w = Math.abs(ann.width);
                const h = Math.abs(ann.height);

                page.drawRectangle({
                    x: x * scaleFactor,
                    y: height - (y * scaleFactor) - (h * scaleFactor),
                    width: w * scaleFactor,
                    height: h * scaleFactor,
                    borderColor: color,
                    borderWidth: (ann.thickness || 2) * scaleFactor,
                    color: ann.fillColor && ann.fillColor !== 'transparent' ? hexToRgb(ann.fillColor) : undefined
                });
            }
        }

        const pdfBytes = await pdfDoc.save();
        const modifiedBlob = new Blob([pdfBytes], { type: 'application/pdf' });
        downloadBlob(modifiedBlob, filename.replace('.pdf', '_edited.pdf'));
    } catch (e) {
        console.error("Failed to apply edits to PDF", e);
        alert("Failed to compile edited PDF.");
    }
};
