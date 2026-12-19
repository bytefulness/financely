import { useEffect, useState } from "react";
import {
  LOCK_DELAYS,
  biometricAvailable,
  biometricName,
  disableBiometric,
  disableLock,
  enableBiometric,
  setDelay,
  setPin,
  useLock,
  verifyPin,
} from "../../ui/lock";
import { PIN_LENGTHS, type PinLength } from "../../ui/pin";
import { PinPad } from "../../ui/PinPad";
import { Card, FieldLabel, PrimaryButton, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { toast } from "../../ui/Toast";

type Mode = "create" | "change" | "disable";

const DELAY_LABEL: Record<(typeof LOCK_DELAYS)[number], string> = {
  0: "Hemen",
  60: "1 dakika sonra",
  300: "5 dakika sonra",
  900: "15 dakika sonra",
};

/** Ayarlar: uygulama kilidi (PIN), Face ID ve otomatik kilit süresi. */
export function LockSettings() {
  const { settings } = useLock();
  const [mode, setMode] = useState<Mode | null>(null);
  const [bioOk, setBioOk] = useState(false);
  const on = settings !== null;
  const bio = biometricName();

  useEffect(() => {
    void biometricAvailable().then(setBioOk);
  }, []);

  async function toggleBio() {
    if (settings?.credentialId) {
      disableBiometric();
      toast(`${bio} kapatıldı`, "success");
    } else if (await enableBiometric()) toast(`${bio} açıldı`, "success");
    else toast(`${bio} açılamadı`, "error");
  }

  return (
    <Card className="flex flex-col p-[18px] pt-2 pb-2">
      <Row
        title="Uygulama kilidi"
        hint={on ? "Açılışta ve uygulamaya dönünce PIN sorulur." : "Açılışta PIN sorar; telefonu birine verdiğinde verilerin görünmez."}
        on={on}
        onChange={() => setMode(on ? "disable" : "create")}
      />
      {on && (
        <>
          {bioOk && (
            <div className="border-t border-line-soft">
              <Row title={`${bio} ile aç`} hint="PIN yerine; PIN'i unutursan yenisini belirlemek için de." on={Boolean(settings.credentialId)} onChange={toggleBio} />
            </div>
          )}
          <div className="flex flex-col gap-2 border-t border-line-soft py-3">
            <FieldLabel htmlFor="lock-delay">Otomatik kilit</FieldLabel>
            <select
              id="lock-delay"
              value={settings.delay}
              onChange={(e) => setDelay(Number(e.target.value))}
              className="h-12 appearance-none rounded-[18px] border border-line bg-surface bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2214%22 height=%2214%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236E6A85%22 stroke-width=%222.2%22 stroke-linecap=%22round%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_16px_center] bg-no-repeat px-4 text-[16px] font-semibold outline-none focus:border-accent"
            >
              {LOCK_DELAYS.map((d) => (
                <option key={d} value={d}>
                  Arka plana geçince: {DELAY_LABEL[d]}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={() => setMode("change")} className="-mx-1 flex h-12 items-center border-t border-line-soft px-1 text-[15px] font-bold text-accent-ink">
            PIN'i değiştir
          </button>
        </>
      )}

      <Sheet
        open={mode !== null}
        onClose={() => setMode(null)}
        title={mode === "create" ? "Uygulama kilidi" : mode === "change" ? "PIN'i değiştir" : "Kilidi kapat"}
      >
        {mode && <PinFlow key={mode} mode={mode} offerBio={bioOk && !settings?.credentialId} onDone={() => setMode(null)} />}
      </Sheet>
    </Card>
  );
}

type Step = "current" | "new" | "confirm" | "bio";

function PinFlow({ mode, offerBio, onDone }: { mode: Mode; offerBio: boolean; onDone: () => void }) {
  const { settings } = useLock();
  const [step, setStep] = useState<Step>(mode === "create" ? "new" : "current");
  const [length, setLength] = useState<PinLength>(settings?.length ?? 6);
  const [pin, setPinText] = useState("");
  const [first, setFirst] = useState("");
  const [shake, setShake] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const bio = biometricName();

  function fail(text: string) {
    setShake((n) => n + 1);
    setMessage(text);
    setPinText("");
  }

  async function submit(value: string) {
    if (step === "current") {
      if (!(await verifyPin(value))) return fail("PIN yanlış");
      if (mode === "disable") {
        disableLock();
        toast("Uygulama kilidi kapatıldı", "success");
        return onDone();
      }
      setPinText("");
      setMessage(null);
      return setStep("new");
    }
    if (step === "new") {
      setFirst(value);
      setPinText("");
      setMessage(null);
      return setStep("confirm");
    }
    if (value !== first) {
      setStep("new");
      setFirst("");
      return fail("PIN'ler eşleşmedi, yeniden belirle");
    }
    await setPin(value, length);
    if (mode === "create" && offerBio) return setStep("bio");
    toast(mode === "create" ? "Uygulama kilidi açıldı" : "PIN değiştirildi", "success");
    onDone();
  }

  if (step === "bio") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-body leading-relaxed font-medium text-muted">
          Kilidi {inSentence(bio)} ile de açabilirsin. PIN'i unutursan yenisini belirlemek için de {inSentence(bio)} kullanılır.
        </p>
        <PrimaryButton
          onClick={async () => {
            const ok = await enableBiometric();
            toast(ok ? `Kilit açıldı · ${bio} hazır` : `${bio} açılamadı; Ayarlar'dan yeniden deneyebilirsin`, ok ? "success" : "error");
            onDone();
          }}
        >
          {bio === "Parmak izi" ? "Parmak izini aç" : `${bio}'yi aç`}
        </PrimaryButton>
        <button
          type="button"
          onClick={() => {
            toast("Uygulama kilidi açıldı", "success");
            onDone();
          }}
          className="h-12 rounded-full text-[15px] font-bold text-accent-ink"
        >
          Şimdi değil
        </button>
      </div>
    );
  }

  const title = step === "current" ? "Şu anki PIN'ini gir" : step === "new" ? "Yeni PIN belirle" : "Yeni PIN'i tekrar gir";
  return (
    <div className="flex flex-col items-center gap-6 pt-2 pb-2">
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="text-[16px] font-bold">{title}</span>
        <span aria-live="polite" className={cx("min-h-5 text-label font-semibold", message ? "text-negative" : "text-muted")}>
          {message ?? (step === "new" && mode === "create" ? "Unutursan veriler açılamaz; yedek almayı unutma." : "")}
        </span>
      </div>
      <PinPad
        key={step}
        label={title}
        length={step === "current" ? (settings?.length ?? 6) : length}
        value={pin}
        onChange={(v) => {
          setPinText(v);
          if (v) setMessage(null);
        }}
        onComplete={submit}
        shake={shake}
      />
      {step === "new" ? (
        <button type="button" onClick={() => (setLength(length === 6 ? 4 : 6), setPinText(""))} className="h-11 text-[14px] font-semibold text-accent-ink">
          {PIN_LENGTHS.find((l) => l !== length)} haneli PIN kullan
        </button>
      ) : (
        <span className="h-11" />
      )}
    </div>
  );
}

/** Cümle içinde: "Face ID" özel ad kalır, "Parmak izi" küçük harfle. */
const inSentence = (name: string) => (name === "Parmak izi" ? "parmak izi" : name);

function Row({ title, hint, on, onChange }: { title: string; hint: string; on: boolean; onChange: () => void }) {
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
        onClick={onChange}
        className={`relative h-8 w-[52px] flex-none rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}
      >
        <span className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
      </button>
    </div>
  );
}
