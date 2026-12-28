/** Spilleren man velger i banespillet. «other» er verken tydelig jente eller gutt. */
export const FIGURES = ["woman", "man", "other"] as const;
export type FigureId = (typeof FIGURES)[number];
export const readFigure = (v: unknown): FigureId => FIGURES.find((f) => f === v) ?? "other";
