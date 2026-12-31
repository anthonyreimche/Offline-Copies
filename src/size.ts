// Offline Copies, a Safelight extension (GPL-3.0-or-later).
//
// The disk space copies take, measured and foretold.

const UNITS = ["KB", "MB", "GB", "TB"] as const;

/** A byte count in words: "820 KB", "3.4 GB". */
export function sizeText(bytes: number): string {
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 && unit > 1 ? value.toFixed(1) : Math.round(value)} ${UNITS[unit]}`;
}

/** What a copy with a long edge of 3072 px took, on average, for RAWs of eight
 *  cameras. */
const BYTES_AT_3072 = 40 * 1024 ** 2;

/** About how many bytes copies of `count` photos take: as much each as the copies
 *  there are, else by the long edge the copies are made at. */
export function copiesEstimate(count: number, edge: number, made: { count: number; bytes: number } | null): number {
  const each = made && made.count > 0 ? made.bytes / made.count : BYTES_AT_3072 * (edge / 3072) ** 2;
  return count * each;
}
