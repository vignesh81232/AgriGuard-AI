import { useEffect, useRef, useState } from "react";
import { Card } from "../i18n";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/translations";
import {
  calculateManualDamagePercent,
  compareLeafPhotos,
  compareManualDamage,
  type CropMonitoringFollowUp,
  type CropMonitoringTimeline,
  type ComparisonStatus,
  type ManualAreaMarkup,
  type Point,
} from "../lib/cropMonitoring";
import { fileToImageData, type Diagnosis } from "../lib/diagnose";
import {
  loadMonitoringTimeline,
  saveMonitoringTimeline,
  type DiagnosisHistoryEntry,
} from "../lib/localAccounts";
import { ArrowDownIcon, CameraIcon, LeafIcon, SpinnerIcon } from "./icons";

interface CropMonitoringProps {
  username: string;
  entry: DiagnosisHistoryEntry;
  onBack: () => void;
  onStarted: (scanId: string) => void;
}

function formattedDate(timestamp: number, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(timestamp);
}

function containsPoint(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const currentPoint = polygon[index];
    const previousPoint = polygon[previous];
    if (!currentPoint || !previousPoint) continue;
    const intersects =
      currentPoint.y > point.y !== previousPoint.y > point.y &&
      point.x <
        ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) /
          (previousPoint.y - currentPoint.y) +
          currentPoint.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function PreviousPhoto({
  diagnosis,
  followUps,
  beforeTimestamp,
  language,
  label,
}: {
  diagnosis: Diagnosis;
  followUps: CropMonitoringFollowUp[];
  beforeTimestamp: number;
  language: string;
  label: string;
}) {
  const image = followUps.at(-1)?.imageDataUrl ?? diagnosis.imageDataUrl;
  return (
    <figure className="min-w-0 overflow-hidden rounded-xl border border-border bg-white">
      <img src={image} alt={label} className="aspect-[4/3] w-full bg-muted object-contain" />
      <figcaption className="px-3 py-2 text-xs font-semibold text-foreground/70">
        {label} · {formattedDate(followUps.at(-1)?.createdAt ?? beforeTimestamp, language)}
      </figcaption>
    </figure>
  );
}

