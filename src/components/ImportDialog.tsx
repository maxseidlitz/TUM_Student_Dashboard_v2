import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight } from "lucide-react";
import { fetchIcs, importExamsIcs, importScheduleIcs, type ImportResult } from "../lib/icalImport";
import { useSettings } from "../stores/settings";
import { useData } from "../stores/data";
import { toast } from "../stores/toasts";
import { Button, Input, Label } from "./ui";
import { Modal } from "./Modal";

export function ImportForm({
  mode,
  onDone,
  autoFocus = true,
}: {
  mode: "schedule" | "exams";
  onDone?: (r: ImportResult) => void;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const settings = useSettings();
  const urlKey = mode === "schedule" ? "schedule_ical_url" : "exams_ical_url";
  const [url, setUrl] = useState(settings.get(urlKey));
  const [busy, setBusy] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const run = async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const ics = await fetchIcs(url);
      const r =
        mode === "schedule" ? await importScheduleIcs(ics) : await importExamsIcs(ics);
      await settings.set(urlKey, url.trim());
      setResult(r);
      await useData.getState().reload();
      onDone?.(r);
    } catch (e) {
      toast.error(t("errors.import", { message: String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <Label>{t("importDialog.urlLabel")}</Label>
        <div className="flex gap-2">
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={t("importDialog.placeholder")}
            autoFocus={autoFocus}
            onKeyDown={(e) => e.key === "Enter" && void run()}
          />
          <Button variant="primary" onClick={() => void run()} disabled={!url.trim() || busy}>
            {busy ? t("importDialog.running") : t("importDialog.run")}
          </Button>
        </div>
      </div>

      <button
        onClick={() => setShowHint(!showHint)}
        className="inline-flex items-center gap-1 text-[12px] text-graphite hover:text-ink cursor-pointer"
      >
        {showHint ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {t("importDialog.hintTitle")}
      </button>
      {showHint && (
        <p className="text-[12px] text-graphite bg-surface-2 rounded-md px-3 py-2 leading-relaxed">
          {t("importDialog.hint")}
        </p>
      )}

      {result && (
        <div className="text-[13px] rounded-md bg-ok-soft text-ok px-3 py-2 space-y-0.5">
          {result.imported === 0 && result.duplicates === 0 ? (
            <div>{t("importDialog.nothingFound")}</div>
          ) : (
            <>
              <div>{t("importDialog.resultImported", { count: result.imported })}</div>
              {result.duplicates > 0 && (
                <div>{t("importDialog.resultDuplicates", { count: result.duplicates })}</div>
              )}
              {result.modulesCreated > 0 && (
                <div>{t("importDialog.resultModules", { count: result.modulesCreated })}</div>
              )}
            </>
          )}
          {result.skippedRecurring > 0 && (
            <div className="text-warn">
              {t("importDialog.resultRecurring", { count: result.skippedRecurring })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ImportDialog({
  mode,
  onClose,
}: {
  mode: "schedule" | "exams";
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal title={t("importDialog.title")} onClose={onClose} wide>
      <ImportForm mode={mode} />
    </Modal>
  );
}
