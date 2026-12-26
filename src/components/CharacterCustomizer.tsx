import React from "react";
import { Sparkles, Glasses, RotateCcw } from "lucide-react";
import {
  ACCENT_COLOR_PRESETS,
  HAIR_COLOR_PRESETS,
  OUTFIT_COLOR_PRESETS,
  SKIN_TONE_PRESETS,
  type CharacterAppearance
} from "../../shared/types";

interface CharacterCustomizerProps {
  value: CharacterAppearance;
  onChange: (next: CharacterAppearance) => void;
  onReset?: () => void;
}

const ATTIRE_OPTIONS: { id: CharacterAppearance["attire"]; label: string; emoji: string }[] = [
  { id: "kurta", label: "Kurta", emoji: "🧥" },
  { id: "saree", label: "Saree", emoji: "🥻" },
  { id: "lehenga", label: "Lehenga", emoji: "👗" },
  { id: "sherwani", label: "Sherwani", emoji: "👑" },
  { id: "modern", label: "Modern", emoji: "👕" }
];

const HAIR_OPTIONS: { id: CharacterAppearance["hairStyle"]; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "bun", label: "Bun" },
  { id: "braid", label: "Braid" },
  { id: "wavy", label: "Wavy" },
  { id: "turban", label: "Paghdi" },
  { id: "elder-white", label: "Elder Silver" }
];

const ACCESSORY_OPTIONS: { id: NonNullable<CharacterAppearance["accessory"]>; label: string; emoji: string }[] = [
  { id: "none", label: "None", emoji: "✨" },
  { id: "chai", label: "Chai Cup", emoji: "☕" },
  { id: "garland", label: "Marigold", emoji: "🌼" },
  { id: "book", label: "Book", emoji: "📖" },
  { id: "diya", label: "Diya", emoji: "🪔" }
];

const FACIAL_HAIR_OPTIONS: { id: NonNullable<CharacterAppearance["facialHair"]>; label: string }[] = [
  { id: "none", label: "None" },
  { id: "mustache", label: "Mustache" },
  { id: "beard", label: "Beard" }
];

const MARK_OPTIONS: { id: NonNullable<CharacterAppearance["bindiOrTilak"]>; label: string }[] = [
  { id: "none", label: "None" },
  { id: "bindi", label: "Bindi" },
  { id: "tilak", label: "Tilak" }
];

