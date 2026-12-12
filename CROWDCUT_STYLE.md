# CrowdCut — ghid de stil (adaptare la look-ul Beach, Please!)

Dă fișierul ăsta lui Claude Code cu instrucțiunea:
"Restyle the existing site to follow CROWDCUT_STYLE.md. Do not change routes, logic or copy. Change only colors, fonts, spacing, radii, buttons and the logo."

## 1. Culori

| Rol | Valoare | Unde |
|---|---|---|
| Fundal | `#0F1011` | pagina |
| Suprafață | `#17181A` | carduri, bara de navigație |
| Suprafață ridicată | `#1F2023` | input-uri, hover |
| Bordură | `rgba(255,255,255,0.10)` | contur de 1px pe carduri și pastile |
| Text | `#F5F5F2` | titluri, text principal |
| Text secundar | `#A0A1A8` | descrieri, etichete |
| Accent (verde Beach, Please!) | `#76F44F` | butonul principal, cuvântul-cheie din titlu, cifre importante, starea activă |
| Text pe accent | `#0A0A0B` | textul din butonul verde |
| Verde închis | `#14290E` | fundal de chip/insignă cu text verde |
| Urgență (coral) | `#F0705A` | doar countdown, „SIMULARE", avertizări |
| Coral închis | `#2A1512` | fundalul pastilei de urgență |

Reguli:
- Un singur accent. Verdele apare de 1–2 ori pe ecran, nu peste tot.
- Fără gradiente pe butoane sau carduri. Fără umbre colorate.
- Peste poze și video: un strat `rgba(15,16,17,0.55)` ca textul să rămână lizibil.

## 2. Fonturi (Google Fonts, gratuite)

```html
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
```

| Rol | Font | Stil |
|---|---|---|
| Titlu mare (hero) | Anton | MAJUSCULE, `line-height: 0.95`, `letter-spacing: -0.01em`, 56–120px desktop, 44–56px mobil |
| Titluri de secțiune, cifre | Space Grotesk 700 | 24–36px, `letter-spacing: -0.02em` |
| Butoane, etichete, meniu | Space Grotesk 700 | MAJUSCULE, 13–15px, `letter-spacing: 0.06em` |
| Text | Inter 400/500 | 15–16px, `line-height: 1.5` |

În titlul hero, un singur cuvânt e verde (ex.: „FĂ-ȚI CLIPUL. **VINDE** BILETE.").

## 3. Forme și spațiere

- Grilă de 8px. Padding de pagină: 20px mobil, 32–48px desktop. Lățime maximă conținut: 1200px.
- Butoane și pastile: complet rotunjite (`border-radius: 999px`).
- Carduri: `border-radius: 20px`, fundal Suprafață, bordură de 1px.
- Bara de navigație: o pastilă plutitoare, fundal `rgba(15,16,17,0.8)` cu `backdrop-filter: blur(12px)`, bordură de 1px, înălțime 64px, logo în stânga, butonul verde în dreapta.
- Ținte de atingere: minimum 44px. Butonul principal: 56px înălțime.

## 4. Componente

**Buton principal**
```css
.btn-primary{background:#76F44F;color:#0A0A0B;border:0;border-radius:999px;
  height:56px;padding:0 28px;font:700 15px 'Space Grotesk',sans-serif;
  letter-spacing:.06em;text-transform:uppercase}
.btn-primary:hover{background:#8AF868}
```

**Buton secundar**
```css
.btn-ghost{background:transparent;color:#F5F5F2;border:1px solid rgba(255,255,255,.16);
  border-radius:999px;height:48px;padding:0 22px;font:700 14px 'Space Grotesk',sans-serif;
  letter-spacing:.06em;text-transform:uppercase}
```

**Pastilă de urgență (countdown, SIMULARE)**
```css
.pill-alert{background:#2A1512;color:#F0705A;border:1px solid rgba(240,112,90,.4);
  border-radius:999px;padding:10px 18px;font:700 13px 'Space Grotesk',sans-serif;
  letter-spacing:.08em;text-transform:uppercase}
```

**Chip de recompensă**
```css
.chip{background:#14290E;color:#76F44F;border-radius:999px;padding:6px 12px;
  font:600 12px Inter,sans-serif}
```

**Card**
```css
.card{background:#17181A;border:1px solid rgba(255,255,255,.10);border-radius:20px;padding:20px}
```

## 5. Variabile CSS

```css
:root{
  --bg:#0F1011; --surface:#17181A; --surface-2:#1F2023;
  --border:rgba(255,255,255,.10);
  --text:#F5F5F2; --muted:#A0A1A8;
  --accent:#76F44F; --on-accent:#0A0A0B; --accent-dim:#14290E;
  --alert:#F0705A; --alert-dim:#2A1512;
  --radius-card:20px; --radius-pill:999px;
  --font-display:'Anton',sans-serif;
  --font-head:'Space Grotesk',sans-serif;
  --font-body:'Inter',sans-serif;
}
body{background:var(--bg);color:var(--text);font-family:var(--font-body)}
```

## 6. Tailwind (dacă site-ul folosește Tailwind)

```js
// tailwind.config.js -> theme.extend
colors:{
  bg:'#0F1011', surface:'#17181A', surface2:'#1F2023',
  ink:'#F5F5F2', muted:'#A0A1A8',
  accent:'#76F44F', onaccent:'#0A0A0B', accentdim:'#14290E',
  alert:'#F0705A', alertdim:'#2A1512'
},
fontFamily:{
  display:['Anton','sans-serif'],
  head:['Space Grotesk','sans-serif'],
  body:['Inter','sans-serif']
},
borderRadius:{ card:'20px' }
```

## 7. Logo CrowdCut

Simbol: triunghi de play tăiat de o linie oblică. Lângă el, numele în Space Grotesk 700, cu „Cut" în verde.

**Simbol (pe fundal închis)**
```html
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="32" height="32" role="img" aria-label="CrowdCut">
  <defs><mask id="cc-cut"><rect width="96" height="96" fill="#fff"/>
  <line x1="60" y1="2" x2="30" y2="94" stroke="#000" stroke-width="9"/></mask></defs>
  <path d="M20 12 L20 84 L82 48 Z" fill="#76F44F" stroke="#76F44F" stroke-width="8"
        stroke-linejoin="round" mask="url(#cc-cut)"/>
</svg>
```

**Logo complet (simbol + nume)**
```html
<a href="/" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none">
  <!-- svg-ul de mai sus, 32x32 -->
  <span style="font:700 22px 'Space Grotesk',sans-serif;letter-spacing:-0.03em;color:#F5F5F2">
    Crowd<span style="color:#76F44F">Cut</span>
  </span>
</a>
```

Reguli de folosire:
- Pe fundal închis: simbol verde, „Crowd" alb, „Cut" verde.
- Pe fundal verde: totul în `#0A0A0B`.
- Favicon / iconiță de aplicație: pătrat `#0A0A0B` cu colțuri rotunjite (25% din latură) și simbolul verde centrat.
- Spațiu liber în jurul logo-ului: cel puțin jumătate din înălțimea simbolului.

## 8. Ce NU faci

- Nu folosi logo-ul, numele sau fotografiile Beach, Please! fără acordul organizatorilor. Preiei doar paleta și atmosfera.
- Nu pune al doilea accent (fără portocaliu, mov sau albastru ca accent).
- Nu folosi Anton pentru text lung; e doar pentru titluri scurte, cu majuscule.
- Nu scrie text verde pe fundal alb; verdele stă doar pe fundal închis.
