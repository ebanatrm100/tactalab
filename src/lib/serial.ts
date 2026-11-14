export function serialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export async function sendTextToSerial(text: string): Promise<void> {
  if (!serialSupported()) throw new Error('Web Serial is not supported in this browser.');
  const nav = navigator as any;
  const port = await nav.serial.requestPort();
  await port.open({ baudRate: 9600 });
  try {
    const writer = port.writable.getWriter();
    const encoder = new TextEncoder();
    await writer.write(encoder.encode(text));
    writer.releaseLock();
  } finally {
    await port.close().catch(() => undefined);
  }
}