export const CharacterCustomizer: React.FC<CharacterCustomizerProps> = ({ value, onChange, onReset }) => {
  const patch = (partial: Partial<CharacterAppearance>) => onChange({ ...value, ...partial });

  return (
    <div className="space-y-4">
      {/* Live miniature CSS preview card */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-gradient-to-br from-[#FFFDF7] via-[#FDF3DF] to-[#F7E5C2] p-3.5 shadow-inner">
        <div className="flex items-center gap-3.5">
          {/* Cute stylized miniature avatar preview matching 3D colors */}
          <div className="relative flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border border-amber-300/60 bg-[#2C1810]/5">
            {/* Turban or Hair */}
            {value.hairStyle === "turban" ? (
              <div
                className="h-3.5 w-8 rounded-t-full border border-black/10 shadow-sm"
                style={{ backgroundColor: value.accentColor }}
              />
            ) : (
              <div
                className="h-2.5 w-7 rounded-t-full"
                style={{
                  backgroundColor: value.hairStyle === "elder-white" ? "#DCD7D0" : value.hairColor
                }}
              />
            )}
            {/* Head */}
            <div
              className="relative -mt-1 flex h-5 w-5 items-center justify-center rounded-full border border-black/10"
              style={{ backgroundColor: value.skinTone }}
            >
              {value.bindiOrTilak === "bindi" && (
                <span className="absolute top-1 h-1 w-1 rounded-full bg-red-600" />
              )}
              {value.bindiOrTilak === "tilak" && (
                <span className="absolute top-0.5 h-1.5 w-0.5 rounded-full bg-amber-500" />
              )}
              {value.glasses && (
                <span className="h-1.5 w-4 rounded-sm border border-[#2C1810]/80" />
              )}
              {value.facialHair && value.facialHair !== "none" && (
                <span
                  className="absolute bottom-0.5 h-1 w-3 rounded-full"
                  style={{ backgroundColor: value.hairStyle === "elder-white" ? "#DCD7D0" : value.hairColor }}
                />
              )}
            </div>
            {/* Outfit torso */}
            <div
              className="relative -mt-0.5 h-6 w-8 rounded-t-lg rounded-b-md border border-black/10 shadow-sm"
              style={{ backgroundColor: value.primaryColor }}
            >
              {/* Dupatta / Stole stripe */}
              <div
                className="absolute right-0.5 top-0 h-full w-2 rounded-tr-lg opacity-90"
                style={{ backgroundColor: value.accentColor }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              3D Porch Character
            </div>
            <p className="mt-0.5 text-xs text-[#6B5744]">
              <span className="font-semibold capitalize text-[#2C1810]">{value.attire}</span>
              {" · "}
              <span className="capitalize">{value.hairStyle.replace("-", " ")}</span>
              {value.accessory && value.accessory !== "none" ? ` · ${value.accessory}` : ""}
            </p>
            <p className="mt-0.5 text-[11px] text-[#8C7560]">
              Updates live on their 3D Haveli porch when saved
            </p>
          </div>
        </div>

        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300/70 bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-[#6B5744] hover:bg-white"
            title="Reset to default heritage look"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      {/* Attire */}
      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
          Attire
        </label>
        <div className="grid grid-cols-5 gap-1.5">
          {ATTIRE_OPTIONS.map((opt) => {
            const active = value.attire === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ attire: opt.id })}
                className={`flex flex-col items-center gap-0.5 rounded-lg border px-1.5 py-2 text-[11px] font-medium transition ${
                  active
                    ? "border-[#B84A27] bg-[#B84A27]/10 text-[#8F3518] shadow-xs"
                    : "border-amber-200/70 bg-white text-[#5C4735] hover:border-amber-300"
                }`}
              >
                <span className="text-sm">{opt.emoji}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Skin Tone */}
      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
          Skin Tone
        </label>
        <div className="flex flex-wrap gap-2">
          {SKIN_TONE_PRESETS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => patch({ skinTone: hex })}
              className={`h-7 w-7 rounded-full border-2 transition ${
                value.skinTone === hex
                  ? "scale-110 border-[#2C1810] ring-2 ring-amber-400/70"
                  : "border-white shadow-xs hover:scale-105"
              }`}
              style={{ backgroundColor: hex }}
              aria-label={`Skin tone ${hex}`}
            />
          ))}
        </div>
      </div>

      {/* Primary Outfit Color */}
      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
          Patola Outfit Color
        </label>
        <div className="flex flex-wrap gap-2">
          {OUTFIT_COLOR_PRESETS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => patch({ primaryColor: hex })}
              className={`h-7 w-7 rounded-full border-2 transition ${
                value.primaryColor === hex
                  ? "scale-110 border-[#2C1810] ring-2 ring-amber-400/70"
                  : "border-white shadow-xs hover:scale-105"
              }`}
              style={{ backgroundColor: hex }}
              aria-label={`Outfit color ${hex}`}
            />
          ))}
        </div>
      </div>

      {/* Accent / Dupatta / Paghdi Color */}
      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
          Dupatta / Trim / Paghdi Accent
        </label>
        <div className="flex flex-wrap gap-2">
          {ACCENT_COLOR_PRESETS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => patch({ accentColor: hex })}
              className={`h-7 w-7 rounded-full border-2 transition ${
                value.accentColor === hex
                  ? "scale-110 border-[#2C1810] ring-2 ring-amber-400/70"
                  : "border-white shadow-xs hover:scale-105"
              }`}
              style={{ backgroundColor: hex }}
              aria-label={`Accent color ${hex}`}
            />
          ))}
        </div>
      </div>

      {/* Hair Style & Color */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
            Hair / Headwear
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {HAIR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  patch({
                    hairStyle: opt.id,
                    ...(opt.id === "elder-white" ? { hairColor: "#DCD7D0" } : {})
                  })
                }
                className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  value.hairStyle === opt.id
                    ? "border-[#1F6E6C] bg-[#1F6E6C]/10 text-[#14504E]"
                    : "border-amber-200/70 bg-white text-[#5C4735] hover:border-amber-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
            Hair Color &amp; Eyewear
          </label>
          <div className="mb-2.5 flex flex-wrap gap-2">
            {HAIR_COLOR_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => patch({ hairColor: hex })}
                className={`h-6 w-6 rounded-full border-2 transition ${
                  value.hairColor === hex
                    ? "scale-110 border-[#2C1810] ring-2 ring-amber-400/70"
                    : "border-white shadow-xs"
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Hair color ${hex}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => patch({ glasses: !value.glasses })}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              value.glasses
                ? "border-[#B84A27] bg-[#B84A27]/10 text-[#8F3518]"
                : "border-amber-200/70 bg-white text-[#5C4735]"
            }`}
          >
            <Glasses className="h-3.5 w-3.5" />
            {value.glasses ? "Wearing Glasses" : "Add Glasses"}
          </button>
        </div>
      </div>

      {/* Facial Hair & Bindi/Tilak */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
            Facial Hair
          </label>
          <div className="flex gap-1">
            {FACIAL_HAIR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ facialHair: opt.id })}
                className={`flex-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-medium transition ${
                  (value.facialHair ?? "none") === opt.id
                    ? "border-[#B84A27] bg-[#B84A27]/10 text-[#8F3518]"
                    : "border-amber-200/70 bg-white text-[#5C4735]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
            Bindi / Tilak
          </label>
          <div className="flex gap-1">
            {MARK_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ bindiOrTilak: opt.id })}
                className={`flex-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-medium transition ${
                  (value.bindiOrTilak ?? "none") === opt.id
                    ? "border-[#B84A27] bg-[#B84A27]/10 text-[#8F3518]"
                    : "border-amber-200/70 bg-white text-[#5C4735]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Handheld Accessory */}
      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#6B5744]">
          Porch Accessory
        </label>
        <div className="grid grid-cols-5 gap-1.5">
          {ACCESSORY_OPTIONS.map((opt) => {
            const active = (value.accessory ?? "none") === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ accessory: opt.id })}
                className={`flex flex-col items-center gap-0.5 rounded-lg border px-1.5 py-2 text-[11px] font-medium transition ${
                  active
                    ? "border-[#D4942A] bg-amber-50 text-amber-900 shadow-xs"
                    : "border-amber-200/70 bg-white text-[#5C4735] hover:border-amber-300"
                }`}
              >
                <span className="text-sm">{opt.emoji}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
