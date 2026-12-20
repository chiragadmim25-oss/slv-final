export function generateTotp(
  secret: string,
  timestampMs?: number,
  stepSeconds?: number,
): string;
