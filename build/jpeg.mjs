// Reads and cleans JPEG photos. A phone photo can carry where and when it was taken, so photos for the
// blog keep only the picture and its colors. No packages needed.

/** The parts of a JPEG before the picture itself: [{ marker, start, end }], then where the picture starts. */
function parts(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('This is not a JPEG photo');
  const list = [];
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) break;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at += 1; continue; }
    if (marker === 0xda) return { list, picture: at };
    const end = at + 2 + bytes.readUInt16BE(at + 2);
    if (end <= at + 3 || end > bytes.length) break;
    list.push({ marker, start: at, end });
    at = end;
  }
  throw new Error('This JPEG photo is damaged');
}

const holds = (bytes, { start }, text) => bytes.toString('latin1', start + 4, start + 4 + text.length) === text;

/** Notes about the photo (place, time, camera, comments), as opposed to what's needed to show it. */
const isNote = (bytes, part) => {
  if (part.marker === 0xfe) return true;
  if (part.marker < 0xe1 || part.marker > 0xef) return false;
  if (part.marker === 0xe2) return !holds(bytes, part, 'ICC_PROFILE\0');
  return !(part.marker === 0xee && holds(bytes, part, 'Adobe'));
};

export const hasNotes = (bytes) => parts(bytes).list.some((part) => isNote(bytes, part));

export function withoutNotes(bytes) {
  const { list, picture } = parts(bytes);
  const kept = list.filter((part) => !isNote(bytes, part)).map((part) => bytes.subarray(part.start, part.end));
  return Buffer.concat([bytes.subarray(0, 2), ...kept, bytes.subarray(picture)]);
}

export function sizeOf(bytes) {
  const frame = parts(bytes).list.find(({ marker }) => marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker));
  if (!frame) throw new Error('This JPEG photo is damaged');
  return { width: bytes.readUInt16BE(frame.start + 7), height: bytes.readUInt16BE(frame.start + 5) };
}

/** How the camera was held (1 = upright), from the photo's notes. */
export function orientationOf(bytes) {
  const exif = parts(bytes).list.find((part) => part.marker === 0xe1 && holds(bytes, part, 'Exif\0\0'));
  if (!exif) return 1;
  const tiff = bytes.subarray(exif.start + 10, exif.end);
  if (tiff.length < 8) return 1;
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (at) => (at + 2 > tiff.length ? 0 : little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const first = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  for (let i = 0; i < u16(first); i++) {
    const entry = first + 2 + i * 12;
    if (u16(entry) === 0x0112) return u16(entry + 8) || 1;
  }
  return 1;
}
