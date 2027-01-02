import sanitizeHtml from "sanitize-html";

const ALLOWED_TAGS = [
  "h2",
  "h3",
  "h4",
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "blockquote",
  "code",
  "pre",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "hr",
];

/**
 * Sanitize HTML article content to prevent XSS while preserving clean formatting.
 */
export function sanitizePostHtml(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  return sanitizeHtml(trimmed, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading", "decoding", "sizes"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href && isSafeUrl(attribs.href) ? attribs.href : "#";
        return {
          tagName,
          attribs: {
            href,
            ...(attribs.title ? { title: attribs.title } : {}),
            rel: "noopener noreferrer nofollow",
            target: href.startsWith("http") ? "_blank" : "_self",
          },
        };
      },
      img: (tagName, attribs) => {
        const safeSrc = attribs.src && isSafeUrl(attribs.src) ? attribs.src.trim() : "";
        const width = parseImageDimension(attribs.width);
        const height = parseImageDimension(attribs.height);
        return {
          tagName,
          attribs: {
            src: safeSrc,
            alt: attribs.alt || "",
            ...(attribs.title ? { title: attribs.title } : {}),
            ...(width ? { width } : {}),
            ...(height ? { height } : {}),
            loading: "lazy",
            decoding: "async",
            sizes: "(max-width: 896px) 100vw, 800px",
          },
        };
      },
    },
  });
}

function parseImageDimension(value?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(num) || num < 1 || num > 4000) return undefined;
  return String(num);
}

export function looksLikeHtml(input: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(input);
}

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("mailto:") || trimmed.startsWith("tel:")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
