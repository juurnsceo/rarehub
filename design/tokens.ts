// GENERATED from design/tokens.json — do not edit. Run: npm run design:build
export const tokens = {
  "color": {
    "paper": "#F7F6F2",
    "surface": "#FFFFFF",
    "ink": "#17202E",
    "muted": "#5E6675",
    "faint": "#8B92A0",
    "line": "#E6E4DE",
    "lineStrong": "#D2CFC6",
    "action": "#5B3CC4",
    "actionHover": "#4A2FA6",
    "actionTint": "#EFEAFB",
    "attention": "#D9661F",
    "attentionTint": "#FBEADF",
    "done": "#1F8A5B",
    "doneTint": "#E2F3EA",
    "danger": "#C23B3B",
    "tile": "#F1EFEA"
  },
  "font": {
    "title": "'Inter Tight', 'Inter', -apple-system, system-ui, sans-serif",
    "text": "'Inter', -apple-system, system-ui, sans-serif",
    "mono": "'JetBrains Mono', ui-monospace, monospace"
  },
  "size": {
    "xs": 12,
    "sm": 14,
    "md": 16,
    "lg": 18,
    "xl": 22,
    "xxl": 28,
    "display": 36,
    "hero": 44
  },
  "weight": {
    "regular": 400,
    "medium": 500,
    "semibold": 600
  },
  "space": {
    "1": 4,
    "2": 8,
    "3": 12,
    "4": 16,
    "5": 20,
    "6": 24,
    "8": 32,
    "10": 40,
    "12": 48
  },
  "radius": {
    "sm": 8,
    "md": 12,
    "lg": 16,
    "pill": 999
  },
  "shadow": {
    "sheet": "0 -8px 32px rgba(23,32,46,0.12)",
    "pop": "0 8px 24px rgba(23,32,46,0.10)"
  },
  "touch": 44,
  "motion": {
    "fast": "120ms",
    "base": "200ms",
    "ease": "cubic-bezier(0.2, 0.8, 0.2, 1)"
  }
} as const;
export type Tokens = typeof tokens;
