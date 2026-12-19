import { useEffect, useRef, useState } from "react";
import { db } from "../../db";
import { FaceIdIcon, FingerprintIcon } from "../../ui/icons";
import { biometricName, setPin, tryPin, useLock, verifyBiometric, waitMs } from "../../ui/lock";
import { PIN_LENGTHS, type PinLength } from "../../ui/pin";
import { PinPad } from "../../ui/PinPad";
import { useProfileName } from "../../ui/profile";
import { cx } from "../../ui/primitives";

type Step = "enter" | "forgot" | "wipe" | "new" | "confirm";

/**
 * Kilit ekranı. Uygulamanın yerine çizilir (kilitliyken sayfalar hiç çizilmez). Face ID
 * açıksa açılışta kendiliğinden sorar; olmazsa düğmesi tuş takımının solunda.
 * PIN unutulursa: Face ID varsa onunla doğrulayıp yeni PIN; yoksa veriler silinip baştan başlanır.
 */
export function LockScreen() {
  const { settings } = useLock();
  const name = useProfileName();
  const [step, setStep] = useState<Step>("enter");
  const [pin, setPinText] = useState("");
  const [first, setFirst] = useState("");
  const [length, setLength] = useState<PinLength>(settings?.length ?? 6);
  const [shake, setShake] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [wait, setWait] = useState(() => waitMs());
  const [busy, setBusy] = useState(false);
  const bio = Boolean(settings?.credentialId);
  const BioIcon = biometricName() === "Parmak izi" ? FingerprintIcon : FaceIdIcon;

  // Bekleme süresi geri sayımı.
  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setInterval(() => setWait(waitMs()), 500);
    return () => window.clearInterval(t);
  }, [wait > 0]);

  // Açılışta bir kez Face ID'yi dene (tarayıcı dokunuş isterse sessizce düşer, düğme kalır).
  const asked = useRef(false);
  useEffect(() => {
    if (!bio) return;
    const t = window.setTimeout(() => {
      if (asked.current) return;
      asked.current = true;
      void verifyBiometric();
    }, 250);
    return () => window.clearTimeout(t);
  }, [bio]);

  function fail(text: string) {
    setShake((n) => n + 1);
    setMessage(text);
    setPinText("");
  }

  async function submit(value: string) {
    if (step === "enter") {
      setBusy(true);
      const r = await tryPin(value);
      setBusy(false);
      if (r.ok) return;
      setWait(r.wait);
      fail(r.wait > 0 ? "Çok fazla yanlış deneme" : "PIN yanlış");
    } else if (step === "new") {
      setFirst(value);
      setPinText("");
      setMessage(null);
      setStep("confirm");
    } else if (step === "confirm") {
      if (value !== first) {
        setStep("new");
        setFirst("");
        return fail("PIN'ler eşleşmedi, yeniden belirle");
      }
      await setPin(value, length);
    }
  }

  async function forgotWithBio() {
    if (await verifyBiometric({ unlock: false })) {
      setMessage(null);
      setPinText("");
      setStep("new");
    } else setMessage(`${biometricName()} doğrulanamadı`);
  }

  const titles: Record<Step, string> = {
    enter: "PIN'ini gir",
    forgot: "PIN'i mi unuttun?",
    wipe: "Bütün veriler silinsin mi?",
    new: "Yeni PIN belirle",
    confirm: "Yeni PIN'i tekrar gir",
  };
  const seconds = Math.ceil(wait / 1000);

  return (
    <div className="lock-screen fixed inset-0 overflow-y-auto text-white">
      <main className="mx-auto flex min-h-full w-full max-w-[430px] flex-col items-center px-6 pt-[max(48px,calc(env(safe-area-inset-top)+28px))] pb-[max(28px,env(safe-area-inset-bottom))]">
        <div className="flex flex-col items-center gap-5 text-center">
          <span className="flex items-center gap-1.5 opacity-90" aria-hidden="true">
            <span className="text-[19px] font-extrabold tracking-[-0.02em] italic">Finans</span>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17" />
            </svg>
          </span>
          <div className="flex flex-col gap-1.5">
            {step === "enter" && name && <p className="text-[15px] font-semibold opacity-70">Tekrar hoş geldin, {name}</p>}
            <h1 className="text-[24px] font-bold tracking-[-0.02em]">{titles[step]}</h1>
            <p aria-live="polite" className={cx("min-h-5 text-[14px] font-semibold", message ? "text-[#FFC9D2]" : "opacity-0")}>
              {wait > 0 && step === "enter" ? `${seconds} sn sonra yeniden dene` : (message ?? ".")}
            </p>
          </div>
        </div>

        {(step === "enter" || step === "new" || step === "confirm") && (
          <div className="mt-auto flex flex-col items-center gap-6 pt-8">
            <PinPad
              key={step}
              label={titles[step]}
              tone="dark"
              length={step === "enter" ? (settings?.length ?? 6) : length}
              value={pin}
              onChange={(v) => {
                setPinText(v);
                if (v) setMessage(null);
              }}
              onComplete={submit}
              shake={shake}
              disabled={busy || (step === "enter" && wait > 0)}
              leftKey={
                step === "enter" && bio ? (
                  <button
                    type="button"
                    onClick={() => void verifyBiometric()}
                    aria-label={`${biometricName()} ile aç`}
                    className="flex size-[74px] items-center justify-center rounded-full text-white"
                  >
                    <BioIcon size={30} />
                  </button>
                ) : undefined
              }
            />
            {step === "enter" ? (
              <button type="button" onClick={() => (setStep("forgot"), setMessage(null))} className="h-11 px-4 text-[14px] font-semibold text-white/75">
                PIN'i unuttum
              </button>
            ) : step === "new" ? (
              <button
                type="button"
                onClick={() => (setLength(length === 6 ? 4 : 6), setPinText(""))}
                className="h-11 px-4 text-[14px] font-semibold text-white/75"
              >
                {PIN_LENGTHS.find((l) => l !== length)} haneli PIN kullan
              </button>
            ) : (
              <span className="h-11" />
            )}
          </div>
        )}

        {step === "forgot" && (
          <div className="mt-auto flex w-full flex-col gap-3 pt-8">
            <p className="mb-2 text-center text-[15px] leading-relaxed font-medium text-white/75">
              {bio
                ? `${biometricName()} ile doğrula, yeni bir PIN belirle. Verilerine dokunulmaz.`
                : "Veriler yalnızca bu cihazda ve PIN'siz açılamaz. Baştan başlamak için verileri silmen gerekir; yedeğin varsa sonra Ayarlar'dan geri yükleyebilirsin."}
            </p>
            {bio && (
              <button type="button" onClick={forgotWithBio} className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold text-ink">
                <BioIcon size={20} />
                {biometricName()} ile doğrula
              </button>
            )}
            <button
              type="button"
              onClick={() => setStep("wipe")}
              className={cx("h-[52px] rounded-full text-[15px] font-bold", bio ? "text-white/75" : "glass text-white")}
            >
              Verileri sil ve baştan başla
            </button>
            <button type="button" onClick={() => setStep("enter")} className="h-12 text-[15px] font-semibold text-white/75">
              Geri dön
            </button>
          </div>
        )}

        {step === "wipe" && (
          <div className="mt-auto flex w-full flex-col gap-3 pt-8">
            <p className="mb-2 text-center text-[15px] leading-relaxed font-medium text-white/75">
              Harcamalar, bakiyeler, kumbaralar ve ayarlar bu cihazdan silinir; geri alınamaz. Uygulama boş açılır, yedeğin varsa
              Ayarlar &gt; Geri yükle ile geri getirebilirsin.
            </p>
            <button type="button" onClick={wipeAll} className="h-[52px] rounded-full bg-[#FF5A6E] text-[15px] font-bold text-white">
              Evet, hepsini sil
            </button>
            <button type="button" onClick={() => setStep("enter")} className="h-12 text-[15px] font-semibold text-white/75">
              Vazgeç
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

/** Bütün verileri ve bu uygulamanın cihaz ayarlarını siler, uygulamayı boş açar. */
async function wipeAll() {
  db.close();
  await db.delete();
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("finans:")) localStorage.removeItem(k);
  } catch {
    /* yok say */
  }
  window.location.replace("/");
}
