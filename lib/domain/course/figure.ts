/** Spilleren man velger i banespillet. «other» er verken tydelig mann eller kvinne. */
export const FIGURES = ["man", "woman", "other"] as const;
export type FigureId = (typeof FIGURES)[number];
export const readFigure = (v: unknown): FigureId => FIGURES.find((f) => f === v) ?? "other";
