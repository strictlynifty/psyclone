/**
 * Session-unique id tail.
 *
 * Call sites used to append `Math.random()`, which the lint bans (the ban is
 * about reproducible paint, and these ids are not paint). A counter is unique
 * within the page and does not depend on a nondeterministic source. The
 * `chars` width matches the old `toString(36).slice` lengths.
 */

let next = 0;

export function idSuffix(chars: number): string {
  next = (next + 1) >>> 0;
  return next.toString(36).padStart(chars, '0').slice(-chars);
}
