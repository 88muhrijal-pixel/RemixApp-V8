import type { ChangeEvent, CompositionEvent } from 'react';

/**
 * Mengubah teks menjadi format Title Case (huruf awal tiap kata kapital,
 * sisa huruf dalam kata kecil), sambil mempertahankan spasi dan tanda baca
 * agar aman dipakai langsung saat mengetik maupun saat menyimpan data.
 */
export function toTitleCase(value: string): string {
  if (!value) return value;
  return value.replace(
    /(^|[\s(\[/\-–—,;:"'“‘|.])([a-zA-Z\u00C0-\u024F])([a-zA-Z\u00C0-\u024F']*)/g,
    (_match, prefix: string, first: string, rest: string) =>
      `${prefix}${first.toUpperCase()}${rest.toLowerCase()}`,
  );
}

export function toUppercaseText(value: string): string {
  if (!value) return value;
  return value.toUpperCase();
}

function restoreSelectionIfNeeded(
  el: HTMLInputElement | HTMLTextAreaElement,
  raw: string,
  next: string,
) {
  if (next === raw) return;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  if (
    start !== null &&
    end !== null &&
    typeof requestAnimationFrame === 'function'
  ) {
    requestAnimationFrame(() => {
      if (document.activeElement === el) {
        try {
          el.setSelectionRange(start, end);
        } catch {
          // Abaikan jika tipe input tidak mendukung selection range
        }
      }
    });
  }
}

export function handleTitleCaseInput(
  e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  onValue: (nextValue: string) => void,
): void {
  const el = e.currentTarget ?? e.target;
  const raw = el.value;
  const nativeEvent = e.nativeEvent as InputEvent | undefined;
  if (nativeEvent?.isComposing) {
    onValue(raw);
    return;
  }

  const next = toTitleCase(raw);
  onValue(next);
  restoreSelectionIfNeeded(el, raw, next);
}

export function handleTitleCaseCompositionEnd(
  e: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>,
  onValue: (nextValue: string) => void,
): void {
  const el = e.currentTarget;
  const raw = el.value;
  const next = toTitleCase(raw);
  if (next !== raw) {
    onValue(next);
    restoreSelectionIfNeeded(el, raw, next);
  }
}

export function handleUppercaseInput(
  e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  onValue: (nextValue: string) => void,
): void {
  const el = e.currentTarget ?? e.target;
  const raw = el.value;
  const nativeEvent = e.nativeEvent as InputEvent | undefined;
  if (nativeEvent?.isComposing) {
    onValue(raw);
    return;
  }

  const next = toUppercaseText(raw);
  onValue(next);
  restoreSelectionIfNeeded(el, raw, next);
}

export function handleUppercaseCompositionEnd(
  e: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>,
  onValue: (nextValue: string) => void,
): void {
  const el = e.currentTarget;
  const raw = el.value;
  const next = toUppercaseText(raw);
  if (next !== raw) {
    onValue(next);
    restoreSelectionIfNeeded(el, raw, next);
  }
}
