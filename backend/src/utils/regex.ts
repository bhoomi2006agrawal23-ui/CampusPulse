/**
 * Escapes all special regular expression metacharacters in untrusted user input
 * to prevent regex injection and catastrophic backtracking (ReDoS).
 */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
