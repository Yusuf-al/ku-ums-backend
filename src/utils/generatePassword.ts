function generatePassword(length = 8) {
  const lower = "abcdefghijklmnopqrstuvwxyz";
  const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const digits = "0123456789";
  const special = "!@#$%&?";
  const all = lower + upper + digits + special;

  // Secure random integer in [0, max)
  const randInt = (max: number) => {
    const limit = Math.floor(0x100000000 / max) * max; // avoid modulo bias
    const buf = new Uint32Array(1);
    do {
      crypto.getRandomValues(buf);
    } while (buf[0]! >= limit);
    return buf[0]! % max;
  };

  const pick = (chars: string) => chars[randInt(chars.length)];

  // Guarantee one character from each group
  const chars = [pick(lower), pick(upper), pick(digits), pick(special)];

  // Fill the rest from all characters
  while (chars.length < length) {
    chars.push(pick(all));
  }

  // Shuffle (Fisher-Yates) so the guaranteed characters aren't always first
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}
export default generatePassword;
