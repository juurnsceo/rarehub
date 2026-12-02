# RareHub design rules

Every screen follows these. If a screen needs to break one, change the rule here first.

## One place for every style
- **All** colors, fonts, sizes, spacing, radii and motion live in `design/tokens.json`.
  `npm run design:build` generates `tokens.css` (web) and `tokens.ts` (app). Never type a raw hex or px in a screen.
- Reusable patterns live in the kit (`design/kit.css` for web, matching components in the app).
  A pattern used twice becomes a kit item and goes on the style page (`design/index.html`).

## Look
- Calm and human. Warm paper background, white surfaces, ink text. Titles in Fraunces, everything else in Inter.
- **Mostly one color.** Violet (`action`) is the action color and the color of engine suggestions.
- **Orange means it needs you** — a dose due, a missing detail, a claim waiting. Nothing else is orange.
- **Green means done or active** (recruiting trial, verified profile, logged). Red only for destructive actions.
- **✦ = a suggestion from the engine** ("Looks like a new gene therapy program — confirm?").

## Layout and flow
- **Mobile first.** Design at 390px, then check 768px and desktop. Bottom tab bar on phone.
- **One primary (filled) button per screen or sheet.** Second action: outline. Quiet actions: ghost text. Cancel: plain.
- **Pop-ups are bottom sheets on phone**, centered on desktop.
- **Details in rows, not columns.** Label left, value right; the value is what you tap to change.
- **Actions appear on hover** on desktop; always visible on touch.
- **Hide secondary controls behind an icon** (filters behind a filter icon). Avoid ⋯ menus when the action can live where it acts.
- **Less on screen.** One headline figure, not five. If a number doesn't change a decision, it doesn't show.
- **Put things where they act.** Follow sits on the profile; "Log dose" sits on the medication.
- **Don't ask what the system knows.** Time defaults to now; the child defaults to the last one used; the disease comes from the profile.
- **Every automatic thing has a manual path.** The engine suggests; a person can always add, fix or remove.
- **Same result, same screen.** A claimed profile looks the same however it was claimed.

## Logging (parent app) — fastest path wins
- Logging a seizure takes **one tap to start** and one to stop. A timer runs; details come after, optional.
- Big targets (≥ 44px), usable one-handed, readable at arm's length, works offline and syncs later.
- Photos and video attach to the event, never to the profile.

## Words
- Short, plain, warm. Talk to parents like a good nurse, to researchers like a colleague.
- "Seizure", "dose", "log", "follow", "claim". No jargon on parent screens without a one-line plain explanation.
- No "successfully", no exclamation marks, no medical advice.
