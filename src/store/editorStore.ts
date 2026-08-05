import { create } from 'zustand';

export type ToolType =
    | 'select'
    | 'pan'
    | 'eraser'
    | 'shape'
    | 'highlight'
    | 'caret'
    | 'draw'
    | 'type'
    | 'comment'
    | 'signature'
    | 'image';

export type PenMode = 'pen' | 'highlighter';

export type AnnotationType =
    | 'draw'
    | 'highlight'
    | 'text-highlight'
    | 'caret'
    | 'shape'
    | 'text'
    | 'comment'
    | 'signature';

export type MarkupStyle = 'highlight' | 'underline' | 'strikethrough';

export type FitMode = 'custom' | 'width' | 'page' | 'auto';
export type LeftSidebarTab = 'pages' | 'outline' | 'search' | 'comments';

export interface Point {
    x: number;
    y: number;
}

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface SearchHit {
    pageIndex: number; // 1-based
    rects: Rect[];
    text: string;
    snippet: string;
}

export interface Annotation {
    id: string;
    type: AnnotationType;
    pageIndex: number;
    points?: Point[];
    rects?: Rect[];
    color: string;
    thickness?: number;
    fillColor?: string;
    text?: string;
    fontSize?: number;
    fontFamily?: string;
    isBold?: boolean;
    isItalic?: boolean;
    isUnderline?: boolean;
    shapeType?: 'rectangle' | 'circle' | 'line' | 'arrow';
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    /** Markup variant for text-highlight annotations */
    markupStyle?: MarkupStyle;
    /** Image data-URL (signatures, stamps) */
    imageDataUrl?: string;
    /** Stroke / fill opacity (0–1) */
    opacity?: number;
    /** ISO timestamp – created at */
    createdAt?: string;
    /** Author tag (used for comments) */
    author?: string;
}

export interface EditorState {
    // ── Tool / drawing state ─────────────────────────────────
    activeTool: ToolType;
    eraserSize: number;
    shapeType: 'rectangle' | 'circle' | 'line' | 'arrow';
    strokeColor: string;
    fillColor: string;
    highlightColor: string;
    markupStyle: MarkupStyle;
    penMode: PenMode;
    drawThickness: number;
    highlighterThickness: number;
    drawOpacity: number;
    fontSize: number;
    textColor: string;
    fontFamily: string;
    isBold: boolean;
    isItalic: boolean;
    isUnderline: boolean;

    // ── Signature ────────────────────────────────────────────
    signatureDataUrl: string | null;
    signatureModalOpen: boolean;

    // ── Image stamp ──────────────────────────────────────────
    stampDataUrl: string | null;
    /** Bump to request the toolbar image file picker */
    imagePickerRequest: number;

    // ── Document / view state ────────────────────────────────
    zoomScale: number;
    fitMode: FitMode;
    numPages: number;
    currentPage: number;
    pageRotations: Record<number, number>; // pageIndex (1-based) -> rotation degrees
    leftSidebarOpen: boolean;
    leftSidebarTab: LeftSidebarTab;
    rightPanelOpen: boolean;

    // ── Search ───────────────────────────────────────────────
    searchQuery: string;
    searchHits: SearchHit[];
    currentSearchIndex: number;
    searchCaseSensitive: boolean;
    searchWholeWord: boolean;

    // ── Annotations & history ────────────────────────────────
    annotations: Annotation[];
    activeTextAnnotationId: string | null;
    selectedAnnotationIds: string[];
    pastAnnotations: Annotation[][];
    futureAnnotations: Annotation[][];

    // ── Setters: tools ───────────────────────────────────────
    setActiveTool: (tool: ToolType) => void;
    setEraserSize: (size: number) => void;
    setShapeType: (type: 'rectangle' | 'circle' | 'line' | 'arrow') => void;
    setStrokeColor: (color: string) => void;
    setFillColor: (color: string) => void;
    setHighlightColor: (color: string) => void;
    setMarkupStyle: (style: MarkupStyle) => void;
    setPenMode: (mode: PenMode) => void;
    setDrawThickness: (thickness: number) => void;
    setHighlighterThickness: (thickness: number) => void;
    setDrawOpacity: (opacity: number) => void;
    setFontSize: (size: number) => void;
    setTextColor: (color: string) => void;
    setFontFamily: (family: string) => void;
    setIsBold: (bold: boolean) => void;
    setIsItalic: (italic: boolean) => void;
    setIsUnderline: (underline: boolean) => void;

    // ── Setters: signature / image ───────────────────────────
    setSignatureDataUrl: (dataUrl: string | null) => void;
    setSignatureModalOpen: (open: boolean) => void;
    setStampDataUrl: (dataUrl: string | null) => void;
    requestImagePicker: () => void;

