// The custom logo of a show: a small PNG kept as a data address inside the saved file, so every device prints the same one.

/** The longest logo text a saved file accepts. */
export const LOGO_MAX_CHARS = 200_000;
/** A logo is shrunk to fit this box, in pixels, when it is chosen. */
const LOGO_BOX = { w: 600, h: 240 };
/** The largest picture file read when choosing a logo. */
const LOGO_SOURCE_MAX_BYTES = 8 * 1024 * 1024;

const PREFIX = 'data:image/png;base64,';
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export interface Size {
  w: number;
  h: number;
}

/** The pixel size written in the PNG's own header, or null when the text is not a PNG data address. */
export function logoSize(logo: string): Size | null {
  if (!logo.startsWith(PREFIX)) return null;
  // The signature, the first chunk's length and name, then the width and height: 24 bytes, 32 characters.
  const head = logo.slice(PREFIX.length, PREFIX.length + 32);
  if (head.length < 32 || !BASE64.test(head)) return null;
  const bytes = Uint8Array.from(atob(head), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(12) !== 0x49484452) return null;
  return { w: view.getUint32(16), h: view.getUint32(20) };
}

/** Blank, or a PNG data address no larger than the app itself would make. */
export function isValidLogo(logo: string): boolean {
  if (logo === '') return true;
  if (logo.length > LOGO_MAX_CHARS || !BASE64.test(logo.slice(PREFIX.length))) return false;
  const size = logoSize(logo);
  return size !== null && size.w > 0 && size.h > 0 && size.w <= LOGO_BOX.w && size.h <= LOGO_BOX.h;
}

/** The largest size with the same shape that fits inside a box. */
export function fitInside(size: Size, box: Size): Size {
  const scale = Math.min(box.w / size.w, box.h / size.h);
  return { w: size.w * scale, h: size.h * scale };
}

/** Where a logo goes in a box: its drawn size, or null when there is no logo. */
export function logoFit(logo: string | undefined, box: Size): Size | null {
  const size = logo ? logoSize(logo) : null;
  return size && size.w > 0 && size.h > 0 ? fitInside(size, box) : null;
}

/** Reads a chosen PNG or JPEG and redraws it as a small PNG, which also drops anything else the picture file carried. */
export async function prepareLogo(file: Blob): Promise<string> {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') throw new Error('A logo must be a PNG or a JPEG picture.');
  if (file.size > LOGO_SOURCE_MAX_BYTES) throw new Error(`This picture is larger than ${LOGO_SOURCE_MAX_BYTES / 1024 / 1024} MB.`);
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch (e) {
    throw new Error('This picture could not be read.', { cause: e });
  }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw images.');
  // A detailed picture can still be too long as text, so it is made smaller until it fits.
  let scale = Math.min(1, LOGO_BOX.w / image.width, LOGO_BOX.h / image.height);
  for (let attempt = 0; attempt < 6; attempt++, scale *= 0.75) {
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const logo = canvas.toDataURL('image/png');
    if (isValidLogo(logo)) {
      image.close();
      return logo;
    }
  }
  image.close();
  throw new Error('This picture is too detailed to use as a logo.');
}
