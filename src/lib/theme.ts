// The app's colour themes. Each id matches a [data-accent="…"] block in globals.css, which is
// where the actual colours live; the swatch here is only what the picker shows.

export const ACCENTS = [
  { id: "violet", name: "Violet", swatch: "#6038f0", note: "The default look." },
  { id: "coral", name: "Ember coral", swatch: "#e8522a", note: "Warm orange-red on charcoal." },
  { id: "raspberry", name: "Raspberry", swatch: "#d0246f", note: "Deep pink-magenta." },
  { id: "saffron", name: "Saffron gold", swatch: "#f2a31b", note: "Amber-gold with dark button text." },
  { id: "lime", name: "Electric lime", swatch: "#9bd12a", note: "Bright lime with dark button text." },
  { id: "crimson", name: "Crimson", swatch: "#d92638", note: "Strong, confident red." },
  { id: "tangerine", name: "Tangerine", swatch: "#f08418", note: "Bright orange with dark button text." },
  { id: "emerald", name: "Emerald", swatch: "#0f9d68", note: "Fresh, balanced green." },
  { id: "teal", name: "Teal", swatch: "#0e8f9c", note: "Calm blue-green." },
  { id: "ocean", name: "Ocean blue", swatch: "#2563eb", note: "Classic bright blue." },
  { id: "orchid", name: "Orchid", swatch: "#b02fc9", note: "Vivid purple-pink." },
  { id: "graphite", name: "Graphite", swatch: "#2b2f38", note: "Neutral near-black, no colour." },
] as const;

export type Accent = (typeof ACCENTS)[number]["id"];

export const DEFAULT_ACCENT: Accent = "violet";

export const isAccent = (value: unknown): value is Accent => ACCENTS.some((accent) => accent.id === value);

/** localStorage key holding this device's colour, like the light/dark choice. */
export const ACCENT_KEY = "accent";

/**
 * Inlined into the served HTML by AccentSync and run before the first paint, so the saved colour is on <html> before anything is
 * drawn. Anything that isn't a known id is ignored and the default stays.
 */
export const ACCENT_SCRIPT = `try{var a=localStorage.getItem(${JSON.stringify(ACCENT_KEY)});if(${JSON.stringify(
  ACCENTS.map((accent) => accent.id),
)}.indexOf(a)>=0)document.documentElement.dataset.accent=a}catch(e){}`;
