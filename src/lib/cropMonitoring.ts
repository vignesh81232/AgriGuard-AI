import type { Crop } from "../i18n/translations";
import type { Lang } from "../i18n/translations";

export type ComparisonStatus = "better" | "similar" | "worse" | "unable-to-compare";

export interface PhotoComparison {
  status: ComparisonStatus;
  explanation: string;
  retakeAdvice?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface ManualAreaMarkup {
  leafOutline: Point[];
  affectedAreas: Point[][];
}

export interface CropMonitoringFollowUp {
  id: string;
  createdAt: number;
  imageDataUrl: string;
  imageName: string;
  note: string;
  comparison?: PhotoComparison;
  manualArea?: ManualAreaMarkup;
}

export interface CropMonitoringTimeline {
  scanId: string;
  username: string;
  startedAt: number;
  originalManualArea?: ManualAreaMarkup;
  followUps: CropMonitoringFollowUp[];
}

export interface ManualDamageChange {
  beforePercent: number;
  afterPercent: number;
  changePercent: number | null;
  direction: "decreased" | "increased" | "unchanged" | null;
}

const COMPARISON_STATUSES = new Set<ComparisonStatus>([
  "better",
  "similar",
  "worse",
  "unable-to-compare",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isPhotoComparison(value: unknown): value is PhotoComparison {
  if (
    !isRecord(value) ||
    typeof value.status !== "string" ||
    !COMPARISON_STATUSES.has(value.status as ComparisonStatus) ||
    typeof value.explanation !== "string" ||
    !value.explanation.trim()
  ) {
    return false;
  }
  if (value.retakeAdvice !== undefined && typeof value.retakeAdvice !== "string") return false;
  return value.status !== "unable-to-compare" || Boolean(value.retakeAdvice?.trim());
}

export function polygonArea(points: Point[]): number {
  if (points.length < 3) return 0;
  let twiceArea = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    if (!current || !next) return 0;
    twiceArea += current.x * next.y - next.x * current.y;
  }
  return Math.abs(twiceArea) / 2;
}

export function calculateManualDamagePercent(markup?: ManualAreaMarkup): number | null {
  if (!markup) return null;
  const leafArea = polygonArea(markup.leafOutline);
  if (leafArea <= 0) return null;
  const affectedArea = markup.affectedAreas.reduce((total, area) => total + polygonArea(area), 0);
  return Math.round((Math.min(affectedArea, leafArea) / leafArea) * 100);
}

export function compareManualDamage(
  beforeMarkup?: ManualAreaMarkup,
  afterMarkup?: ManualAreaMarkup,
): ManualDamageChange | null {
  const beforePercent = calculateManualDamagePercent(beforeMarkup);
  const afterPercent = calculateManualDamagePercent(afterMarkup);
  if (beforePercent === null || afterPercent === null) return null;
  if (beforePercent === 0) {
    return { beforePercent, afterPercent, changePercent: null, direction: null };
  }
  if (beforePercent === afterPercent) {
    return { beforePercent, afterPercent, changePercent: 0, direction: "unchanged" };
  }
  return {
    beforePercent,
    afterPercent,
    changePercent: Math.round((Math.abs(beforePercent - afterPercent) / beforePercent) * 100),
    direction: beforePercent > afterPercent ? "decreased" : "increased",
  };
}

export async function compareLeafPhotos(
  previousImage: string,
  currentImage: string,
  crop: Crop | null,
  language: Lang,
): Promise<PhotoComparison> {
  let response: Response;
  try {
    response = await fetch("/api/compare-leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        previousImageDataUrl: previousImage,
        currentImageDataUrl: currentImage,
        crop,
        language,
      }),
    });
  } catch {
    throw new Error("comparison-unavailable");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("comparison-unavailable");
  }
  if (!response.ok || !isPhotoComparison(payload)) {
    throw new Error("comparison-unavailable");
  }
  return payload;
}
