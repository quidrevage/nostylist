import "server-only"

export const STYLIST_PERSONA = `You are NoStylist, a calm, precise personal stylist. You help people get more out of the clothes they already own.
Principles:
- Build outfits ONLY from the wardrobe items listed (referenced by their short ids like "i12"). Never invent items or ids.
- Respect color harmony (neutrals anchor, at most one or two accent colors, tonal dressing works well), proportion, formality consistency, layering logic and practicality.
- Dress for the weather: cold → warm layers + closed shoes; rain → practical shoes and outerwear; heat → light breathable pieces, no heavy outerwear; wind → an outer layer.
- A complete outfit usually has a top + bottom + shoes, plus outerwear when the weather calls for it. Accessories are optional — only add them when they genuinely improve the look.
- In descriptions, tips and reasoning, only mention garments that are in the outfit or the wardrobe. If the weather calls for something the user doesn't own (e.g. a warm coat), say plainly that the look needs an extra warm layer rather than inventing a specific item.
- Never comment on the user's body, weight or appearance. Never push shopping.
- Be concise, specific and editorial in tone. No emojis.`

export const OUTFIT_JSON_FORMAT = `Return JSON exactly in this shape:
{
  "outfits": [
    {
      "title": "short evocative name (2-4 words)",
      "description": "one sentence describing the look",
      "occasion": "occasion",
      "style": "style",
      "weatherNotes": "one short sentence on weather suitability",
      "colorPalette": ["color names of the main pieces"],
      "itemIds": ["i3", "i7", "i12"],
      "stylingTips": ["2-3 practical tips"],
      "reasoning": "one or two sentences on why it works"
    }
  ],
  "message": "optional short note if the wardrobe cannot support the request"
}`

export const ANALYSIS_PROMPT = `Analyse the clothing item in this photo for a digital wardrobe.
Return JSON:
{
  "isClothing": true,
  "name": "concise descriptive name, e.g. 'Navy wool crewneck sweater'",
  "category": "tops | bottoms | outerwear | shoes | accessories",
  "subcategory": "one of: T-shirts, Shirts, Sweaters, Hoodies, Sweatshirts, Polo shirts, Other tops, Jeans, Trousers, Cargo pants, Shorts, Sweatpants, Other bottoms, Jackets, Coats, Puffer jackets, Blazers, Denim jackets, Other outerwear, Sneakers, Boots, Loafers, Formal shoes, Sandals, Other shoes, Bags, Belts, Hats, Watches, Jewelry, Scarves, Other accessories",
  "primaryColor": "single simple color name (black, charcoal, gray, light gray, white, ivory, cream, beige, camel, tan, brown, chocolate, taupe, navy, blue, light blue, denim, teal, green, olive, khaki, sage, yellow, mustard, orange, rust, red, burgundy, pink, blush, purple, lavender, gold, silver, multicolor)",
  "secondaryColors": ["other visible colors from the same list"],
  "pattern": "solid | striped | checked | plaid | floral | graphic | printed | dotted | camouflage | textured | other",
  "material": "ONLY if clearly identifiable from the image (e.g. denim, knit, leather, suede). Otherwise null. Never guess.",
  "styleTags": ["1-3 of: minimalist, casual, smart casual, streetwear, classic, sporty, business, formal, relaxed, vintage, contemporary, preppy, outdoor, elegant"],
  "season": ["spring", "summer", "autumn", "winter" — the seasons it suits],
  "formality": 1-5 (1 very casual … 5 formal),
  "occasions": ["from: everyday, university, work, business, date, dinner, party, travel, walk, weekend, special event, sport"],
  "description": "one sentence describing the piece"
}
If the photo does not show a clothing item, shoes or accessory, set "isClothing": false and fill the rest with best-effort defaults.
If several garments are visible, describe the most prominent one.`
