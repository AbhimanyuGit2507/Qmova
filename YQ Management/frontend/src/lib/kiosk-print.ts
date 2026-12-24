/** `?print=1` prints on 80 mm paper, `?print=58` on 58 mm. Anything else: no printing. */
export function printWidth(param: unknown): 58 | 80 | null {
  const value = String(Array.isArray(param) ? param[0] : (param ?? '')).toLowerCase();
  if (value === '58') return 58;
  return ['1', 'true', 'yes', '80'].includes(value) ? 80 : null;
}

/** Hides the screen and lays the ticket out at receipt width when printing. */
export const receiptCss = (width: 58 | 80) => `
#receipt-ticket { display: none; }
@media print {
  @page { size: ${width}mm ${width === 58 ? 110 : 130}mm; margin: 0; }
  html, body { background: #fff !important; min-height: 0 !important; height: auto !important; margin: 0 !important; }
  body > *:not(#receipt-ticket) { display: none !important; }
  #receipt-ticket {
    display: block !important;
    box-sizing: border-box;
    width: ${width}mm;
    padding: 4mm;
    background: #fff;
    color: #000;
    font-family: Arial, sans-serif;
    text-align: center;
    break-inside: avoid;
  }
  #receipt-ticket p { margin: 0 0 2mm; font-size: ${width === 58 ? 10 : 12}pt; line-height: 1.3; }
  #receipt-ticket .number { font-size: ${width === 58 ? 32 : 44}pt; font-weight: 700; line-height: 1.1; }
  #receipt-ticket svg { display: block; margin: 2mm auto; width: ${width === 58 ? 32 : 40}mm; height: ${width === 58 ? 32 : 40}mm; }
}
`;
