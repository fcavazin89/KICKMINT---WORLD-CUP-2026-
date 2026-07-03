---
name: CraqueVerse
colors:
  surface: '#0e1511'
  surface-dim: '#0e1511'
  surface-bright: '#343b36'
  surface-container-lowest: '#09100c'
  surface-container-low: '#161d19'
  surface-container: '#1a211d'
  surface-container-high: '#242c27'
  surface-container-highest: '#2f3632'
  on-surface: '#dde4dd'
  on-surface-variant: '#bbcabf'
  inverse-surface: '#dde4dd'
  inverse-on-surface: '#2b322d'
  outline: '#86948a'
  outline-variant: '#3c4a42'
  surface-tint: '#4edea3'
  primary: '#4edea3'
  on-primary: '#003824'
  primary-container: '#10b981'
  on-primary-container: '#00422b'
  inverse-primary: '#006c49'
  secondary: '#bec6e0'
  on-secondary: '#283044'
  secondary-container: '#3f465c'
  on-secondary-container: '#adb4ce'
  tertiary: '#ffb3af'
  on-tertiary: '#650911'
  tertiary-container: '#fc7c78'
  on-tertiary-container: '#711419'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#6ffbbe'
  primary-fixed-dim: '#4edea3'
  on-primary-fixed: '#002113'
  on-primary-fixed-variant: '#005236'
  secondary-fixed: '#dae2fd'
  secondary-fixed-dim: '#bec6e0'
  on-secondary-fixed: '#131b2e'
  on-secondary-fixed-variant: '#3f465c'
  tertiary-fixed: '#ffdad7'
  tertiary-fixed-dim: '#ffb3af'
  on-tertiary-fixed: '#410005'
  on-tertiary-fixed-variant: '#842225'
  background: '#0e1511'
  on-background: '#dde4dd'
  surface-variant: '#2f3632'
  holo-gold: '#F59E0B'
  neon-purple: '#8B5CF6'
  score-up: '#22C55E'
  score-down: '#EF4444'
  text-primary: '#F8FAFC'
  text-muted: '#94A3B8'
typography:
  display-lg:
    fontFamily: Montserrat
    fontSize: 48px
    fontWeight: '800'
    lineHeight: 56px
    letterSpacing: -0.02em
  display-md:
    fontFamily: Montserrat
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
  headline-sm:
    fontFamily: Montserrat
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  data-lg:
    fontFamily: JetBrains Mono
    fontSize: 20px
    fontWeight: '500'
    lineHeight: 24px
  data-md:
    fontFamily: JetBrains Mono
    fontSize: 16px
    fontWeight: '500'
    lineHeight: 20px
  label-caps:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '700'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  p-card: 16px
  gap-grid: 16px
  margin-mobile: 16px
  margin-desktop: 32px
---

# CraqueVerse Design System

## 🎨 1. Filosofia e Princípios de Design
1. **Dark Mode First:** Visual imersivo com fundos escuros (`#0F172A`) para destacar colecionáveis.
2. **Glassmorphism:** Uso de `backdrop-blur` e transparências sutis para painéis de dados.
3. **Gamificação:** Feedback visual imediato com brilhos e animações.
4. **Hierarquia de Dados:** Fontes monoespaçadas para números e estatísticas.

## 🌈 2. Paleta de Cores
- **Pitch Green (Primária):** `#10B981` (emerald-500)
- **Deep Navy (Fundo):** `#0F172A` (slate-900)
- **Holo Gold (Raro):** `#F59E0B` (amber-500)
- **Neon Purple (Lendário):** `#8B5CF6` (violet-500)
- **Score Up (Sucesso):** `#22C55E` (green-500)
- **Score Down (Erro):** `#EF4444` (red-500)
- **Text Primary:** `#F8FAFC` (slate-50)
- **Text Muted:** `#94A3B8` (slate-400)

## 🔤 3. Tipografia
- **Display (Títulos):** Montserrat (700, 800) - Esporte e impacto.
- **UI (Corpo):** Inter (400, 500) - Legibilidade.
- **Data (Números):** JetBrains Mono - Precisão Web3/Fantasy.

## 🃏 4. Componentes
- **NFT Cards:** Aspect ratio 3:4, bordas coloridas por raridade, overlay glassmorphism.
- **Packs:** Cantos arredondados, texturas metálicas, selo central.
- **Grid:** Layout responsivo (2 colunas mobile), slots vazios com bordas tracejadas.
- **Buttons:** 
  - Primário: Gradiente Emerald para Teal, arredondado.
  - Secundário: Outline Slate-600.

## 📐 5. Espaçamento
- Base 8px.
- Padding Cards: 16px (p-4).
- Gap Grid: 16px (gap-4) mobile.