    // ── Setters: view ────────────────────────────────────────
    setZoomScale: (scale: number | ((prev: number) => number)) => void;
    setFitMode: (mode: FitMode) => void;
    setNumPages: (n: number) => void;
    setCurrentPage: (page: number) => void;
    rotatePage: (pageIndex: number, delta: number) => void;
    setPageRotations: (rotations: Record<number, number>) => void;
    toggleLeftSidebar: () => void;
    setLeftSidebarOpen: (open: boolean) => void;
    setLeftSidebarTab: (tab: LeftSidebarTab) => void;
    toggleRightPanel: () => void;
    setRightPanelOpen: (open: boolean) => void;

    // ── Setters: search ──────────────────────────────────────
    setSearchQuery: (q: string) => void;
    setSearchHits: (hits: SearchHit[]) => void;
    setCurrentSearchIndex: (i: number) => void;
    setSearchCaseSensitive: (v: boolean) => void;
    setSearchWholeWord: (v: boolean) => void;
    nextSearchHit: () => void;
    prevSearchHit: () => void;

    // ── Annotation manipulation ─────────────────────────────
    setActiveTextAnnotationId: (id: string | null) => void;
    setSelectedAnnotationIds: (ids: string[]) => void;
    updateActiveTextAnnotation: (partial: Partial<Annotation>) => void;
    undo: () => void;
    redo: () => void;
    addAnnotation: (annotation: Annotation) => void;
    updateAnnotation: (id: string, partial: Partial<Annotation>, saveHistory?: boolean) => void;
    removeAnnotation: (id: string) => void;
    removeAnnotations: (ids: string[]) => void;
    clearAnnotations: () => void;
    setAnnotations: (annotations: Annotation[]) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
    // tools
    activeTool: 'select',
    eraserSize: 16,
    shapeType: 'rectangle',
    strokeColor: '#0F172A',
    fillColor: 'transparent',
    highlightColor: '#FDE68A',
    markupStyle: 'highlight',
    penMode: 'pen',
    drawThickness: 2,
    highlighterThickness: 14,
    drawOpacity: 1,
    fontSize: 16,
    textColor: '#0F172A',
    fontFamily: 'sans-serif',
    isBold: false,
    isItalic: false,
    isUnderline: false,

    // signature
    signatureDataUrl: null,
    signatureModalOpen: false,

    // image stamp
    stampDataUrl: null,
    imagePickerRequest: 0,

    // view
    zoomScale: 1.25,
    fitMode: 'auto',
    numPages: 0,
    currentPage: 1,
    pageRotations: {},
    leftSidebarOpen: true,
    leftSidebarTab: 'pages',
    rightPanelOpen: true,

    // search
    searchQuery: '',
    searchHits: [],
    currentSearchIndex: -1,
    searchCaseSensitive: false,
    searchWholeWord: false,

    // annotations
    annotations: [],
    activeTextAnnotationId: null,
    selectedAnnotationIds: [],
    pastAnnotations: [],
    futureAnnotations: [],

    // tool setters
    setActiveTool: (tool) => set({ activeTool: tool }),
    setEraserSize: (size) => set({ eraserSize: size }),
    setShapeType: (type) => set({ shapeType: type }),
    setStrokeColor: (color) => set({ strokeColor: color }),
    setFillColor: (color) => set({ fillColor: color }),
    setHighlightColor: (color) => set({ highlightColor: color }),
    setMarkupStyle: (style) => set({ markupStyle: style }),
    setPenMode: (mode) => set({ penMode: mode }),
    setDrawThickness: (thickness) => set({ drawThickness: thickness }),
    setHighlighterThickness: (thickness) => set({ highlighterThickness: thickness }),
    setDrawOpacity: (opacity) => set({ drawOpacity: Math.max(0, Math.min(1, opacity)) }),
    setFontSize: (size) => set({ fontSize: size }),
    setTextColor: (color) => set({ textColor: color }),
    setFontFamily: (family) => set({ fontFamily: family }),
    setIsBold: (bold) => set({ isBold: bold }),
    setIsItalic: (italic) => set({ isItalic: italic }),
    setIsUnderline: (underline) => set({ isUnderline: underline }),

    // signature / image setters
    setSignatureDataUrl: (dataUrl) => set({ signatureDataUrl: dataUrl }),
    setSignatureModalOpen: (open) => set({ signatureModalOpen: open }),
    setStampDataUrl: (dataUrl) => set({ stampDataUrl: dataUrl }),
    requestImagePicker: () => set((s) => ({ imagePickerRequest: s.imagePickerRequest + 1 })),

