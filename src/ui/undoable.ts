import { UndoConflictError, undoLog, type UndoToken } from "../db";
import type { FeedbackKind } from "./feedback";
import { toast } from "./Toast";

/**
 * Yazma işlemini geri alınabilir yapar: önce işlemi çalıştırır, sonra `message`
 * bildirimini "Geri al" düğmesiyle gösterir. İşlem hata fırlatırsa bildirim çıkmaz,
 * hata çağırana geçer. `message` sonuca göre metin üretebilir.
 */
export async function undoable<T>(
  fn: () => Promise<T>,
  message: string | ((result: T) => string),
  sound?: FeedbackKind | ((result: T) => FeedbackKind),
): Promise<T> {
  const { result, token } = await undoLog.track(fn);
  const text = typeof message === "function" ? message(result) : message;
  const kind = typeof sound === "function" ? sound(result) : sound;
  toast(
    text,
    kind,
    token
      ? {
          label: "Geri al",
          run: () => void undoToken(token),
        }
      : undefined,
  );
  return result;
}

/** Kaydı geri alır ve sonucu bildirir. */
export async function undoToken(token: UndoToken): Promise<void> {
  try {
    await undoLog.undo(token);
    toast("Geri alındı", "remove");
  } catch (e) {
    toast(e instanceof UndoConflictError ? e.message : "Geri alınamadı", "error");
  }
}
