import { create } from 'zustand';

export type ToolType = 'select' | 'pan' | 'eraser' | 'shape' | 'highlight' | 'draw' | 'type' | 'comment';

export type AnnotationType = 'draw' | 'highlight' | 'text-highlight' | 'shape' | 'text' | 'comment';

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
}

export interface EditorState {
    activeTool: ToolType;
    eraserSize: number;
    shapeType: 'rectangle' | 'circle' | 'line' | 'arrow';
    strokeColor: string;
    fillColor: string;
    highlightColor: string;
    drawThickness: number;
    fontSize: number;
    textColor: string;
    fontFamily: string;
    isBold: boolean;
    isItalic: boolean;
    isUnderline: boolean;
    
    // New zoom and annotation state
    zoomScale: number;
    annotations: Annotation[];
    activeTextAnnotationId: string | null;
    selectedAnnotationIds: string[];
    pastAnnotations: Annotation[][];
    futureAnnotations: Annotation[][];
    
    setActiveTool: (tool: ToolType) => void;
    setEraserSize: (size: number) => void;
    setShapeType: (type: 'rectangle' | 'circle' | 'line' | 'arrow') => void;
    setStrokeColor: (color: string) => void;
    setFillColor: (color: string) => void;
    setHighlightColor: (color: string) => void;
    setDrawThickness: (thickness: number) => void;
    setFontSize: (size: number) => void;
    setTextColor: (color: string) => void;
    setFontFamily: (family: string) => void;
    setIsBold: (bold: boolean) => void;
    setIsItalic: (italic: boolean) => void;
    setIsUnderline: (underline: boolean) => void;
    
    setZoomScale: (scale: number | ((prev: number) => number)) => void;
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
    activeTool: 'select',
    eraserSize: 10,
    shapeType: 'rectangle',
    strokeColor: '#000000',
    fillColor: 'transparent',
    highlightColor: '#fef08a', // yellow-200
    drawThickness: 2,
    fontSize: 16,
    textColor: '#000000',
    fontFamily: 'sans-serif',
    isBold: false,
    isItalic: false,
    isUnderline: false,

    zoomScale: 1.5, // Default scale instead of 2.12 to fit screen better by default
    annotations: [],
    activeTextAnnotationId: null,
    selectedAnnotationIds: [],
    pastAnnotations: [],
    futureAnnotations: [],

    setActiveTool: (tool) => set({ activeTool: tool }),
    setEraserSize: (size) => set({ eraserSize: size }),
    setShapeType: (type) => set({ shapeType: type }),
    setStrokeColor: (color) => set({ strokeColor: color }),
    setFillColor: (color) => set({ fillColor: color }),
    setHighlightColor: (color) => set({ highlightColor: color }),
    setDrawThickness: (thickness) => set({ drawThickness: thickness }),
    setFontSize: (size) => set({ fontSize: size }),
    setTextColor: (color) => set({ textColor: color }),
    setFontFamily: (family) => set({ fontFamily: family }),
    setIsBold: (bold) => set({ isBold: bold }),
    setIsItalic: (italic) => set({ isItalic: italic }),
    setIsUnderline: (underline) => set({ isUnderline: underline }),

    setZoomScale: (scale) => set((state) => ({ 
        zoomScale: typeof scale === 'function' ? scale(state.zoomScale) : scale 
    })),
    setActiveTextAnnotationId: (id) => set({ activeTextAnnotationId: id }),
    setSelectedAnnotationIds: (ids) => set({ selectedAnnotationIds: ids }),
    
    updateActiveTextAnnotation: (partial) => set((state) => {
        if (!state.activeTextAnnotationId) return {};
        const nextAnnotations = state.annotations.map(a => 
            a.id === state.activeTextAnnotationId ? { ...a, ...partial } : a
        );
        return {
            pastAnnotations: [...state.pastAnnotations, state.annotations],
            futureAnnotations: [],
            annotations: nextAnnotations
        };
    }),
    
    undo: () => set((state) => {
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
    
    redo: () => set((state) => {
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

    addAnnotation: (annotation) => set((state) => ({ 
        pastAnnotations: [...state.pastAnnotations, state.annotations],
        futureAnnotations: [],
        annotations: [...state.annotations, annotation] 
    })),
    
    updateAnnotation: (id, partial, saveHistory = false) => set((state) => {
        const nextAnnotations = state.annotations.map(a => a.id === id ? { ...a, ...partial } : a);
        return {
            ...(saveHistory ? { pastAnnotations: [...state.pastAnnotations, state.annotations], futureAnnotations: [] } : {}),
            annotations: nextAnnotations
        };
    }),
    
    removeAnnotation: (id) => set((state) => ({
        pastAnnotations: [...state.pastAnnotations, state.annotations],
        futureAnnotations: [],
        annotations: state.annotations.filter(a => a.id !== id),
        selectedAnnotationIds: state.selectedAnnotationIds.filter(selectedId => selectedId !== id)
    })),
    
    removeAnnotations: (ids) => set((state) => ({
        pastAnnotations: [...state.pastAnnotations, state.annotations],
        futureAnnotations: [],
        annotations: state.annotations.filter(a => !ids.includes(a.id)),
        selectedAnnotationIds: [],
        activeTextAnnotationId: state.activeTextAnnotationId && ids.includes(state.activeTextAnnotationId) ? null : state.activeTextAnnotationId
    })),
    
    clearAnnotations: () => set((state) => ({ 
        pastAnnotations: [...state.pastAnnotations, state.annotations],
        futureAnnotations: [],
        annotations: [] 
    })),
    
    setAnnotations: (annotations) => set({
        annotations,
        pastAnnotations: [],
        futureAnnotations: [],
        activeTextAnnotationId: null
    }),
}));
