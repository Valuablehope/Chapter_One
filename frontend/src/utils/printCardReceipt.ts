import { logger } from './logger';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Prints a card terminal receipt exactly as received, on this till's receipt
 * printer. Outside the desktop app it opens the browser's print window.
 */
export async function printCardReceipt(text: string): Promise<boolean> {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Card receipt</title><style>
    @page { margin: 0; } body { margin: 0; padding: 3mm; }
    pre { margin: 0; font: 13px/1.35 'Courier New', monospace; white-space: pre-wrap; }
  </style></head><body><pre>${escapeHtml(text)}</pre></body></html>`;

  if (window.electronAPI?.printSilent) {
    const printer = localStorage.getItem('pos-receipt-printer') || undefined;
    try {
      const result = await window.electronAPI.printSilent(printer, html, '80mm');
      if (!result.success) logger.error('Card receipt was not printed', { error: result.error });
      return result.success;
    } catch (error) {
      logger.error('Card receipt was not printed', error);
      return false;
    }
  }

  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
    frame.srcdoc = html;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => frame.remove(), 60_000);
      resolve(true);
    };
    document.body.appendChild(frame);
  });
}