    // view setters
    setZoomScale: (scale) =>
        set((state) => ({
            zoomScale: typeof scale === 'function' ? scale(state.zoomScale) : scale,
            fitMode: 'custom',
        })),
    setFitMode: (mode) => set({ fitMode: mode }),
    setNumPages: (n) => set({ numPages: n }),
    setCurrentPage: (page) => set({ currentPage: page }),
    rotatePage: (pageIndex, delta) =>
        set((state) => ({
            pageRotations: {
                ...state.pageRotations,
                [pageIndex]: (((state.pageRotations[pageIndex] || 0) + delta) % 360 + 360) % 360,
            },
        })),
    setPageRotations: (rotations) => set({ pageRotations: rotations }),
    toggleLeftSidebar: () => set((s) => ({ leftSidebarOpen: !s.leftSidebarOpen })),
    setLeftSidebarOpen: (open) => set({ leftSidebarOpen: open }),
    setLeftSidebarTab: (tab) => set({ leftSidebarTab: tab, leftSidebarOpen: true }),
    toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
    setRightPanelOpen: (open) => set({ rightPanelOpen: open }),

    // search setters
    setSearchQuery: (q) => set({ searchQuery: q }),
    setSearchHits: (hits) => set({ searchHits: hits, currentSearchIndex: hits.length > 0 ? 0 : -1 }),
    setCurrentSearchIndex: (i) => set({ currentSearchIndex: i }),
    setSearchCaseSensitive: (v) => set({ searchCaseSensitive: v }),
    setSearchWholeWord: (v) => set({ searchWholeWord: v }),
    nextSearchHit: () =>
        set((s) => ({
            currentSearchIndex:
                s.searchHits.length === 0 ? -1 : (s.currentSearchIndex + 1) % s.searchHits.length,
        })),
    prevSearchHit: () =>
        set((s) => ({
            currentSearchIndex:
                s.searchHits.length === 0
                    ? -1
                    : (s.currentSearchIndex - 1 + s.searchHits.length) % s.searchHits.length,
        })),

    // annotation manipulation
    setActiveTextAnnotationId: (id) => set({ activeTextAnnotationId: id }),
    setSelectedAnnotationIds: (ids) => set({ selectedAnnotationIds: ids }),

    updateActiveTextAnnotation: (partial) =>
        set((state) => {
            if (!state.activeTextAnnotationId) return {};
            const nextAnnotations = state.annotations.map((a) =>
                a.id === state.activeTextAnnotationId ? { ...a, ...partial } : a
            );
            return {
                pastAnnotations: [...state.pastAnnotations, state.annotations],
                futureAnnotations: [],
                annotations: nextAnnotations,
            };
        }),

    undo: () =>
        set((state) => {
            if (state.pastAnnotations.length === 0) return {};
            const previous = state.pastAnnotations[state.pastAnnotations.length - 1];
            const newPast = state.pastAnnotations.slice(0, -1);
            return {
                pastAnnotations: newPast,
                futureAnnotations: [state.annotations, ...state.futureAnnotations],
                annotations: previous,
                activeTextAnnotationId: null,
            };
        }),

    redo: () =>
        set((state) => {
            if (state.futureAnnotations.length === 0) return {};
            const next = state.futureAnnotations[0];
            const newFuture = state.futureAnnotations.slice(1);
            return {
                pastAnnotations: [...state.pastAnnotations, state.annotations],
                futureAnnotations: newFuture,
                annotations: next,
                activeTextAnnotationId: null,
            };
        }),

    addAnnotation: (annotation) =>
        set((state) => ({
            pastAnnotations: [...state.pastAnnotations, state.annotations],
            futureAnnotations: [],
            annotations: [
                ...state.annotations,
                { createdAt: new Date().toISOString(), ...annotation },
            ],
        })),

    updateAnnotation: (id, partial, saveHistory = false) =>
        set((state) => {
            const nextAnnotations = state.annotations.map((a) =>
                a.id === id ? { ...a, ...partial } : a
            );
            return {
                ...(saveHistory
                    ? {
                          pastAnnotations: [...state.pastAnnotations, state.annotations],
                          futureAnnotations: [],
                      }
                    : {}),
                annotations: nextAnnotations,
            };
        }),

    removeAnnotation: (id) =>
        set((state) => ({
            pastAnnotations: [...state.pastAnnotations, state.annotations],
            futureAnnotations: [],
            annotations: state.annotations.filter((a) => a.id !== id),
            selectedAnnotationIds: state.selectedAnnotationIds.filter((sid) => sid !== id),
        })),

    removeAnnotations: (ids) =>
        set((state) => ({
            pastAnnotations: [...state.pastAnnotations, state.annotations],
            futureAnnotations: [],
            annotations: state.annotations.filter((a) => !ids.includes(a.id)),
            selectedAnnotationIds: [],
            activeTextAnnotationId:
                state.activeTextAnnotationId && ids.includes(state.activeTextAnnotationId)
                    ? null
                    : state.activeTextAnnotationId,
        })),

    clearAnnotations: () =>
        set((state) => ({
            pastAnnotations: [...state.pastAnnotations, state.annotations],
            futureAnnotations: [],
            annotations: [],
        })),

    setAnnotations: (annotations) =>
        set({
            annotations,
            pastAnnotations: [],
            futureAnnotations: [],
            activeTextAnnotationId: null,
        }),
}));
