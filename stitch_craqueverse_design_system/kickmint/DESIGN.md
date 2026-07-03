---
name: KickMint
colors:
  surface: '#101415'
  surface-dim: '#101415'
  surface-bright: '#363a3b'
  surface-container-lowest: '#0b0f10'
  surface-container-low: '#191c1e'
  surface-container: '#1d2022'
  surface-container-high: '#272a2c'
  surface-container-highest: '#323537'
  on-surface: '#e0e3e5'
  on-surface-variant: '#b9cbbb'
  inverse-surface: '#e0e3e5'
  inverse-on-surface: '#2d3133'
  outline: '#849586'
  outline-variant: '#3b4b3e'
  surface-tint: '#00e383'
  primary: '#f2fff1'
  on-primary: '#00391d'
  primary-container: '#00ff94'
  on-primary-container: '#00713f'
  inverse-primary: '#006d3c'
  secondary: '#c6c6ca'
  on-secondary: '#2f3034'
  secondary-container: '#4a4b4f'
  on-secondary-container: '#bbbbbf'
  tertiary: '#f5fdff'
  on-tertiary: '#00363e'
  tertiary-container: '#95ecff'
  on-tertiary-container: '#006c7c'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#5bffa1'
  primary-fixed-dim: '#00e383'
  on-primary-fixed: '#00210e'
  on-primary-fixed-variant: '#00522c'
  secondary-fixed: '#e2e2e6'
  secondary-fixed-dim: '#c6c6ca'
  on-secondary-fixed: '#1a1c1f'
  on-secondary-fixed-variant: '#45474a'
  tertiary-fixed: '#a3eeff'
  tertiary-fixed-dim: '#14d9f6'
  on-tertiary-fixed: '#001f25'
  on-tertiary-fixed-variant: '#004e5a'
  background: '#101415'
  on-background: '#e0e3e5'
  surface-variant: '#323537'
typography:
  display-lg:
    fontFamily: Anybody
    fontSize: 72px
    fontWeight: '800'
    lineHeight: '1.1'
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Anybody
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Anybody
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Anybody
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.3'
  body-lg:
    fontFamily: Hanken Grotesk
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: '1.0'
    letterSpacing: 0.05em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 4px
  xs: 8px
  sm: 16px
  md: 24px
  lg: 40px
  xl: 64px
  gutter: 20px
  margin: 24px
---

## Brand & Style
The brand personality is defined by agility, precision, and high-energy performance. It is designed to resonate with a target audience of athletes, digital collectors, and tech-forward enthusiasts who value speed and clarity. The UI evokes an emotional response of "freshened momentum"—combining the excitement of live competition with the polished reliability of modern fintech.

The design style is **High-Contrast / Bold** integrated with **Corporate Modern** sensibilities. This design system utilizes aggressive typographic scales and a vibrant accent palette to drive action, while maintaining a structured, systematic backbone that ensures trust and professional utility.

## Colors
The color palette is anchored by a high-octane "Mint" primary, designed to vibrate against deep, obsidian neutrals. 

- **Primary (Mint):** Used for critical actions, success states, and brand highlights. It represents energy and "the kick."
- **Secondary (Charcoal):** The foundation of the interface, providing a deep, low-glare canvas for long-session endurance.
- **Tertiary (Electric Blue):** Used for secondary interactive elements, data visualization, and informative highlights.
- **Neutral:** A range of cool grays used for typography and borders to maintain legibility without sacrificing the dark-mode aesthetic.

## Typography
The typography system uses a variable-width expressive font for headers to convey movement and power. This is balanced by a sharp, contemporary sans-serif for body text to ensure maximum readability in data-heavy environments. 

Technical details and metadata are handled by a precise monospaced font, reinforcing the "minting" and tech-focused nature of the product. Use `display-lg` sparingly for hero sections only. All headlines should utilize a tighter letter-spacing to maintain a "locked-in" visual density.

## Layout & Spacing
This design system employs a **Fluid Grid** model based on a 12-column architecture for desktop and a 4-column architecture for mobile. The spacing rhythm is strictly derived from a 4px baseline, ensuring all components align to a predictable vertical and horizontal cadence.

- **Desktop (1440px+):** 12 columns, 24px gutters, 80px side margins.
- **Tablet (768px - 1439px):** 8 columns, 20px gutters, 40px side margins.
- **Mobile (Up to 767px):** 4 columns, 16px gutters, 20px side margins.

Content should stack vertically on mobile, with horizontal scrolling reserved only for chip-based filters or data tables.

## Elevation & Depth
Depth is conveyed through **Tonal Layers** rather than heavy shadows to maintain a clean, performant feel. Surfaces "lift" by becoming progressively lighter in color:

1.  **Level 0 (Background):** The base secondary color.
2.  **Level 1 (Cards/Containers):** A slightly desaturated, lighter tint of the base.
3.  **Level 2 (Popovers/Modals):** The lightest neutral-charcoal blend with a subtle 1px inner-border (stroke) using 10% opacity primary color to simulate a "glow" from beneath.

Where shadows are necessary for critical overlays, use **Ambient Shadows**: extra-diffused, low-opacity (#000000 at 40%) with an 8px blur and 4px Y-offset.

## Shapes
The shape language is **Rounded**, striking a balance between the organic nature of human movement and the precision of digital interfaces. 

Interactive elements like buttons and input fields use a standard 0.5rem (8px) corner radius. For larger containers and cards, the `rounded-lg` (16px) or `rounded-xl` (24px) tokens should be applied to create a friendly, approachable container for high-intensity data. Icons and small decorative elements should always follow the 8px radius to maintain consistency.

## Components
- **Buttons:** Primary buttons use the Mint primary color with black text for maximum contrast. They feature a subtle "skew" transform (2 degrees) on hover to indicate momentum.
- **Chips:** Used for categories or tags. These are outlined with a 1px Mint border and use the monospaced label font.
- **Inputs:** Dark-filled with a bottom-only Mint border that expands to a full 1px outline upon focus.
- **Cards:** Utilize the "Level 1" tonal layer with no external shadow. On hover, the card border glows slightly with the primary color.
- **Lists:** High-density rows with 1px dividers. Every third row should have a subtle tint variation to aid horizontal tracking in large data sets.
- **Progress Indicators:** Use the Mint primary color with a glowing backdrop blur effect to signify "active" minting or loading processes.