function LeafAreaAnnotator({
  imageDataUrl,
  imageName,
  value,
  onSave,
}: {
  imageDataUrl: string;
  imageName: string;
  value?: ManualAreaMarkup;
  onSave: (markup: ManualAreaMarkup | undefined) => Promise<void>;
}) {
  const { t } = useI18n();
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [draftMode, setDraftMode] = useState<"leaf" | "affected" | null>(null);
  const [draft, setDraft] = useState<Point[]>([]);
  const [saving, setSaving] = useState(false);

  const finishPolygon = async () => {
    if (draft.length < 3 || !value && draftMode === "affected") return;
    const updated: ManualAreaMarkup =
      draftMode === "leaf"
        ? { leafOutline: draft, affectedAreas: [] }
        : { leafOutline: value!.leafOutline, affectedAreas: [...value!.affectedAreas, draft] };
    setSaving(true);
    try {
      await onSave(updated);
      setDraft([]);
      setDraftMode(null);
    } finally {
      setSaving(false);
    }
  };

  const handleImageClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!draftMode) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const point = {
      x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
    };
    if (draftMode === "affected" && value && !containsPoint(point, value.leafOutline)) return;
    setDraft((points) => [...points, point]);
  };

  const manualPercent = calculateManualDamagePercent(value);
  const allPolygons = [
    ...(value?.leafOutline.length ? [{ points: value.leafOutline, color: "#16a34a" }] : []),
    ...(value?.affectedAreas ?? []).map((points) => ({ points, color: "#dc2626" })),
  ];

  return (
    <details className="mt-3 rounded-xl border border-border bg-white">
      <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-primary-800">
        {t("monitoringManualTitle")}
      </summary>
      <div className="space-y-3 border-t border-border p-3">
        <p className="text-xs leading-relaxed text-foreground/65">{t("monitoringManualHelp")}</p>
        <div
          className="relative mx-auto w-full max-w-md overflow-hidden rounded-lg bg-muted"
          style={{ aspectRatio: dimensions ? `${dimensions.width} / ${dimensions.height}` : "4 / 3" }}
        >
          <img
            src={imageDataUrl}
            alt={imageName}
            className="absolute inset-0 size-full object-fill"
            onLoad={(event) =>
              setDimensions({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-label={t("monitoringManualHelp")}
            className={`absolute inset-0 size-full touch-manipulation ${draftMode ? "cursor-crosshair" : "pointer-events-none"}`}
            onClick={handleImageClick}
          >
            {allPolygons.map((polygon, index) => (
              <polygon
                key={`saved-${index}`}
                points={polygon.points.map((point) => `${point.x},${point.y}`).join(" ")}
                fill={`${polygon.color}33`}
                stroke={polygon.color}
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {draft.length ? (
              <g>
                <polyline
                  points={draft.map((point) => `${point.x},${point.y}`).join(" ")}
                  fill="none"
                  stroke={draftMode === "leaf" ? "#16a34a" : "#dc2626"}
                  strokeWidth="0.8"
                  vectorEffect="non-scaling-stroke"
                />
                {draft.map((point, index) => (
                  <circle key={index} cx={point.x} cy={point.y} r="1.2" fill="#fff" stroke="#111827" strokeWidth="0.4" />
                ))}
              </g>
            ) : null}
          </svg>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setDraft([]);
              setDraftMode("leaf");
            }}
            className="min-h-10 rounded-lg border border-primary-300 px-3 py-2 text-xs font-semibold text-primary-800 hover:bg-primary-200/30"
          >
            {t("monitoringMarkLeaf")}
          </button>
          <button
            type="button"
            disabled={!value?.leafOutline.length}
            onClick={() => {
              setDraft([]);
              setDraftMode("affected");
            }}
            className="min-h-10 rounded-lg border border-severity-critical/40 px-3 py-2 text-xs font-semibold text-severity-critical hover:bg-severity-critical/5 disabled:opacity-40"
          >
            {t("monitoringMarkAffected")}
          </button>
          {draftMode ? (
            <>
              <button
                type="button"
                disabled={draft.length < 3 || saving}
                onClick={() => void finishPolygon()}
                className="min-h-10 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {t("monitoringFinishPolygon")}
              </button>
              <button
                type="button"
                disabled={!draft.length || saving}
                onClick={() => setDraft((points) => points.slice(0, -1))}
                className="min-h-10 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground/75 disabled:opacity-50"
              >
                {t("monitoringUndoPoint")}
              </button>
            </>
          ) : null}
          <button
            type="button"
            disabled={!value || saving}
            onClick={() => {
              setDraft([]);
              setDraftMode(null);
              void onSave(undefined);
            }}
            className="min-h-10 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground/75 disabled:opacity-50"
          >
            {t("monitoringClearMarkup")}
          </button>
        </div>
        {manualPercent !== null ? (
          <p className="text-xs font-semibold text-foreground/75">
            {t("monitoringManualPercent", { percent: manualPercent })}
          </p>
        ) : null}
      </div>
    </details>
  );
}

function ManualComparison({
  beforeMarkup,
  afterMarkup,
}: {
  beforeMarkup?: ManualAreaMarkup;
  afterMarkup?: ManualAreaMarkup;
}) {
  const { t } = useI18n();
  const change = compareManualDamage(beforeMarkup, afterMarkup);
  if (!change) return null;

  const changeText =
    change.direction === "decreased"
      ? t("monitoringDamageDecreased", { percent: change.changePercent ?? 0 })
      : change.direction === "increased"
        ? t("monitoringDamageIncreased", { percent: change.changePercent ?? 0 })
        : change.direction === "unchanged"
          ? t("monitoringDamageUnchanged")
          : null;

  return (
    <div className="rounded-xl border border-primary-300 bg-primary-200/20 p-3 text-sm text-foreground">
      <p className="font-bold">{t("monitoringManualResultLabel")}</p>
      <p className="mt-1">
        {t("monitoringBeforeAfter", {
          before: change.beforePercent,
          after: change.afterPercent,
        })}
      </p>
      {changeText ? <p className="mt-1 font-semibold text-primary-800">{changeText}</p> : null}
    </div>
  );
}

const STATUS_KEYS: Record<ComparisonStatus, TranslationKey> = {
  better: "monitoringStatusBetter",
  similar: "monitoringStatusSimilar",
  worse: "monitoringStatusWorse",
  "unable-to-compare": "monitoringStatusUnable",
};

export default function CropMonitoring({
  username,
  entry,
  onBack,
  onStarted,
}: CropMonitoringProps) {
  const { t, lang } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [timeline, setTimeline] = useState<CropMonitoringTimeline | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [comparingId, setComparingId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const existing = await loadMonitoringTimeline(username, entry.id);
        const current =
          existing ??
          ({
            scanId: entry.id,
            username,
            startedAt: Date.now(),
            followUps: [],
          } satisfies CropMonitoringTimeline);
        if (!existing) await saveMonitoringTimeline(username, current);
        if (active) {
          setTimeline(current);
          onStarted(entry.id);
        }
      } catch {
        if (active) setStorageError(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [entry.id, onStarted, username]);

  const handleManualSave = async (
    followUpId: string | null,
    manualArea: ManualAreaMarkup | undefined,
  ) => {
    if (!timeline) return;
    const next: CropMonitoringTimeline = followUpId
      ? {
          ...timeline,
          followUps: timeline.followUps.map((followUp) =>
            followUp.id === followUpId ? { ...followUp, manualArea } : followUp,
          ),
        }
      : { ...timeline, originalManualArea: manualArea };
    try {
      await saveMonitoringTimeline(username, next);
      setTimeline(next);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  };

  const compareFollowUp = async (
    current: CropMonitoringFollowUp,
    currentTimeline: CropMonitoringTimeline,
  ) => {
    const sorted = [...currentTimeline.followUps].sort((a, b) => a.createdAt - b.createdAt);
    const index = sorted.findIndex((followUp) => followUp.id === current.id);
    const previous = index > 0 ? sorted[index - 1] : undefined;
    const previousImage = previous?.imageDataUrl ?? entry.diagnosis.imageDataUrl;
    const fallback: CropMonitoringFollowUp = {
      ...current,
      comparison: {
        status: "unable-to-compare",
        explanation: t("monitoringComparisonFailed"),
      },
    };
    setComparingId(current.id);
    try {
      const comparison = await compareLeafPhotos(
        previousImage,
        current.imageDataUrl,
        entry.diagnosis.crop,
        lang,
      );
      const next = {
        ...currentTimeline,
        followUps: currentTimeline.followUps.map((followUp) =>
          followUp.id === current.id ? { ...followUp, comparison } : followUp,
        ),
      };
      await saveMonitoringTimeline(username, next);
      setTimeline(next);
      setStorageError(false);
    } catch {
      const next = {
        ...currentTimeline,
        followUps: currentTimeline.followUps.map((followUp) =>
          followUp.id === current.id ? fallback : followUp,
        ),
      };
      setTimeline(next);
      setStorageError(false);
      try {
        await saveMonitoringTimeline(username, next);
      } catch {
        setStorageError(true);
      }
    } finally {
      setComparingId(null);
    }
  };

  const handleAddFollowUp = async () => {
    if (!timeline || !imageDataUrl || saving) return;
    setUploadError(null);
    const followUp: CropMonitoringFollowUp = {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      imageDataUrl,
      imageName,
      note: note.trim(),
    };
    const next = {
      ...timeline,
      followUps: [...timeline.followUps, followUp].sort((a, b) => a.createdAt - b.createdAt),
    };
    setSaving(true);
    try {
      await saveMonitoringTimeline(username, next);
      setTimeline(next);
      setImageDataUrl(null);
      setImageName("");
      setNote("");
      await compareFollowUp(followUp, next);
    } catch {
      setStorageError(true);
    } finally {
      setSaving(false);
    }
  };

  const sortedFollowUps = [...(timeline?.followUps ?? [])].sort((a, b) => a.createdAt - b.createdAt);

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-foreground/65">
        <SpinnerIcon size={20} /> {t("monitoringLoading")}
      </div>
    );
  }

  if (!timeline) {
    return (
      <Card>
        <p role="alert" className="text-sm text-severity-critical">{t("monitoringStorageError")}</p>
        <button type="button" onClick={onBack} className="mt-4 text-sm font-semibold text-primary-800">
          {t("monitoringBack")}
        </button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-primary-800 hover:bg-primary-200/30"
      >
        <ArrowDownIcon size={16} className="rotate-90" />
        {t("monitoringBack")}
      </button>

      <Card className="!p-0 overflow-hidden">
        <div className="bg-primary-800 px-5 py-5 text-white sm:px-6">
          <div className="mb-3 flex items-start gap-3">
            <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
              <LeafIcon size={21} />
            </span>
            <div>
              <h1 className="font-heading text-xl text-white">{t("monitoringTitle")}</h1>
              <p className="mt-0.5 text-sm text-white/70">
                {t("monitoringStarted", { date: formattedDate(timeline.startedAt, lang) })}
              </p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-white/75">{t("monitoringVisualOnly")}</p>
        </div>

        {storageError ? (
          <p role="alert" className="border-b border-severity-critical/20 bg-severity-critical/10 px-5 py-3 text-sm text-severity-critical">
            {t("monitoringStorageError")}
          </p>
        ) : null}

        <div className="space-y-4 p-4 sm:p-6">
          <section aria-labelledby="monitoring-diagnosis">
            <h2 id="monitoring-diagnosis" className="mb-2 text-sm font-bold text-foreground">
              {t("monitoringDiagnosis")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <figure className="overflow-hidden rounded-xl border border-border bg-white">
                <img
                  src={entry.diagnosis.imageDataUrl}
                  alt={t("monitoringOriginalPhoto")}
                  className="aspect-[4/3] w-full bg-muted object-contain"
                />
                <figcaption className="px-3 py-2 text-xs font-semibold text-foreground/70">
                  {t("monitoringOriginalPhoto")} · {formattedDate(entry.createdAt, lang)}
                </figcaption>
              </figure>
              <div className="rounded-xl border border-border bg-white p-4">
                <p className="font-semibold text-foreground">
                  {entry.diagnosis.modelLabel ?? t("resultsTitle")}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-foreground/70">
                  {entry.diagnosis.modelSummary ?? ""}
                </p>
                <h3 className="mt-4 text-sm font-semibold text-foreground">{t("monitoringCareAdvice")}</h3>
                {entry.diagnosis.careAdvice?.length ? (
                  <ul className="mt-1 list-inside list-disc space-y-1 text-sm leading-relaxed text-foreground/70">
                    {entry.diagnosis.careAdvice.map((advice, index) => (
                      <li key={`${advice}-${index}`}>{advice}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-foreground/60">{t("monitoringNoCareAdvice")}</p>
                )}
              </div>
            </div>
            <LeafAreaAnnotator
              imageDataUrl={entry.diagnosis.imageDataUrl}
              imageName={entry.diagnosis.imageName}
              value={timeline.originalManualArea}
              onSave={(markup) => handleManualSave(null, markup)}
            />
          </section>

          <section className="rounded-2xl border border-primary-300 bg-primary-200/15 p-4 sm:p-5">
            <h2 className="font-heading text-lg text-foreground">{t("monitoringAddFollowUp")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-foreground/65">{t("monitoringFollowUpHint")}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-bold text-foreground/70">{t("monitoringPreviousPhoto")}</p>
                <PreviousPhoto
                  diagnosis={entry.diagnosis}
                  followUps={sortedFollowUps}
                  beforeTimestamp={entry.createdAt}
                  language={lang}
                  label={t("monitoringPreviousPhoto")}
                />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-bold text-foreground/70">{t("monitoringNewPhoto")}</p>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="sr-only"
                  aria-label={t("monitoringChoosePhoto")}
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    setUploadError(null);
                    try {
                      setImageDataUrl(await fileToImageData(file));
                      setImageName(file.name || "follow-up.jpg");
                    } catch {
                      setUploadError(t("monitoringUploadError"));
                    }
                  }}
                />
                {imageDataUrl ? (
                  <figure className="overflow-hidden rounded-xl border border-border bg-white">
                    <img src={imageDataUrl} alt={imageName} className="aspect-[4/3] w-full bg-muted object-contain" />
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-foreground/70">
                      <span className="truncate">{imageName}</span>
                      <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        className="font-bold text-primary-800"
                      >
                        {t("monitoringChangePhoto")}
                      </button>
                    </figcaption>
                  </figure>
                ) : (
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary-300 bg-white px-4 text-center text-sm font-semibold text-primary-800 hover:bg-primary-200/20"
                  >
                    <CameraIcon size={25} />
                    {t("monitoringChoosePhoto")}
                  </button>
                )}
              </div>
            </div>
            <label className="mt-3 block">
              <span className="mb-1.5 block text-sm font-semibold text-foreground">{t("monitoringNote")}</span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={500}
                placeholder={t("monitoringNotePlaceholder")}
                className="w-full resize-y rounded-xl border border-border bg-white px-3 py-2.5 text-sm text-foreground"
              />
            </label>
            {uploadError ? (
              <p role="alert" className="mt-2 text-sm text-severity-critical">{uploadError}</p>
            ) : null}
            <button
              type="button"
              onClick={() => void handleAddFollowUp()}
              disabled={!imageDataUrl || saving}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-on-primary hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {saving ? <SpinnerIcon size={18} /> : null}
              {saving ? t("monitoringUploading") : t("monitoringSaveFollowUp")}
            </button>
          </section>

          <section aria-labelledby="monitoring-timeline-heading">
            <h2 id="monitoring-timeline-heading" className="mb-3 font-heading text-lg text-foreground">
              {t("monitoringTimeline")}
            </h2>
            {sortedFollowUps.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-foreground/60">
                {t("monitoringNoFollowUps")}
              </p>
            ) : (
              <ol className="space-y-4">
                {sortedFollowUps.map((followUp, index) => {
                  const previous = sortedFollowUps[index - 1];
                  const beforeImage = previous?.imageDataUrl ?? entry.diagnosis.imageDataUrl;
                  const beforeArea = previous?.manualArea ?? timeline.originalManualArea;
                  return (
                    <li key={followUp.id} className="rounded-2xl border border-border bg-white p-4 shadow-sm">
                      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-semibold text-foreground">{t("monitoringFollowUpPhoto")}</h3>
                        <time className="text-xs text-foreground/55">
                          {formattedDate(followUp.createdAt, lang)}
                        </time>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <figure className="overflow-hidden rounded-xl border border-border">
                          <img
                            src={beforeImage}
                            alt={t("monitoringPreviousPhoto")}
                            className="aspect-[4/3] w-full bg-muted object-contain"
                          />
                          <figcaption className="px-3 py-2 text-xs font-semibold text-foreground/70">
                            {t("monitoringPreviousPhoto")}
                          </figcaption>
                        </figure>
                        <figure className="overflow-hidden rounded-xl border border-border">
                          <img
                            src={followUp.imageDataUrl}
                            alt={t("monitoringFollowUpPhoto")}
                            className="aspect-[4/3] w-full bg-muted object-contain"
                          />
                          <figcaption className="px-3 py-2 text-xs font-semibold text-foreground/70">
                            {t("monitoringFollowUpPhoto")} · {formattedDate(followUp.createdAt, lang)}
                          </figcaption>
                        </figure>
                      </div>
                      {followUp.note ? (
                        <p className="mt-3 rounded-lg bg-muted/70 px-3 py-2 text-sm leading-relaxed text-foreground/75">
                          <strong>{t("monitoringNote")}:</strong> {followUp.note}
                        </p>
                      ) : null}
                      {followUp.comparison ? (
                        <div className="mt-3 rounded-xl border border-border bg-canvas p-3">
                          <p className="font-bold text-foreground">
                            {t(STATUS_KEYS[followUp.comparison.status])}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-foreground/75">
                            {followUp.comparison.explanation}
                          </p>
                          {followUp.comparison.retakeAdvice ? (
                            <p className="mt-2 text-sm font-medium text-severity-moderate">
                              {t("monitoringRetakeAdvice")}: {followUp.comparison.retakeAdvice}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {followUp.comparison?.status === "unable-to-compare" &&
                      !followUp.comparison.retakeAdvice &&
                      followUp.comparison.explanation === t("monitoringComparisonFailed") ? (
                        <p className="mt-2 text-xs font-medium text-severity-moderate">
                          {t("monitoringComparisonFailed")}
                        </p>
                      ) : null}
                      {!followUp.comparison || followUp.comparison.status === "unable-to-compare" ? (
                        <button
                          type="button"
                          disabled={comparingId === followUp.id}
                          onClick={() => void compareFollowUp(followUp, timeline)}
                          className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-primary-300 px-3 py-2 text-sm font-semibold text-primary-800 disabled:opacity-50"
                        >
                          {comparingId === followUp.id ? <SpinnerIcon size={16} /> : null}
                          {t("monitoringRetryComparison")}
                        </button>
                      ) : null}
                      <LeafAreaAnnotator
                        imageDataUrl={followUp.imageDataUrl}
                        imageName={followUp.imageName}
                        value={followUp.manualArea}
                        onSave={(markup) => handleManualSave(followUp.id, markup)}
                      />
                      <div className="mt-3">
                        <ManualComparison beforeMarkup={beforeArea} afterMarkup={followUp.manualArea} />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </Card>
    </div>
  );
}
