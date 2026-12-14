export function port(name: string, value: string): number {
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < 1 || number > 65535) {
    throw new Error(`${name} debe estar entre 1 y 65535`);
  }
  return number;
}
