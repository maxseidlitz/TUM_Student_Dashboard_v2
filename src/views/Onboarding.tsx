import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarDays, GraduationCap, PartyPopper, Sparkles } from "lucide-react";
import { useSettings } from "../stores/settings";
import { useData } from "../stores/data";
import { Button } from "../components/ui";
import { ImportForm } from "../components/ImportDialog";
import type { ImportResult } from "../lib/icalImport";

export default function Onboarding() {
  const { t } = useTranslation();
  const settings = useSettings();
  const data = useData();
  const [step, setStep] = useState(0);
  const [scheduleResult, setScheduleResult] = useState<ImportResult | null>(null);
  const [examsResult, setExamsResult] = useState<ImportResult | null>(null);

  const finish = () => void settings.set("onboarding_done", "1");

  const steps = [
    // 0 – Willkommen
    <div key="welcome" className="text-center">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-accent-soft text-accent flex items-center justify-center mb-5">
        <Sparkles size={26} />
      </div>
      <h1 className="text-[24px] font-semibold tracking-tight mb-3">
        {t("onboarding.welcomeTitle")}
      </h1>
      <p className="text-graphite leading-relaxed mb-8 max-w-md mx-auto">
        {t("onboarding.welcomeBody")}
      </p>
      <Button variant="primary" onClick={() => setStep(1)}>
        {t("onboarding.welcomeStart")}
      </Button>
    </div>,

    // 1 – Stundenplan
    <div key="schedule">
      <div className="flex items-center gap-3 mb-2">
        <CalendarDays size={20} className="text-accent" />
        <h1 className="text-[20px] font-semibold tracking-tight">
          {t("onboarding.scheduleTitle")}
        </h1>
      </div>
      <p className="text-graphite text-[13px] leading-relaxed mb-5">
        {t("onboarding.scheduleBody")}
      </p>
      <ImportForm mode="schedule" onDone={setScheduleResult} />
      <div className="flex justify-between mt-8">
        <Button variant="ghost" onClick={() => setStep(2)}>
          {t("common.skip")}
        </Button>
        <Button variant="primary" onClick={() => setStep(2)} disabled={!scheduleResult}>
          {t("common.next")}
        </Button>
      </div>
    </div>,

    // 2 – Prüfungen (optional)
    <div key="exams">
      <div className="flex items-center gap-3 mb-2">
        <GraduationCap size={20} className="text-accent" />
        <h1 className="text-[20px] font-semibold tracking-tight">
          {t("onboarding.examsTitle")}
        </h1>
      </div>
      <p className="text-graphite text-[13px] leading-relaxed mb-5">
        {t("onboarding.examsBody")}
      </p>
      <ImportForm mode="exams" onDone={setExamsResult} />
      <div className="flex justify-between mt-8">
        <Button variant="ghost" onClick={() => setStep(3)}>
          {t("common.skip")}
        </Button>
        <Button variant="primary" onClick={() => setStep(3)} disabled={!examsResult}>
          {t("common.next")}
        </Button>
      </div>
    </div>,

    // 3 – Fertig
    <div key="done" className="text-center">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-ok-soft text-ok flex items-center justify-center mb-5">
        <PartyPopper size={26} />
      </div>
      <h1 className="text-[24px] font-semibold tracking-tight mb-2">
        {t("onboarding.doneTitle")}
      </h1>
      <p className="text-graphite mb-1">{t("onboarding.doneBody")}</p>
      <p className="font-mono text-[13px] tabular-nums mb-6">
        {t("onboarding.summary", {
          events: data.events.length,
          exams: data.exams.length,
          modules: data.modules.length,
        })}
      </p>
      <p className="text-[12px] text-graphite mb-8 max-w-sm mx-auto">
        {t("onboarding.aiHint")}
      </p>
      <Button variant="primary" onClick={finish}>
        {t("onboarding.toDashboard")}
      </Button>
    </div>,
  ];

  return (
    <div className="h-full flex items-center justify-center bg-paper p-8">
      <div className="w-full max-w-xl">
        <div className="eyebrow text-center mb-4">
          {t("onboarding.step", { step: step + 1, total: steps.length })}
        </div>
        <div className="card p-8 view-in" key={step}>
          {steps[step]}
        </div>
      </div>
    </div>
  );
}
