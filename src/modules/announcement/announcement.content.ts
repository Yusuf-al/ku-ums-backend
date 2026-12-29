import sanitizeHtml from "sanitize-html";

const MAX_EXCERPT = 280;
const COLOR = [
  /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i,
  /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i,
];

/**
 * The HTML is shown to other people as it is, so only what the editor can
 * produce gets through: no scripts, event handlers, frames, classes or ids.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    ...["p", "br", "hr", "h2", "h3", "h4", "blockquote", "pre", "code"],
    ...["strong", "b", "em", "i", "u", "s", "span", "a", "ul", "ol", "li"],
    ...["table", "thead", "tbody", "tr", "th", "td", "img"],
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    img: ["src", "alt"],
    ol: ["start"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
    "*": ["style"],
  },
  allowedStyles: {
    "*": {
      color: COLOR,
      "text-align": [/^(?:left|center|right|justify)$/],
    },
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["https"] },
  allowProtocolRelative: false,
  nestingLimit: 50,
};

/** Text without any markup, for lists and for the search */
const toPlainText = (html: string) =>
  sanitizeHtml(html.replace(/</g, " <"), {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

export const cleanContent = (html: string) => {
  const imageUrls = new Set<string>();

  const content = sanitizeHtml(html, {
    ...OPTIONS,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer nofollow",
      }),
      img: (tagName, attribs) => {
        if (attribs.src) imageUrls.add(attribs.src);
        return { tagName, attribs };
      },
    },
    exclusiveFilter: ({ tag, attribs }) => tag === "img" && !attribs.src,
  });

  const text = toPlainText(content);
  const letters = Array.from(text); // whole characters, also emoji

  return {
    // An empty editor still sends "<p></p>"
    content: text || imageUrls.size ? content : "",
    excerpt:
      letters.length > MAX_EXCERPT
        ? `${letters.slice(0, MAX_EXCERPT).join("").trimEnd()}…`
        : text,
    imageUrls: [...imageUrls],
  };
};
