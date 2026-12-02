import type { AssetEntry, Ledger } from "./ledger.js";

/**
 * Optional local AI tagging pass (advisory only).
 *
 * No network, no paid services: a deterministic heuristic "local model" that
 * infers kind/style from file extension and filename. It never overwrites an
 * existing kind unless explicitly applied, and never changes the ledger on its
 * own — callers decide whether to apply suggestions.
 */

export interface TagSuggestion {
  assetId: string;
  kind?: string;
  style?: string;
  confidence: number;
  advisory: true;
  reason: string;
}

const EXT_KIND: Record<string, string> = {
  png: "texture", jpg: "texture", jpeg: "texture", webp: "texture", gif: "texture", bmp: "texture", tga: "texture",
  wav: "audio", ogg: "audio", mp3: "audio", flac: "audio", aac: "audio",
  glb: "model", gltf: "model", fbx: "model", obj: "model", stl: "model", dae: "model",
  json: "data", toml: "data", csv: "data", xml: "data", txt: "data",
  mp4: "video", webm: "video", mov: "video",
};

const STYLE_KEYWORDS: [RegExp, string][] = [
  [/hero|main|key/i, "hero"],
  [/ui|button|icon|hud|menu/i, "ui"],
  [/bg|background|backdrop/i, "background"],
  [/logo|brand/i, "branding"],
  [/icon|glyph/i, "icon"],
  [/anim|motion/i, "animation"],
  [/sfx|sound|effect/i, "sfx"],
  [/music|theme|score/i, "music"],
  [/portrait|avatar/i, "portrait"],
];

function extOf(path: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(path);
  return m ? m[1].toLowerCase() : "";
}

export function suggestTags(entry: AssetEntry): TagSuggestion {
  const ext = extOf(entry.path);
  const kind = EXT_KIND[ext];
  const name = entry.path.split(/[\\/]/).pop() ?? entry.path;
  let style: string | undefined;
  for (const [re, s] of STYLE_KEYWORDS) {
    if (re.test(name)) { style = s; break; }
  }
  if (!kind && !style) {
    return { assetId: entry.id, confidence: 0, advisory: true, reason: "no signal from extension or filename" };
  }
  const confidence = (kind ? 0.6 : 0) + (style ? 0.3 : 0);
  const reason = [kind ? `extension .${ext}` : null, style ? `filename keyword` : null].filter(Boolean).join(" + ");
  return { assetId: entry.id, kind, style, confidence: Math.min(confidence, 0.9), advisory: true, reason };
}

export function suggestTagsForLedger(ledger: Ledger): TagSuggestion[] {
  return ledger.assets.map(suggestTags);
}

/** Apply suggestions advisory-style: fills empty kind only, never overwrites. */
export function applySuggestions(ledger: Ledger, suggestions: TagSuggestion[]): { ledger: Ledger; applied: string[] } {
  const byId = new Map(suggestions.map((s) => [s.assetId, s]));
  const applied: string[] = [];
  const assets = ledger.assets.map((a) => {
    const s = byId.get(a.id);
    if (s?.kind && !a.kind) { applied.push(a.id); return { ...a, kind: s.kind }; }
    return a;
  });
  return { ledger: { ...ledger, assets }, applied };
}
