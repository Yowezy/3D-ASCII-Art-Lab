export type EffectType = "none" | "ascii" | "bayer" | "noise";
export interface EffectSettings {
  effectType: EffectType; brightness: number; contrast: number;
  target: { mode: string; background: { type: string; solidColor: string; gradientStart: string; gradientEnd: string; gradientDirection: string } };
  ascii: { font: string; characters: string; resolution: number; scale: number; color: string; colorTrio: string[]; useColorTrio: boolean };
  dither: { matrixType: number; scale: number };
  colors: { usePalette: boolean; reversePalette: boolean; background: string; palette: string[]; active: boolean[] };
  aspectRatio: { width: number; height: number };
  lighting: { directionalAngle: number; intensity: number };
  isDark: boolean;
}
export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
export interface EffectPreset { id: string; name: string; category: "ascii"|"dither"|"mixed"; description?: string; settings: DeepPartial<EffectSettings> & Record<string, unknown>; }
