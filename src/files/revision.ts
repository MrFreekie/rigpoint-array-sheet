// The revision of a sheet is free text ("Rev 3", "Option 2"), up to 20 characters. Create new revision steps the end of it when it can.

/** The longest revision the file accepts. */
export const REVISION_MAX = 20;

/** A string of digits plus one, with the same number of digits when it had leading zeros ("009" is "010", "99" is "100"). */
function plusOne(digits: string): string {
  const chars = digits.split('');
  for (let i = chars.length - 1; i >= 0; i--) {
    if (chars[i] === '9') {
      chars[i] = '0';
    } else {
      chars[i] = String(Number(chars[i]) + 1);
      return chars.join('');
    }
  }
  return `1${chars.join('')}`;
}

/** One or two capital letters plus one: A to B, Z to AA, AZ to BA, ZZ to AAA. */
function nextLetters(letters: string): string {
  const chars = letters.split('');
  for (let i = chars.length - 1; i >= 0; i--) {
    if (chars[i] === 'Z') {
      chars[i] = 'A';
    } else {
      chars[i] = String.fromCharCode((chars[i] as string).charCodeAt(0) + 1);
      return chars.join('');
    }
  }
  return `A${chars.join('')}`;
}

/**
 * The revision that follows this one, or null when the app cannot tell what it should be. A blank revision, the first issue, is
 * followed by "Rev A". A number at the end goes up by one ("Rev 3" is followed by "Rev 4", "Option 2" by "Option 3"). One or two
 * capital letters at the end, standing on their own, go up as letters do ("B" by "C", "Rev B" by "Rev C"). The last letter of a word
 * is never stepped, so "Option" and "Final" stay as they are and the person is asked to type the next revision. So is a revision
 * that would grow past the longest the file takes.
 */
export function nextRevision(revision: string): string | null {
  const typed = revision.trimEnd();
  if (typed === '') return 'Rev A';
  const number = /^(.*?)(\d+)$/.exec(typed);
  const letters = /^(|.*[^A-Za-z])([A-Z]{1,2})$/.exec(typed);
  const next = number ? `${number[1]}${plusOne(number[2] as string)}` : letters ? `${letters[1]}${nextLetters(letters[2] as string)}` : null;
  return next !== null && next.length <= REVISION_MAX ? next : null;
}
