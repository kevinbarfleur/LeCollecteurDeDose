<template>
  <!-- Filtres partagés des cartes : la nébuleuse naît de la silhouette de la relique -->
  <svg class="sr-only" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <SynthDustFilter />
      <filter id="lc-nebula" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0" result="mono" />
        <feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="3" seed="11" result="noise" />
        <feDisplacementMap in="mono" in2="noise" scale="46" xChannelSelector="R" yChannelSelector="G" result="warped" />
        <feGaussianBlur in="warped" stdDeviation="9" />
      </filter>
      <!-- reflets du foil : la même nébuleuse, étirée en traînées par un autre bruit -->
      <filter id="lc-nebula-shine" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0" result="mono" />
        <feTurbulence type="fractalNoise" baseFrequency="0.006 0.034" numOctaves="2" seed="4" result="noise" />
        <feDisplacementMap in="mono" in2="noise" scale="56" xChannelSelector="R" yChannelSelector="G" result="warped" />
        <feGaussianBlur in="warped" stdDeviation="8" />
      </filter>
      <!-- synthétisées : la relique irisée comme une pellicule d'huile, sa luminance devient des franges de couleur -->
      <filter id="lc-prism" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0" result="mono" />
        <feGaussianBlur in="mono" stdDeviation="3.5" result="soft" />
        <feComponentTransfer in="soft" result="film">
          <feFuncR type="table" tableValues="1.000 0.905 0.655 0.345 0.095 0.000 0.095 0.345 0.655 0.905 1.000 0.905 0.655 0.345 0.095 0.000 0.095" />
          <feFuncG type="table" tableValues="0.250 0.043 0.011 0.165 0.448 0.750 0.957 0.989 0.835 0.552 0.250 0.043 0.011 0.165 0.448 0.750 0.957" />
          <feFuncB type="table" tableValues="0.250 0.552 0.835 0.989 0.957 0.750 0.448 0.165 0.011 0.043 0.250 0.552 0.835 0.989 0.957 0.750 0.448" />
        </feComponentTransfer>
        <!-- seuls les éclats de la relique s'irisent : les franges sont pondérées par sa lumière -->
        <feComponentTransfer in="mono" result="glint">
          <feFuncR type="gamma" amplitude="1.6" exponent="2.4" offset="0" />
          <feFuncG type="gamma" amplitude="1.6" exponent="2.4" offset="0" />
          <feFuncB type="gamma" amplitude="1.6" exponent="2.4" offset="0" />
        </feComponentTransfer>
        <feComposite in="film" in2="glint" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" />
      </filter>
      <!-- synthétisées : la projection se désynchronise ; la carte, trous compris, se déchire
           en tranches horizontales et ses couleurs se dédoublent (six formes d'accroc) -->
      <filter id="lc-tear-1" x="-8%" y="-2%" width="116%" height="104%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.045" numOctaves="1" seed="7" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
        <feComponentTransfer in="flat" result="bands">
          <feFuncR type="discrete" tableValues="0.5 0.3 0.5 0.15 0.5 0.5 0.5 0.85 0.5 0.5 0.7 0.5" />
        </feComponentTransfer>
        <feDisplacementMap in="SourceGraphic" in2="bands" scale="30" xChannelSelector="R" yChannelSelector="G" result="torn" />
        <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feOffset in="red" dx="-4" result="redShift" />
        <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
        <feOffset in="cyan" dx="3" result="cyanShift" />
        <feBlend in="redShift" in2="cyanShift" mode="screen" />
      </filter>
      <filter id="lc-tear-2" x="-8%" y="-2%" width="116%" height="104%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.11" numOctaves="1" seed="21" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
        <feComponentTransfer in="flat" result="bands">
          <feFuncR type="discrete" tableValues="0.5 0.5 0.2 0.5 0.9 0.5 0.35 0.5 0.5 0.08 0.5 0.65" />
        </feComponentTransfer>
        <feDisplacementMap in="SourceGraphic" in2="bands" scale="32" xChannelSelector="R" yChannelSelector="G" result="torn" />
        <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feOffset in="red" dx="-4" result="redShift" />
        <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
        <feOffset in="cyan" dx="3" result="cyanShift" />
        <feBlend in="redShift" in2="cyanShift" mode="screen" />
        <feComponentTransfer>
          <feFuncR type="linear" slope="1.1" />
          <feFuncG type="linear" slope="1.1" />
          <feFuncB type="linear" slope="1.1" />
        </feComponentTransfer>
      </filter>
      <filter id="lc-tear-3" x="-8%" y="-2%" width="116%" height="104%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.022" numOctaves="1" seed="3" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
        <feComponentTransfer in="flat" result="bands">
          <feFuncR type="discrete" tableValues="0.5 0.5 0.5 0.38 0.5 0.5 0.62 0.5 0.5 0.5 0.5 0.5" />
        </feComponentTransfer>
        <feDisplacementMap in="SourceGraphic" in2="bands" scale="18" xChannelSelector="R" yChannelSelector="G" result="torn" />
        <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feOffset in="red" dx="-2" result="redShift" />
        <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
        <feOffset in="cyan" dx="2" result="cyanShift" />
        <feBlend in="redShift" in2="cyanShift" mode="screen" />
      </filter>
      <!-- des blocs entiers de la carte sautent de côté -->
      <filter id="lc-tear-4" x="-8%" y="-4%" width="116%" height="108%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.07" numOctaves="1" seed="13" result="h" />
        <feComponentTransfer in="h" result="hb">
          <feFuncR type="discrete" tableValues="0 0 0 1 0 0 1 0 0 0" />
          <feFuncA type="discrete" tableValues="1" />
        </feComponentTransfer>
        <feTurbulence type="fractalNoise" baseFrequency="0.05 0.00001" numOctaves="1" seed="5" result="v" />
        <feComponentTransfer in="v" result="vb">
          <feFuncR type="discrete" tableValues="0 0 0 1 1 0 0 1 0 0" />
          <feFuncA type="discrete" tableValues="1" />
        </feComponentTransfer>
        <feComposite in="hb" in2="vb" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="blocks" />
        <feColorMatrix in="blocks" type="matrix" values="0.36 0 0 0 0.5  -0.15 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="disp" />
        <feDisplacementMap in="SourceGraphic" in2="disp" scale="30" xChannelSelector="R" yChannelSelector="G" result="torn" />
        <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feOffset in="red" dx="-3" dy="0" result="redShift" />
        <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
        <feOffset in="cyan" dx="3" dy="0" result="cyanShift" />
        <feBlend in="redShift" in2="cyanShift" mode="screen" />
      </filter>
      <!-- un éclat de rayonnement : la carte ne bouge pas, ses couleurs se séparent -->
      <filter id="lc-tear-5" x="-4%" y="-2%" width="108%" height="104%" color-interpolation-filters="sRGB">
        <feOffset in="SourceGraphic" dx="0" dy="0" result="torn" />
        <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feOffset in="red" dx="-5" dy="1" result="redShift" />
        <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
        <feOffset in="cyan" dx="4" dy="-1" result="cyanShift" />
        <feBlend in="redShift" in2="cyanShift" mode="screen" />
        <feComponentTransfer>
          <feFuncR type="linear" slope="1.15" />
          <feFuncG type="linear" slope="1.15" />
          <feFuncB type="linear" slope="1.15" />
        </feComponentTransfer>
      </filter>
      <!-- quelques larges bandes glissent loin, dans un flash -->
      <filter id="lc-tear-6" x="-14%" y="-2%" width="128%" height="104%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.018" numOctaves="1" seed="29" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
        <feComponentTransfer in="flat" result="bands">
          <feFuncR type="discrete" tableValues="0.5 0.5 0.5 0.5 0.08 0.5 0.5 0.5 0.92 0.5 0.5 0.5" />
        </feComponentTransfer>
        <feDisplacementMap in="SourceGraphic" in2="bands" scale="64" xChannelSelector="R" yChannelSelector="G" result="torn" />
        <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feOffset in="red" dx="-5" dy="0" result="redShift" />
        <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
        <feOffset in="cyan" dx="4" dy="0" result="cyanShift" />
        <feBlend in="redShift" in2="cyanShift" mode="screen" />
        <feComponentTransfer>
          <feFuncR type="linear" slope="1.2" />
          <feFuncG type="linear" slope="1.2" />
          <feFuncB type="linear" slope="1.2" />
        </feComponentTransfer>
      </filter>
    </defs>
  </svg>
</template>
