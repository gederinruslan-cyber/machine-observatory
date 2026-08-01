const USDC_DECIMALS = 6;

/** Format USDC atomic units (numeric string) as a decimal USDC string — BigInt
 *  math only, never a JS number (volumes can exceed Number.MAX_SAFE_INTEGER). */
export function atomicToUsd(atomic: string | null): string {
  const n = BigInt(atomic ?? "0");
  const neg = n < 0n;
  const digits = (neg ? -n : n).toString().padStart(USDC_DECIMALS + 1, "0");
  const whole = digits.slice(0, -USDC_DECIMALS);
  const frac = digits.slice(-USDC_DECIMALS);
  return `${neg ? "-" : ""}${whole}.${frac}`;
}
