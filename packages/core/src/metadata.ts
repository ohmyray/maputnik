export type SpriteInfo = {
  id: string;
  imageUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pixelRatio: number;
  sdf?: boolean;
};

export type SpriteSource = { id: string; url: string };

/** 把样式里的 sprite 字段规整为 `{ id, url }[]`（string 视为 default 源）。 */
export function spriteSources(sprite: unknown): SpriteSource[] {
  if (typeof sprite === "string") return sprite ? [{ id: "default", url: sprite }] : [];
  if (Array.isArray(sprite)) {
    return sprite
      .filter((entry: any) => entry && typeof entry.url === "string" && entry.url)
      .map((entry: any) => ({ id: String(entry.id ?? "default"), url: String(entry.url) }));
  }
  return [];
}

export function spriteURL(baseUrl: string, extension: ".json" | ".png" | "@2x.json" | "@2x.png", baseUri?: string): string {
  const url = new URL(baseUrl, baseUri);
  url.pathname += extension;
  return url.toString();
}

async function loadJSON<T>(url: string, defaultValue: T, fetchImpl: typeof fetch): Promise<T> {
  try {
    const response = await fetchImpl(url, { mode: "cors", credentials: "same-origin" });
    if (!response.ok) {
      throw new Error("Failed to load metadata for " + url);
    }
    return (await response.json()) as T;
  } catch {
    return defaultValue;
  }
}

/** 从 glyphs URL 模板推导字体列表：tileserver-gl 风格返回 fontstacks.json，其它把模板路径替换为 .json。 */
export function glyphsMetadataUrl(urlTemplate: string, baseUri?: string): string | null {
  if (!urlTemplate) return null;
  try {
    const urlObj = new URL(urlTemplate, baseUri);
    const normPathPart = "/" + encodeURIComponent("{fontstack}") + "/" + encodeURIComponent("{range}");
    if (urlObj.pathname === normPathPart + ".pbf") {
      urlObj.pathname = "/fontstacks.json";
    } else {
      urlObj.pathname = urlObj.pathname.replace(new RegExp(normPathPart + "(\\.pbf)?"), ".json");
    }
    return urlObj.toString();
  } catch {
    return null;
  }
}

export async function downloadGlyphsMetadata(
  urlTemplate: string,
  fetchImpl: typeof fetch = fetch,
  baseUri?: string,
): Promise<string[]> {
  const url = glyphsMetadataUrl(urlTemplate, baseUri);
  if (!url) return [];
  const fonts = await loadJSON<unknown>(url, [], fetchImpl);
  if (!Array.isArray(fonts)) return [];
  return [...new Set(fonts.filter((font): font is string => typeof font === "string"))];
}

export async function downloadSpriteMetadata(
  sprite: unknown,
  fetchImpl: typeof fetch = fetch,
  baseUri?: string,
): Promise<SpriteInfo[]> {
  const catalogs = await Promise.all(spriteSources(sprite).map(async ({ id, url }) => {
    if (!url) return [];
    try {
      for (const [metadataExtension, imageExtension] of [["@2x.json", "@2x.png"], [".json", ".png"]] as const) {
        const metadata = await loadJSON<Record<string, Omit<SpriteInfo, "id" | "imageUrl">> | null>(
          spriteURL(url, metadataExtension, baseUri),
          null,
          fetchImpl,
        );
        const entries = Object.entries(metadata ?? {}).filter(([, item]) => item &&
          [item.x, item.y, item.width, item.height, item.pixelRatio].every(Number.isFinite) &&
          item.x >= 0 && item.y >= 0 && item.width > 0 && item.height > 0 && item.pixelRatio > 0);
        if (entries.length) {
          const imageUrl = spriteURL(url, imageExtension, baseUri);
          return entries.map(([name, item]) => ({
            ...item,
            id: id === "default" ? name : `${id}:${name}`,
            imageUrl,
          }));
        }
      }
    } catch {
      return [];
    }
    return [];
  }));
  return catalogs.flat();
}

export const SPRITE_PREVIEW_SIZE = 36;

/** SDF 图标按 MapLibre 的距离场规则解码为黑色剪影。 */
export function decodeSdf(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const t = Math.max(0, Math.min(1, (data[i + 3] / 255 - (0.75 - 0.105)) / (2 * 0.105)));
    data[i] = data[i + 1] = data[i + 2] = 0;
    data[i + 3] = Math.round(t * t * (3 - 2 * t) * 255);
  }
}

/** 把图集里的某个精灵绘制到 36×36 预览 canvas 中（画布不可用时安全返回）。 */
export function drawSprite(
  canvas: HTMLCanvasElement,
  atlas: HTMLImageElement,
  sprite: SpriteInfo,
  size = SPRITE_PREVIEW_SIZE,
): void {
  const pixelRatio = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  canvas.width = Math.max(1, Math.round(size * pixelRatio));
  canvas.height = Math.max(1, Math.round(size * pixelRatio));
  const context = canvas.getContext?.("2d");
  if (!context) return;

  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, size, size);
  const scale = Math.min(size / sprite.width, size / sprite.height);
  const width = sprite.width * scale;
  const height = sprite.height * scale;
  const x = (size - width) / 2;
  const y = (size - height) / 2;
  context.imageSmoothingEnabled = true;
  context.drawImage(atlas, sprite.x, sprite.y, sprite.width, sprite.height, x, y, width, height);
  if (sprite.sdf) {
    try {
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      decodeSdf(image.data);
      context.putImageData(image, 0, 0);
    } catch {
      // 跨域污染或测试环境不支持 getImageData 时忽略
    }
  }
}