import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Barcode as BarcodeIcon } from 'lucide-react';

interface BarcodeImageProps {
  value: string;
  width?: number; // bar width multiplier (typically 1.2 to 2)
  height?: number; // bar height in px (e.g. 36 to 60)
  displayValue?: boolean;
  fontSize?: number;
  className?: string;
  format?: 'CODE128' | 'CODE39' | 'EAN13' | 'UPC';
}

export function BarcodeImage({
  value,
  width = 1.4,
  height = 44,
  displayValue = true,
  fontSize = 11,
  className = '',
  format = 'CODE128',
}: BarcodeImageProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const rawText = (value || '').trim() || 'INV-EMPTY';
    // Clean text to avoid non-ASCII or unsupported characters in barcode
    const cleanText = rawText.replace(/[^\x20-\x7E]/g, '');

    if (!svgRef.current) return;

    try {
      JsBarcode(svgRef.current, cleanText || 'INV-0', {
        format,
        width,
        height,
        displayValue,
        fontSize,
        font: 'monospace',
        fontOptions: 'bold',
        textMargin: 2,
        margin: 2,
        lineColor: '#0f172a',
        background: '#ffffff',
      });
      setHasError(false);
    } catch {
      // Fallback attempt with simple alphanumeric
      try {
        const fallbackText = cleanText.replace(/[^A-Za-z0-9_-]/g, '-') || 'INV-0';
        JsBarcode(svgRef.current, fallbackText, {
          format: 'CODE128',
          width,
          height,
          displayValue,
          fontSize,
          margin: 2,
          lineColor: '#0f172a',
          background: '#ffffff',
        });
        setHasError(false);
      } catch {
        setHasError(true);
      }
    }
  }, [value, width, height, displayValue, fontSize, format]);

  return (
    <span className={`inline-block overflow-hidden rounded border border-slate-200 bg-white p-1 shadow-2xs ${className}`}>
      {hasError && (
        <span
          style={{ height }}
          className="inline-flex items-center justify-center gap-1.5 rounded bg-slate-50 px-3 text-xs text-slate-400"
          aria-label={`Barcode ${value}`}
        >
          <BarcodeIcon className="h-4 w-4" />
          <span className="font-mono text-[10px]">{value || 'Barcode'}</span>
        </span>
      )}
      <svg
        ref={svgRef}
        className={hasError ? 'hidden' : 'max-w-full h-auto block'}
        aria-label={`Barcode ${value}`}
      />
    </span>
  );
}
