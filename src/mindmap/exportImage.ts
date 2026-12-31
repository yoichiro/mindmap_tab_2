import { colors } from '../ui/tokens';

export type ExportImageFormat = 'png' | 'jpeg';

export interface PrepareExportSvgOptions {
  width: number;
  height: number;
  background?: string;
  fontFaceCss?: string;
}

const EXPORT_SCALE = 2;
const JPEG_QUALITY = 0.92;
// Chrome's canvas limits; a larger canvas cannot be drawn or encoded.
const MAX_CANVAS_SIDE = 32767;
const MAX_CANVAS_AREA = 268435456;

const RESERVED_FILENAME_CHARS = new Set(['/', '\\', ':', '*', '?', '"', '<', '>', '|']);

/** Replaces control characters and reserved filename characters with underscores. */
export function sanitizeFilename(name: string): string {
  let replaced = '';
  for (const ch of name) {
    const code = ch.charCodeAt(0);
    if (code <= 0x1f || code === 0x7f || RESERVED_FILENAME_CHARS.has(ch)) {
      replaced += '_';
    } else {
      replaced += ch;
    }
  }
  const sanitized = replaced.trim().replace(/\.+$/, '').trim();
  return sanitized.length > 0 ? sanitized : 'mindmap';
}

/** The 2x export scale, lowered as far as needed to keep the canvas within Chrome's limits. */
export function exportScale(width: number, height: number): number {
  return Math.min(
    EXPORT_SCALE,
    MAX_CANVAS_SIDE / width,
    MAX_CANVAS_SIDE / height,
    Math.sqrt(MAX_CANVAS_AREA / (width * height))
  );
}

/**
 * Ensures the SVG markup is self-contained for rasterization:
 * - Adds `xmlns="http://www.w3.org/2000/svg"` when missing
 * - Embeds `<defs><style>...</style></defs>` right after `<svg ...>` when `fontFaceCss` is non-empty
 * - Inserts a full-bleed `<rect>` as the backmost graphic element when `background` is provided
 */
export function prepareExportSvg(svgMarkup: string, options: PrepareExportSvgOptions): string {
  let result = svgMarkup;
  if (!/<svg[^>]*\sxmlns=/.test(result)) {
    result = result.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  let prefix = '';
  if (options.fontFaceCss) {
    // CDATA keeps `<` and `&` from breaking the XML; `]]>` is split so it cannot end the section.
    const css = options.fontFaceCss.split(']]>').join(']]]]><![CDATA[>');
    prefix += `<defs><style><![CDATA[${css}]]></style></defs>`;
  }
  if (options.background) {
    prefix += `<rect width="${options.width}" height="${options.height}" fill="${options.background}"/>`;
  }

  if (prefix) {
    result = result.replace(/(<svg[^>]*>)/, openTag => `${openTag}${prefix}`);
  }
  return result;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function collectNunitoFontFaceCss(): Promise<string> {
  try {
    const rules: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList;
      try {
        cssRules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(cssRules)) {
        if (rule instanceof CSSFontFaceRule && rule.cssText.includes('Nunito')) {
          let cssText = rule.cssText;
          const urlMatches = Array.from(cssText.matchAll(/url\((['"]?)([^)'"]+)\1\)/g));
          let failedToInline = false;
          for (const match of urlMatches) {
            const rawUrl = match[2];
            if (!rawUrl || rawUrl.startsWith('data:')) {
              continue;
            }
            try {
              const resolvedUrl = sheet.href ? new URL(rawUrl, sheet.href).href : rawUrl;
              const response = await fetch(resolvedUrl);
              if (!response.ok) {
                failedToInline = true;
                break;
              }
              const buffer = await response.arrayBuffer();
              const base64 = arrayBufferToBase64(buffer);
              cssText = cssText.replace(match[0], `url("data:font/woff2;base64,${base64}")`);
            } catch {
              failedToInline = true;
              break;
            }
          }
          if (!failedToInline) {
            rules.push(cssText);
          }
        }
      }
    }
    return rules.join('\n');
  } catch {
    return '';
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load SVG image for export.'));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to encode canvas to image blob.'));
        }
      },
      mimeType,
      quality
    );
  });
}

/** Rasterizes the mindmap SVG at 2x scale (less for huge maps) and triggers a PNG or JPEG download. */
export async function exportSvgAsImage(
  svg: SVGSVGElement,
  title: string,
  format: ExportImageFormat
): Promise<void> {
  const rect = svg.getBoundingClientRect();
  const width = Number(svg.getAttribute('width')) || Math.ceil(rect.width) || 1;
  const height = Number(svg.getAttribute('height')) || Math.ceil(rect.height) || 1;

  const fontFaceCss = await collectNunitoFontFaceCss();
  const rawMarkup = new XMLSerializer().serializeToString(svg);
  const preparedSvg = prepareExportSvg(rawMarkup, {
    width,
    height,
    background: format === 'jpeg' ? colors.bg : undefined,
    fontFaceCss: fontFaceCss || undefined,
  });

  const svgBlob = new Blob([preparedSvg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  let downloadUrl: string | null = null;

  try {
    const img = await loadImage(svgUrl);
    const canvas = document.createElement('canvas');
    const scale = exportScale(width, height);
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context.');
    }

    ctx.scale(scale, scale);
    if (format === 'jpeg') {
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const quality = format === 'jpeg' ? JPEG_QUALITY : undefined;
    const outputBlob = await canvasToBlob(canvas, mimeType, quality);

    downloadUrl = URL.createObjectURL(outputBlob);
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `${sanitizeFilename(title)}.${ext}`;
    link.click();
  } finally {
    URL.revokeObjectURL(svgUrl);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
    }
  }
}
