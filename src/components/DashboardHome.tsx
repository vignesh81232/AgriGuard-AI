import { getDisease, getLocalized } from "../data/diseases";
import { useI18n } from "../i18n";
import type { Crop, TranslationKey } from "../i18n/translations";
import { getDiagnosisStatus } from "../lib/diagnose";
import type { DiagnosisHistoryEntry } from "../lib/localAccounts";
import { AlertTriangleIcon, ArrowDownIcon, CheckCircleIcon, LeafIcon, SproutIcon } from "./icons";

const CROP_KEYS: Record<Crop, TranslationKey> = {
  tomato: "cropTomato",
  corn: "cropCorn",
  potato: "cropPotato",
  rice: "cropRice",
  wheat: "cropWheat",
  apple: "cropApple",
  grape: "cropGrape",
};

interface Props {
  username: string;
  history: DiagnosisHistoryEntry[];
  onStartScan: () => void;
  onSelectDiagnosis: (entry: DiagnosisHistoryEntry) => void;
}

export default function DashboardHome({
  username,
  history,
  onStartScan,
  onSelectDiagnosis,
}: Props) {
  const { t, lang } = useI18n();
  const healthyCount = history.filter(
    (entry) => getDiagnosisStatus(entry.diagnosis) === "healthy",
  ).length;
  const attentionCount = history.length - healthyCount;
  const healthRate = history.length ? Math.round((healthyCount / history.length) * 100) : 0;
  const numberFormat = new Intl.NumberFormat(lang);

  return (
    <div className="dashboard-entry dashboard-stagger space-y-6">
      <section className="dashboard-hero relative overflow-hidden rounded-3xl bg-primary-800 px-6 py-7 text-white shadow-lg sm:px-8 sm:py-9">
        <div className="relative z-10 max-w-xl">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white/85">
            <SproutIcon size={15} />
            {t("brand")}
          </span>
          <h1 className="font-heading text-3xl leading-tight sm:text-4xl">
            {t("dashboardWelcome", { username })}
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/75 sm:text-base">
            {t("dashboardSummary")}
          </p>
          <button
            type="button"
            onClick={onStartScan}
            className="mt-6 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-primary-800 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-100 active:translate-y-0"
          >
            <LeafIcon size={18} />
            {t("dashboardStartScan")}
            <ArrowDownIcon size={16} className="-rotate-90" />
          </button>
        </div>
        <div aria-hidden="true" className="dashboard-orbit dashboard-orbit-one" />
        <div aria-hidden="true" className="dashboard-orbit dashboard-orbit-two" />
        <LeafIcon
          aria-hidden="true"
          size={150}
          className="dashboard-hero-leaf absolute -bottom-8 right-4 hidden text-white/10 sm:block"
        />
      </section>

      <section aria-label={t("dashboardSummary")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="dashboard-stat rounded-2xl border border-border bg-white p-4 shadow-sm">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary-200/60 text-primary-800">
            <LeafIcon size={20} />
          </span>
          <p className="mt-4 text-2xl font-bold text-foreground">{numberFormat.format(history.length)}</p>
          <h2 className="mt-0.5 text-sm font-semibold text-foreground/60">{t("dashboardScanCount")}</h2>
        </article>
        <article className="dashboard-stat rounded-2xl border border-border bg-white p-4 shadow-sm">
          <span className="flex size-10 items-center justify-center rounded-xl bg-severity-mild/10 text-severity-mild">
            <CheckCircleIcon size={20} />
          </span>
          <p className="mt-4 text-2xl font-bold text-foreground">{numberFormat.format(healthyCount)}</p>
          <h2 className="mt-0.5 text-sm font-semibold text-foreground/60">{t("dashboardHealthyCount")}</h2>
        </article>
        <article className="dashboard-stat rounded-2xl border border-border bg-white p-4 shadow-sm">
          <span className="flex size-10 items-center justify-center rounded-xl bg-severity-moderate/15 text-severity-moderate">
            <AlertTriangleIcon size={20} />
          </span>
          <p className="mt-4 text-2xl font-bold text-foreground">{numberFormat.format(attentionCount)}</p>
          <h2 className="mt-0.5 text-sm font-semibold text-foreground/60">{t("dashboardAttentionCount")}</h2>
        </article>
        <article className="dashboard-stat rounded-2xl border border-border bg-white p-4 shadow-sm">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent/20 text-foreground">
            <SproutIcon size={20} />
          </span>
          <p className="mt-4 text-2xl font-bold text-foreground">{numberFormat.format(healthRate)}%</p>
          <h2 className="mt-0.5 text-sm font-semibold text-foreground/60">{t("dashboardHealthRate")}</h2>
        </article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-heading text-lg text-foreground">{t("dashboardRecentTitle")}</h2>
            <p className="mt-0.5 text-sm text-foreground/55">{t("navRecents")}</p>
          </div>
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary-200/50 text-primary-700">
            <LeafIcon size={19} />
          </span>
        </div>
        {history.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm leading-relaxed text-foreground/60 sm:px-6">
            {t("dashboardEmpty")}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {history.slice(0, 3).map((entry) => {
              const disease = getLocalized(getDisease(entry.diagnosis.diseaseId), lang);
              const name =
                entry.diagnosis.diseaseId === "unclassified-disease"
                  ? entry.diagnosis.modelLabel ?? disease.name
                  : disease.name;
              const status = getDiagnosisStatus(entry.diagnosis);
              const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(entry.createdAt);
              const crop = entry.diagnosis.crop
                ? t(CROP_KEYS[entry.diagnosis.crop])
                : t("historyCropUnknown");

              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => onSelectDiagnosis(entry)}
                    className="group flex w-full cursor-pointer items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-primary-200/15 sm:px-6"
                  >
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                        status === "healthy"
                          ? "bg-severity-mild/10 text-severity-mild"
                          : "bg-severity-moderate/15 text-severity-moderate"
                      }`}
                    >
                      {status === "healthy" ? <CheckCircleIcon size={19} /> : <AlertTriangleIcon size={19} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-foreground">{name}</span>
                      <span className="mt-0.5 block truncate text-xs text-foreground/55">
                        {crop} · {date}
                      </span>
                    </span>
                    <span className="hidden text-xs font-semibold text-primary-700 sm:block">
                      {t("dashboardViewResults")}
                    </span>
                    <ArrowDownIcon
                      size={16}
                      className="-rotate-90 shrink-0 text-foreground/35 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-700"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
