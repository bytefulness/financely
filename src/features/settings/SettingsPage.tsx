import { useRef, useState } from "react";
import { db } from "../../db";
import { backupFileName, exportBackup, parseBackup, restoreBackup, type Backup } from "../../db/backup";
import { shortDate } from "../../domain/format";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { MAX_CUTOFF, periodOf } from "../../domain/cycle";
import { monthName } from "../../domain/format";
import { MAX_DUE_DAY, periodSpan, setCutoff, setDueDay, useCutoff, useDueDay } from "../../ui/cycle";
import { canVibrate, useFeedbackPrefs } from "../../ui/feedback";
import { DownloadIcon, UploadIcon } from "../../ui/icons";
import { usePrivacy } from "../../ui/privacy";
import { setProfileName, useProfileName } from "../../ui/profile";
import { Card, ErrorText, FieldLabel } from "../../ui/primitives";
import { toast } from "../../ui/Toast";
import { useToday } from "../../ui/useToday";
import { LockSettings } from "./LockSettings";

const LAST_BACKUP_KEY = "finans:lastBackup";

function readLastBackup(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function SettingsPage() {
  const name = useProfileName();
  const privacy = usePrivacy();
  const prefs = useFeedbackPrefs();
  const [draft, setDraft] = useState(name);
  const today = useToday();
  const fileRef = useRef<HTMLInputElement>(null);
  const [lastBackup, setLastBackup] = useState(readLastBackup);
  const [pending, setPending] = useState<{ backup: Backup; summary: string } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  async function download() {
    const backup = await exportBackup(db);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFileName(today);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    try {
      localStorage.setItem(LAST_BACKUP_KEY, today);
    } catch {
      /* yok say */
    }
    setLastBackup(today);
    toast("Yedek indirildi", "success");
  }

  async function pick(file: File | undefined) {
    setImportError(null);
    if (!file) return;
    const result = parseBackup(await file.text(), today);
    if (fileRef.current) fileRef.current.value = "";
    if (!result.ok) return setImportError(result.error);
    const c = result.counts;
    const when = result.backup.exportedAt.slice(0, 10);
    setPending({
      backup: result.backup,
      summary: `${/^\d{4}-\d{2}-\d{2}$/.test(when) ? `${shortDate(when, today)} tarihli yedek: ` : ""}${c.expenses} harcama, ${c.snapshots} bakiye girişi, ${c.movements} hareket, ${c.goldTrades} altın işlemi, ${c.pots} kumbara.`,
    });
  }

  async function restore() {
    if (!pending) return;
    try {
      await restoreBackup(db, pending.backup);
      toast("Yedek geri yüklendi", "success");
    } catch {
      toast("Geri yüklenemedi; mevcut veri değişmedi.", "error");
    }
    setPending(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex h-11 items-center">
        <h1 className="text-[26px] font-bold tracking-[-0.02em]">Ayarlar</h1>
      </header>

      <Card className="flex flex-col gap-2 p-[18px]">
        <FieldLabel htmlFor="profile-name">Selamlamada görünecek isim</FieldLabel>
        <input
          id="profile-name"
          value={draft}
          maxLength={24}
          autoComplete="given-name"
          placeholder="İsteğe bağlı"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => setProfileName(draft)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="h-12 rounded-[18px] border border-line px-4 text-[16px] font-semibold outline-none focus:border-accent"
        />
        <span className="text-label text-muted">Yalnızca bu cihazda tutulur.</span>
      </Card>

      <Card className="flex items-center justify-between gap-3 p-[18px]">
        <span className="flex flex-col gap-0.5">
          <span className="text-body font-bold">Tutarları gizle</span>
          <span className="text-label text-muted">Ekranda ₺ •••••• görünür; ana ekrandaki göz düğmesiyle aynı.</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={privacy.hidden}
          aria-label="Tutarları gizle"
          onClick={privacy.toggle}
          className={`relative h-8 w-[52px] flex-none rounded-full transition-colors ${privacy.hidden ? "bg-accent" : "bg-line"}`}
        >
          <span className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform ${privacy.hidden ? "translate-x-5" : ""}`} />
        </button>
      </Card>

      <LockSettings />

      <CutoffCard today={today} />

      <Card className="flex flex-col p-[18px] pt-2 pb-2">
        <SwitchRow
          title="Sesler"
          hint="Kayıt, silme ve bütçe uyarısında kısa, kısık tınılar. iPhone'da sessiz moddayken çalmaz."
          on={prefs.sound}
          onChange={prefs.setSound}
        />
        {canVibrate && (
          <div className="border-t border-line-soft">
            <SwitchRow title="Titreşim" hint="Tuşlara ve kayıtlara hafif titreşim." on={prefs.haptics} onChange={prefs.setHaptics} />
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-[18px]">
        <span className="flex flex-col gap-0.5">
          <span className="text-body font-bold">Yedek</span>
          <span className="text-label leading-snug text-muted">
            Veriler yalnızca bu cihazda. Telefon değişirse ya da tarayıcı verisi silinirse kaybolmaması için ara sıra yedek indir.
            {lastBackup ? ` Son yedek: ${shortDate(lastBackup, today)}.` : " Henüz yedek alınmadı."}
          </span>
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={download} className="flex h-12 items-center justify-center gap-2 rounded-full bg-ink text-[14px] font-bold text-white">
            <DownloadIcon size={17} />
            Yedeği indir
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-accent-soft text-[14px] font-bold text-accent-ink"
          >
            <UploadIcon size={17} />
            Geri yükle
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => pick(e.target.files?.[0])} aria-label="Yedek dosyası" />
        {importError && <ErrorText>{importError}</ErrorText>}
      </Card>

      <ConfirmSheet open={pending !== null} title="Yedek geri yüklensin mi?" confirmLabel="Geri yükle" onConfirm={restore} onClose={() => setPending(null)}>
        Bu cihazdaki bütün veriler yedektekilerle değiştirilir. {pending?.summary}
      </ConfirmSheet>
    </div>
  );
}

function SwitchRow({ title, hint, on, onChange }: { title: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="flex flex-col gap-0.5">
        <span className="text-body font-bold">{title}</span>
        <span className="text-label leading-snug text-muted">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        onClick={() => onChange(!on)}
        className={`relative h-8 w-[52px] flex-none rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}
      >
        <span className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
      </button>
    </div>
  );
}

const SELECT_CLASS =
  "h-12 appearance-none rounded-[18px] border border-line bg-surface bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2214%22 height=%2214%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236E6A85%22 stroke-width=%222.2%22 stroke-linecap=%22round%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_16px_center] bg-no-repeat px-4 text-[16px] font-semibold outline-none focus:border-accent";

/** Kredi kartı: kesim günü ekstre dönemini ve taksit aylarını, son ödeme günü ekstrenin vadesini belirler. */
function CutoffCard({ today }: { today: string }) {
  const cutoff = useCutoff();
  const dueDay = useDueDay();
  const period = periodOf(today, cutoff);
  return (
    <Card className="flex flex-col gap-2 p-[18px]">
      <FieldLabel htmlFor="cutoff">Kart hesap kesim günü</FieldLabel>
      <select id="cutoff" value={cutoff} onChange={(e) => setCutoff(Number(e.target.value))} className={SELECT_CLASS}>
        <option value={0}>Ay sonu</option>
        {Array.from({ length: MAX_CUTOFF }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            Her ayın {d}. günü
          </option>
        ))}
      </select>
      <FieldLabel htmlFor="dueDay">Son ödeme günü</FieldLabel>
      <select id="dueDay" value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))} className={SELECT_CLASS}>
        <option value={0}>Belirtilmedi</option>
        {Array.from({ length: MAX_DUE_DAY }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            Her ayın {d}. günü
          </option>
        ))}
      </select>
      <span className="text-label leading-snug text-muted">
        Kart ekstresi bu günlere göre izlenir; şu anki ekstre: {monthName(period)} ({periodSpan(period, cutoff)}). Harcama ve bütçe
        takvim ayına göre sayılır.
      </span>
    </Card>
  );
}
