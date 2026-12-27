import type { DocType } from "@/lib/types";

/** Saved readings of the bundled synthetic samples, used only when no vision model answers. Written by scripts/samples. */
export const SAMPLE_READINGS: Record<string, { file: string; type: DocType; fields: Record<string, string> }> = {};
