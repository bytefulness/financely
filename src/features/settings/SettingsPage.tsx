import { useState } from "react";
import { usePrivacy } from "../../ui/privacy";
import { setProfileName, useProfileName } from "../../ui/profile";
import { BackHeader, Card, FieldLabel } from "../../ui/primitives";

export function SettingsPage() {
  const name = useProfileName();
  const privacy = usePrivacy();
  const [draft, setDraft] = useState(name);

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Ayarlar" back="/" />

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
    </div>
  );
}
