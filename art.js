/**
 * SKYFLAME — Product illustrations.
 * Hand-built SVGs so the catalogue stays crisp, fast and completely offline.
 * Every drawing gets its own gradient IDs to stay safe when reused on a page.
 */
(function () {
  'use strict';

  var seq = 0;
  var INK = '#171833';
  var INDIGO = '#2c2f7c';
  var ORANGE = '#f25a24';
  var STEEL_LINE = '#8d95a2';
  var SANS = "Archivo, 'Helvetica Neue', Arial, sans-serif";
  var MONO = "'DM Mono', Consolas, monospace";

  function uid() {
    seq = (seq + 1) % 10000;
    return 'sf' + seq;
  }

  function flame(cx, cy, s, fill) {
    return '<g transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')">' +
      '<path d="M0 -16C5 -10 10 -5 10 2A10 10 0 1 1 -10 2C-10 -2 -7 -5 -5 -9C-4 -5 -2 -3 0 -2C1 -6 0 -10 0 -16Z" fill="' + fill + '"/>' +
      '</g>';
  }

  function defs(u) {
    return '<defs>' +
      '<linearGradient id="' + u + '-steel" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#fbfbfc"/><stop offset=".32" stop-color="#dde0e6"/>' +
        '<stop offset=".62" stop-color="#b6bcc6"/><stop offset=".84" stop-color="#e4e7eb"/>' +
        '<stop offset="1" stop-color="#c3c8d0"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + u + '-steelV" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#f6f7f9"/><stop offset=".5" stop-color="#d2d6dd"/>' +
        '<stop offset="1" stop-color="#aeb4bf"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + u + '-bar" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#c9ced6"/>' +
        '<stop offset=".7" stop-color="#7d8591"/><stop offset="1" stop-color="#eef0f3"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + u + '-dark" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#303445"/><stop offset=".55" stop-color="#171925"/>' +
        '<stop offset="1" stop-color="#0b0c13"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + u + '-glass" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#2d3140"/><stop offset=".45" stop-color="#11131c"/>' +
        '<stop offset="1" stop-color="#08090e"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + u + '-oven" cx=".5" cy=".62" r=".72">' +
        '<stop offset="0" stop-color="#ffd38a"/><stop offset=".3" stop-color="#ff8a35"/>' +
        '<stop offset=".62" stop-color="#a83c18"/><stop offset="1" stop-color="#23151a"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + u + '-ember" cx=".5" cy=".5" r=".5">' +
        '<stop offset="0" stop-color="#ffb24d" stop-opacity=".95"/>' +
        '<stop offset=".55" stop-color="#f25a24" stop-opacity=".55"/>' +
        '<stop offset="1" stop-color="#f25a24" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + u + '-indigo" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#4146ad"/><stop offset=".55" stop-color="#2c2f7c"/>' +
        '<stop offset="1" stop-color="#1d1f55"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + u + '-ivory" x1="0" y1="0" x2="1" y2="0">' +
        '<stop offset="0" stop-color="#d9d5cb"/><stop offset=".16" stop-color="#ffffff"/>' +
        '<stop offset=".55" stop-color="#f4f1ea"/><stop offset=".86" stop-color="#e3dfd5"/>' +
        '<stop offset="1" stop-color="#c9c4b8"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + u + '-orange" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#ff8a45"/><stop offset=".5" stop-color="#f25a24"/>' +
        '<stop offset="1" stop-color="#c93a10"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + u + '-counter" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#f2ecdf"/><stop offset=".55" stop-color="#e4dccb"/>' +
        '<stop offset="1" stop-color="#cfc5b1"/>' +
      '</linearGradient>' +
    '</defs>';
  }

  function shadow(cx, cy, rx, ry) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="#0e0f1c" opacity=".16"/>';
  }

  function knob(cx, cy, r, u, opts) {
    opts = opts || {};
    var body = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + (opts.dark ? 'url(#' + u + '-dark)' : 'url(#' + u + '-bar)') + '" stroke="' + (opts.dark ? '#565b6b' : '#6f7784') + '" stroke-width="1.2"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.62) + '" fill="' + (opts.dark ? '#262938' : '#c9ced6') + '" opacity=".55"/>';
    var needle = '<line x1="' + cx + '" y1="' + cy + '" x2="' + cx + '" y2="' + (cy - r * 0.72) + '" stroke="' + ORANGE + '" stroke-width="2" stroke-linecap="round" transform="rotate(' + (opts.angle || 0) + ' ' + cx + ' ' + cy + ')"/>';
    return body + needle;
  }

  function range(u, compact) {
    var left = compact ? 90 : 62;
    var right = compact ? 370 : 398;
    var w = right - left;
    var cx = 230;
    var bgL = left + 12;
    var bgW = w - 24;
    var i;
    var s = [];

    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 360" role="img" aria-label="Skyflame ' + (compact ? 'SF-600 three burner' : 'SF-900 four burner') + ' cooking range">');
    s.push(defs(u));
    s.push('<ellipse cx="' + cx + '" cy="336" rx="' + (compact ? 142 : 174) + '" ry="21" fill="url(#' + u + '-ember)" opacity=".28"/>');
    s.push(shadow(cx, 334, compact ? 132 : 164, 11));

    // Backguard
    s.push('<rect x="' + bgL + '" y="24" width="' + bgW + '" height="82" rx="9" fill="url(#' + u + '-steelV)" stroke="' + STEEL_LINE + '" stroke-width="1.2"/>');
    s.push('<rect x="' + (bgL + 16) + '" y="38" width="' + (bgW - 32) + '" height="38" rx="5" fill="url(#' + u + '-dark)" stroke="#454a5c" stroke-width="1"/>');
    s.push(flame(bgL + 34, 57, 0.62, ORANGE));
    s.push('<text x="' + (cx - 12) + '" y="62" text-anchor="middle" font-family="' + SANS + '" font-size="13" font-weight="800" letter-spacing="3.2" fill="#f4f0e8">SKYFLAME</text>');
    s.push('<text x="' + (bgL + bgW - 26) + '" y="61" text-anchor="end" font-family="' + MONO + '" font-size="10" fill="' + ORANGE + '">' + (compact ? 'SF-600' : 'SF-900') + '</text>');
    s.push('<rect x="' + (bgL + 22) + '" y="86" width="' + (bgW - 44) + '" height="3" rx="1.5" fill="#ffffff" opacity=".55"/>');

    // Cooktop plane
    s.push('<path d="M' + (bgL + 8) + ' 100 L' + (bgL + bgW - 8) + ' 100 L' + (right - 2) + ' 154 L' + (left + 2) + ' 154 Z" fill="url(#' + u + '-glass)" stroke="#3d4252" stroke-width="1.4"/>');
    s.push('<path d="M' + (bgL + 20) + ' 104 L' + (bgL + bgW - 20) + ' 104" stroke="#6f7686" stroke-width="1" opacity=".45"/>');

    // Burners in loose perspective (back row first)
    var burners = compact
      ? [
          { x: cx - w * 0.21, y: 117, rx: 22, ry: 7.5, lit: true },
          { x: cx + w * 0.21, y: 117, rx: 22, ry: 7.5 },
          { x: cx, y: 139, rx: 27, ry: 9, lit: true }
        ]
      : [
          { x: cx - w * 0.2, y: 117, rx: 22, ry: 7.5, lit: true },
          { x: cx + w * 0.2, y: 117, rx: 22, ry: 7.5 },
          { x: cx - w * 0.24, y: 138, rx: 27, ry: 9, lit: true },
          { x: cx + w * 0.24, y: 138, rx: 27, ry: 9 }
        ];
    burners.forEach(function (b, idx) {
      var k = idx;
      s.push('<g>');
      s.push('<ellipse cx="' + b.x + '" cy="' + b.y + '" rx="' + b.rx + '" ry="' + b.ry + '" fill="#090a10" stroke="#4d5262" stroke-width="1.6"/>');
      if (b.lit) {
        s.push('<ellipse cx="' + b.x + '" cy="' + b.y + '" rx="' + (b.rx * 0.8) + '" ry="' + (b.ry * 0.78) + '" fill="none" stroke="' + ORANGE + '" stroke-width="2" opacity=".9"/>');
        s.push('<ellipse cx="' + b.x + '" cy="' + b.y + '" rx="' + (b.rx * 0.52) + '" ry="' + (b.ry * 0.52) + '" fill="#ff9d3d" opacity=".55"/>');
      } else {
        s.push('<ellipse cx="' + b.x + '" cy="' + b.y + '" rx="' + (b.rx * 0.62) + '" ry="' + (b.ry * 0.62) + '" fill="#252837" stroke="#565c6c" stroke-width="1"/>');
      }
      s.push('<ellipse cx="' + b.x + '" cy="' + b.y + '" rx="' + (b.rx * 0.26) + '" ry="' + (b.ry * 0.3) + '" fill="#0b0c12"/>');
      // pan support bars
      s.push('<g stroke="#7b8290" stroke-width="2.2" stroke-linecap="round" opacity=".92">');
      s.push('<line x1="' + (b.x - b.rx - 2) + '" y1="' + b.y + '" x2="' + (b.x + b.rx + 2) + '" y2="' + b.y + '"/>');
      s.push('<line x1="' + b.x + '" y1="' + (b.y - b.ry - 4) + '" x2="' + b.x + '" y2="' + (b.y + b.ry + 4) + '"/>');
      s.push('</g></g>');
    });

    // Right-side depth panel
    s.push('<path d="M' + right + ' 154 L' + (right + 15) + ' 141 L' + (right + 15) + ' 303 L' + right + ' 320 Z" fill="#8e95a1" opacity=".85"/>');
    s.push('<path d="M' + (bgL + bgW) + ' 24 L' + (bgL + bgW + 10) + ' 32 L' + (bgL + bgW + 10) + ' 96 L' + (bgL + bgW) + ' 100 Z" fill="#9aa1ac" opacity=".75"/>');

    // Front body
    s.push('<rect x="' + left + '" y="150" width="' + w + '" height="172" rx="8" fill="url(#' + u + '-steel)" stroke="' + STEEL_LINE + '" stroke-width="1.4"/>');
    s.push('<rect x="' + (left + 10) + '" y="158" width="' + (w - 20) + '" height="40" rx="5" fill="url(#' + u + '-dark)" stroke="#3d4252" stroke-width="1"/>');

    // Display
    s.push('<rect x="' + (cx - 36) + '" y="166" width="72" height="24" rx="4" fill="#07080d" stroke="#4a4f61" stroke-width="1"/>');
    s.push('<text x="' + cx + '" y="182.5" text-anchor="middle" font-family="' + MONO + '" font-size="11" font-weight="500" letter-spacing="1.2" fill="#ff8a45">' + (compact ? '600 MM' : '900 MM') + '</text>');
    s.push('<circle cx="' + (cx - 47) + '" cy="178" r="1.8" fill="' + ORANGE + '"/><circle cx="' + (cx + 47) + '" cy="178" r="1.8" fill="#f4f0e8" opacity=".7"/>');

    // Knobs
    var kAngles = compact ? [40, -35, 15, -50] : [35, -40, 20, -25];
    var knobPositions = compact
      ? [cx - 92, cx - 66, cx + 76]
      : [cx - 112, cx - 84, cx + 84, cx + 112];
    knobPositions.forEach(function (x, n) {
      s.push(knob(x, 178, compact ? 7.5 : 8.5, u, { angle: kAngles[n % kAngles.length] }));
    });

    // Oven door
    var dX = left + 14;
    var dW = w - 28;
    s.push('<rect x="' + dX + '" y="206" width="' + dW + '" height="100" rx="7" fill="url(#' + u + '-steelV)" stroke="#858d99" stroke-width="1.2"/>');
    s.push('<rect x="' + dX + '" y="206" width="' + dW + '" height="100" rx="7" fill="#ffffff" opacity=".12"/>');

    // Handle
    var hW = dW * 0.64;
    var hX = cx - hW / 2;
    s.push('<rect x="' + (hX + 10) + '" y="208" width="8" height="14" rx="3" fill="#6e7682"/>');
    s.push('<rect x="' + (hX + hW - 18) + '" y="208" width="8" height="14" rx="3" fill="#6e7682"/>');
    s.push('<rect x="' + hX + '" y="211" width="' + hW + '" height="9" rx="4.5" fill="url(#' + u + '-bar)" stroke="#6f7784" stroke-width="1"/>');

    // Oven window
    var gX = dX + 26;
    var gW = dW - 52;
    s.push('<rect x="' + gX + '" y="228" width="' + gW + '" height="56" rx="5" fill="url(#' + u + '-oven)" stroke="#171924" stroke-width="4"/>');
    // inside glow and racks
    s.push('<ellipse cx="' + cx + '" cy="262" rx="' + (gW * 0.36) + '" ry="15" fill="#ffd38a" opacity=".34"/>');
    s.push('<path d="M' + (gX + 12) + ' 248 H' + (gX + gW - 12) + ' M' + (gX + 12) + ' 264 H' + (gX + gW - 12) + '" stroke="#2d1a14" stroke-width="2" opacity=".55"/>');
    s.push('<rect x="' + (cx - gW * 0.26) + '" y="259" width="' + (gW * 0.52) + '" height="5" rx="2" fill="#2d1a14" opacity=".5"/>');
    s.push('<path d="M' + (gX + 8) + ' 228 L' + (gX + 38) + ' 228 L' + (gX + 18) + ' 284 L' + (gX + 8) + ' 284 Z" fill="#ffffff" opacity=".07"/>');
    s.push('<path d="M' + (gX + gW - 28) + ' 228 L' + (gX + gW - 14) + ' 228 L' + (gX + gW - 34) + ' 284 L' + (gX + gW - 48) + ' 284 Z" fill="#ffffff" opacity=".045"/>');

    // Bottom trim and feet
    s.push('<rect x="' + (left + 16) + '" y="311" width="' + (w - 32) + '" height="5" rx="2.5" fill="#8d95a2" opacity=".6"/>');
    s.push('<rect x="' + (left + 22) + '" y="320" width="16" height="14" rx="3" fill="#262936"/>');
    s.push('<rect x="' + (right - 38) + '" y="320" width="16" height="14" rx="3" fill="#262936"/>');
    s.push('</svg>');
    return s.join('');
  }

  function heater(u, gallons) {
    var label = gallons ? gallons + ' GAL' : 'SKYFLAME';
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 340" role="img" aria-label="Skyflame ' + (gallons ? gallons + ' gallon ' : '') + 'water heater">');
    s.push(defs(u));
    s.push('<ellipse cx="210" cy="318" rx="112" ry="18" fill="url(#' + u + '-ember)" opacity=".22"/>');
    s.push(shadow(210, 316, 86, 9));

    // Pipes / valves
    s.push('<g fill="none" stroke-width="7" stroke-linecap="round">');
    s.push('<path d="M172 270 V300 Q172 308 164 308 H150" stroke="#d94a1c"/>');
    s.push('<path d="M248 270 V300 Q248 308 256 308 H270" stroke="#3459a6"/>');
    s.push('</g>');
    s.push('<circle cx="172" cy="290" r="7.5" fill="url(#' + u + '-bar)" stroke="#6f7784" stroke-width="1.2"/>');
    s.push('<circle cx="248" cy="290" r="7.5" fill="url(#' + u + '-bar)" stroke="#6f7784" stroke-width="1.2"/>');
    s.push('<circle cx="172" cy="290" r="2.4" fill="' + ORANGE + '"/><circle cx="248" cy="290" r="2.4" fill="' + ORANGE + '"/>');

    // Tank body
    s.push('<rect x="132" y="40" width="156" height="226" rx="52" fill="url(#' + u + '-ivory)" stroke="#b3aea3" stroke-width="1.4"/>');
    // Top indigo band
    s.push('<path d="M132 92 C132 60 148 40 210 40 C272 40 288 60 288 92 L288 98 L132 98 Z" fill="url(#' + u + '-indigo)"/>');
    s.push('<path d="M146 84 C150 60 164 50 186 46" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".25"/>');
    s.push('<text x="210" y="82" text-anchor="middle" font-family="' + SANS + '" font-size="13" font-weight="800" letter-spacing="3" fill="#f4f0e8">SKYFLAME</text>');
    s.push(flame(210, 58, 0.55, ORANGE));

    // Body highlight and shade
    s.push('<rect x="148" y="108" width="12" height="138" rx="6" fill="#ffffff" opacity=".55"/>');
    s.push('<rect x="258" y="108" width="14" height="138" rx="7" fill="#9c9485" opacity=".16"/>');

    // capacity chip
    s.push('<rect x="174" y="114" width="72" height="22" rx="11" fill="#171833" opacity=".08"/>');
    s.push('<text x="210" y="129" text-anchor="middle" font-family="' + MONO + '" font-size="10" font-weight="500" letter-spacing="1.4" fill="' + INDIGO + '">' + label + '</text>');

    // Dial
    s.push('<circle cx="210" cy="190" r="31" fill="#fbfaf7" stroke="#c9c3b7" stroke-width="2"/>');
    s.push('<circle cx="210" cy="190" r="24" fill="none" stroke="#ded9ce" stroke-width="1"/>');
    for (var a = -120; a <= 120; a += 30) {
      var rad = (a - 90) * Math.PI / 180;
      var x1 = 210 + Math.cos(rad) * 19;
      var y1 = 190 + Math.sin(rad) * 19;
      var x2 = 210 + Math.cos(rad) * 23;
      var y2 = 190 + Math.sin(rad) * 23;
      s.push('<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#9b968c" stroke-width="1.4" stroke-linecap="round"/>');
    }
    s.push('<path d="M210 190 L228 176" stroke="' + ORANGE + '" stroke-width="3" stroke-linecap="round"/>');
    s.push('<circle cx="210" cy="190" r="5.5" fill="' + INK + '"/><circle cx="210" cy="190" r="2" fill="#f4f0e8"/>');
    s.push('<text x="210" y="233" text-anchor="middle" font-family="' + MONO + '" font-size="8.5" letter-spacing="1.6" fill="#8b857a">TEMP CONTROL</text>');

    // Bottom cap
    s.push('<path d="M134 236 Q134 262 156 268 H264 Q286 262 286 236 Z" fill="url(#' + u + '-dark)"/>');
    s.push('<circle cx="164" cy="256" r="3.6" fill="' + ORANGE + '"/><circle cx="164" cy="256" r="7" fill="' + ORANGE + '" opacity=".2"/>');
    s.push('<text x="252" y="259" text-anchor="end" font-family="' + MONO + '" font-size="7.5" letter-spacing="1.2" fill="#aab0bd">' + (gallons ? 'WH-' + gallons : 'WATER HEATER') + '</text>');
    s.push('</svg>');
    return s.join('');
  }

  function oven(u) {
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 340" role="img" aria-label="Skyflame 60 litre built-in oven">');
    s.push(defs(u));
    s.push('<ellipse cx="210" cy="316" rx="150" ry="16" fill="url(#' + u + '-ember)" opacity=".2"/>');
    s.push(shadow(210, 314, 148, 9));

    // Outer bezel
    s.push('<rect x="62" y="32" width="296" height="274" rx="12" fill="url(#' + u + '-steel)" stroke="' + STEEL_LINE + '" stroke-width="1.4"/>');
    s.push('<rect x="70" y="40" width="280" height="258" rx="8" fill="none" stroke="#ffffff" stroke-width="1" opacity=".45"/>');

    // Control strip
    s.push('<rect x="76" y="46" width="268" height="54" rx="6" fill="url(#' + u + '-dark)" stroke="#3d4252" stroke-width="1"/>');
    s.push('<rect x="168" y="54" width="84" height="38" rx="4" fill="#07080d" stroke="#4b5062" stroke-width="1"/>');
    s.push('<text x="210" y="72" text-anchor="middle" font-family="' + MONO + '" font-size="13" font-weight="500" letter-spacing="1.6" fill="#ff8a45">60 L</text>');
    s.push('<text x="210" y="84" text-anchor="middle" font-family="' + MONO + '" font-size="6.4" letter-spacing="1.3" fill="#c8cbd4">CONVECTION</text>');
    s.push('<circle cx="160" cy="73" r="2" fill="' + ORANGE + '"/><circle cx="260" cy="73" r="2" fill="#f4f0e8" opacity=".7"/>');
    [104, 134, 286, 316].forEach(function (x, i) {
      s.push(knob(x, 73, 10.5, u, { dark: true, angle: [35, -40, 20, -55][i] }));
    });

    // Door
    s.push('<rect x="76" y="108" width="268" height="186" rx="8" fill="url(#' + u + '-steelV)" stroke="#858d99" stroke-width="1.2"/>');
    s.push('<rect x="76" y="108" width="268" height="186" rx="8" fill="#ffffff" opacity=".1"/>');

    // Handle
    s.push('<rect x="108" y="112" width="9" height="15" rx="3" fill="#6e7682"/>');
    s.push('<rect x="303" y="112" width="9" height="15" rx="3" fill="#6e7682"/>');
    s.push('<rect x="102" y="115" width="216" height="10" rx="5" fill="url(#' + u + '-bar)" stroke="#6f7784" stroke-width="1"/>');

    // Glass
    s.push('<rect x="100" y="146" width="220" height="120" rx="6" fill="url(#' + u + '-oven)" stroke="#171924" stroke-width="5"/>');
    s.push('<ellipse cx="210" cy="222" rx="76" ry="24" fill="#ffd38a" opacity=".3"/>');
    s.push('<path d="M114 190 H306 M114 224 H306" stroke="#2d1a14" stroke-width="2.4" opacity=".55"/>');
    s.push('<rect x="138" y="218" width="144" height="7" rx="3" fill="#2d1a14" opacity=".55"/>');
    s.push('<rect x="164" y="203" width="92" height="15" rx="6" fill="#3a1f16" opacity=".45"/>');
    s.push('<path d="M108 146 H142 L118 266 H100 Z" fill="#ffffff" opacity=".075"/>');
    s.push('<path d="M286 146 H304 L284 266 H264 Z" fill="#ffffff" opacity=".05"/>');

    // Bottom badge
    s.push('<text x="210" y="286" text-anchor="middle" font-family="' + SANS + '" font-size="8.5" font-weight="800" letter-spacing="2.4" fill="#5f6773">SKYFLAME</text>');
    s.push('</svg>');
    return s.join('');
  }

  function stove(u) {
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 320" role="img" aria-label="Skyflame three burner gas stove">');
    s.push(defs(u));
    s.push('<ellipse cx="210" cy="288" rx="160" ry="18" fill="url(#' + u + '-ember)" opacity=".24"/>');
    s.push(shadow(210, 286, 152, 10));

    // Glass top
    s.push('<path d="M78 80 Q70 80 72 93 L88 222 Q90 236 104 236 H316 Q330 236 332 222 L348 93 Q350 80 342 80 Z" fill="url(#' + u + '-glass)" stroke="#3c4150" stroke-width="1.6"/>');
    s.push('<path d="M80 82 Q74 82 76 94 L92 220 Q94 232 105 232 H316 Q327 232 328 220 L344 94 Q346 82 340 82 Z" fill="none" stroke="#ffffff" stroke-width="1" opacity=".14"/>');

    // Reflection on glass
    s.push('<path d="M92 84 H150 L112 232 H94 Z" fill="#ffffff" opacity=".055"/>');
    s.push('<path d="M176 84 H200 L164 232 H144 Z" fill="#ffffff" opacity=".04"/>');

    function burner(cx, cy, rx, ry, lit, i) {
      var g = '<g>';
      g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="#08090e" stroke="#4e5464" stroke-width="2"/>';
      if (lit) {
        g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.78) + '" ry="' + (ry * 0.78) + '" fill="#ff8a35" opacity=".22"/>';
        g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.68) + '" ry="' + (ry * 0.68) + '" fill="none" stroke="' + ORANGE + '" stroke-width="3"/>';
        g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.42) + '" ry="' + (ry * 0.42) + '" fill="none" stroke="#ffb24d" stroke-width="1.6" opacity=".9"/>';
      } else {
        g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.58) + '" ry="' + (ry * 0.58) + '" fill="#232635" stroke="#5c6273" stroke-width="1.4"/>';
      }
      g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.24) + '" ry="' + (ry * 0.26) + '" fill="#0b0c12"/>';
      // grate arms
      g += '<g stroke="#858c99" stroke-width="4" stroke-linecap="round">';
      g += '<line x1="' + (cx - rx - 6) + '" y1="' + cy + '" x2="' + (cx + rx + 6) + '" y2="' + cy + '"/>';
      g += '<line x1="' + (cx - rx * 0.62) + '" y1="' + (cy - ry * 1.25) + '" x2="' + (cx + rx * 0.62) + '" y2="' + (cy + ry * 1.25) + '"/>';
      g += '<line x1="' + (cx + rx * 0.62) + '" y1="' + (cy - ry * 1.25) + '" x2="' + (cx - rx * 0.62) + '" y2="' + (cy + ry * 1.25) + '"/>';
      g += '</g></g>';
      return g;
    }

    s.push(burner(210, 128, 30, 11, false, 0));
    s.push(burner(132, 188, 36, 13.5, true, 1));
    s.push(burner(288, 188, 36, 13.5, false, 2));

    // Front fascia
    s.push('<rect x="90" y="236" width="240" height="31" rx="6" fill="url(#' + u + '-steelV)" stroke="' + STEEL_LINE + '" stroke-width="1.2"/>');
    s.push('<text x="108" y="255" font-family="' + SANS + '" font-size="8.5" font-weight="800" letter-spacing="2" fill="#4f5764">SKYFLAME</text>');
    [164, 210, 256].forEach(function (x, i) {
      s.push(knob(x, 251.5, 8, u, { dark: true, angle: [35, -30, 50][i] }));
    });
    s.push('<rect x="102" y="267" width="216" height="9" rx="4.5" fill="#242735"/>');
    s.push('</svg>');
    return s.join('');
  }

  function hob(u) {
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 320" role="img" aria-label="Skyflame three burner glass hob">');
    s.push(defs(u));
    s.push(shadow(210, 282, 176, 10));

    // Countertop slab
    s.push('<rect x="26" y="52" width="368" height="220" rx="12" fill="url(#' + u + '-counter)" stroke="#c6bca8" stroke-width="1.4"/>');
    s.push('<rect x="34" y="60" width="352" height="204" rx="8" fill="none" stroke="#ffffff" stroke-width="1.2" opacity=".35"/>');
    // subtle stone flecks
    s.push('<g fill="#b9ae99" opacity=".45"><circle cx="58" cy="90" r="1.4"/><circle cx="76" cy="232" r="1.2"/><circle cx="352" cy="104" r="1.5"/><circle cx="338" cy="244" r="1.2"/><circle cx="370" cy="210" r="1"/><circle cx="48" cy="170" r="1"/></g>');

    // Glass hob
    s.push('<rect x="64" y="80" width="292" height="156" rx="15" fill="url(#' + u + '-glass)" stroke="#3a3f4e" stroke-width="2"/>');
    s.push('<rect x="68" y="84" width="284" height="148" rx="12" fill="none" stroke="#ffffff" stroke-width="1" opacity=".16"/>');
    s.push('<path d="M94 86 H152 L112 230 H78 Z" fill="#ffffff" opacity=".055"/>');
    s.push('<path d="M178 86 H198 L164 230 H140 Z" fill="#ffffff" opacity=".035"/>');

    s.push('<text x="88" y="106" font-family="' + SANS + '" font-size="8.5" font-weight="800" letter-spacing="2" fill="#d7dae2">SKYFLAME</text>');
    s.push('<text x="332" y="106" text-anchor="end" font-family="' + MONO + '" font-size="7.5" letter-spacing="1.2" fill="#8e95a4">3 ZONE</text>');

    function zone(cx, cy, rx, ry, lit) {
      var g = '<g>';
      g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="none" stroke="#555b6c" stroke-width="2.2"/>';
      g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.72) + '" ry="' + (ry * 0.72) + '" fill="none" stroke="#3b4050" stroke-width="1.4"/>';
      if (lit) {
        g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.78) + '" ry="' + (ry * 0.78) + '" fill="#f25a24" opacity=".25"/>';
        g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx * 0.9) + '" ry="' + (ry * 0.9) + '" fill="none" stroke="' + ORANGE + '" stroke-width="2.2" opacity=".9"/>';
      } else {
        g += '<circle cx="' + (cx - rx * 0.35) + '" cy="' + (cy - ry * 0.35) + '" r="2" fill="#6b7282"/>';
        g += '<circle cx="' + (cx + rx * 0.35) + '" cy="' + (cy + ry * 0.35) + '" r="2" fill="#6b7282"/>';
      }
      g += '<circle cx="' + cx + '" cy="' + cy + '" r="3.5" fill="#0a0b11" stroke="#555b6c" stroke-width="1.2"/>';
      g += '</g>';
      return g;
    }

    s.push(zone(146, 172, 44, 31, true));
    s.push(zone(278, 126, 30, 19, false));
    s.push(zone(278, 192, 26, 17, false));

    // Knobs on the glass edge
    [220, 252, 284].forEach(function (x, i) {
      s.push(knob(x, 222, 6.2, u, { dark: true, angle: [40, -35, 60][i] }));
    });

    // Enamel pot on the lit zone
    s.push('<ellipse cx="146" cy="176" rx="50" ry="12" fill="#000000" opacity=".35"/>');
    s.push('<path d="M110 136 H182 L178 172 Q177 180 168 180 H124 Q115 180 114 172 Z" fill="url(#' + u + '-orange)" stroke="#b8350d" stroke-width="1.4"/>');
    s.push('<rect x="98" y="140" width="14" height="7" rx="3.5" fill="#c93a10"/><rect x="180" y="140" width="14" height="7" rx="3.5" fill="#c93a10"/>');
    s.push('<ellipse cx="146" cy="136" rx="36" ry="9" fill="#ff9552" stroke="#b8350d" stroke-width="1.4"/>');
    s.push('<ellipse cx="146" cy="135" rx="27" ry="5.8" fill="#ffa766" opacity=".65"/>');
    s.push('<circle cx="146" cy="128" r="5" fill="' + INK + '"/><circle cx="145" cy="127" r="1.5" fill="#f4f0e8" opacity=".7"/>');
    s.push('<g fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".5">');
    s.push('<path d="M158 116 C152 108 164 102 158 94"/><path d="M172 118 C166 110 178 104 172 96"/>');
    s.push('</g>');

    s.push('</svg>');
    return s.join('');
  }

  function custom(u) {
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 320" role="img" aria-label="Custom appliance blueprint">');
    s.push('<defs>' +
      '<pattern id="' + u + '-grid" width="20" height="20" patternUnits="userSpaceOnUse">' +
        '<path d="M20 0 H0 V20" fill="none" stroke="' + INDIGO + '" stroke-width=".7" opacity=".22"/>' +
      '</pattern>' +
      '<linearGradient id="' + u + '-fade" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#f25a24" stop-opacity=".14"/><stop offset="1" stop-color="#f25a24" stop-opacity="0"/>' +
      '</linearGradient>' +
    '</defs>');
    s.push('<rect x="34" y="24" width="352" height="272" rx="6" fill="url(#' + u + '-grid)" opacity=".75"/>');
    s.push('<rect x="34" y="24" width="352" height="272" rx="6" fill="url(#' + u + '-fade)"/>');
    s.push('<rect x="34" y="24" width="352" height="272" rx="6" fill="none" stroke="' + INDIGO + '" stroke-width="1" opacity=".25"/>');

    // ghost range outline
    s.push('<g fill="none" stroke="' + INDIGO + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">');
    s.push('<rect x="142" y="94" width="148" height="158" rx="6"/>');
    s.push('<rect x="156" y="68" width="120" height="26" rx="4"/>');
    s.push('<circle cx="176" cy="112" r="12"/><circle cx="256" cy="112" r="12"/><circle cx="184" cy="134" r="15"/><circle cx="248" cy="134" r="15"/>');
    s.push('<rect x="156" y="168" width="120" height="66" rx="3"/>');
    s.push('<line x1="174" y1="158" x2="258" y2="158"/>');
    s.push('</g>');
    s.push('<g fill="none" stroke="' + ORANGE + '" stroke-width="2.2" stroke-linecap="round">');
    s.push('<line x1="170" y1="190" x2="262" y2="190"/><line x1="170" y1="210" x2="262" y2="210"/>');
    s.push('</g>');
    s.push('<text x="216" y="240" text-anchor="middle" font-family="' + MONO + '" font-size="7.5" letter-spacing="1.5" fill="' + INDIGO + '">YOUR SPEC</text>');

    // Dimension lines
    s.push('<g fill="none" stroke="' + ORANGE + '" stroke-width="1.5" stroke-linecap="round">');
    s.push('<path d="M142 278 H290" stroke-dasharray="3 5"/><path d="M142 270 V286 M290 270 V286"/>');
    s.push('<path d="M114 68 V206" stroke-dasharray="3 5"/><path d="M106 68 H122 M106 206 H122"/>');
    s.push('</g>');
    s.push('<path d="M142 278 l7 -4 v8 Z M290 278 l-7 -4 v8 Z" fill="' + ORANGE + '"/>');
    s.push('<path d="M114 68 l-4 7 h8 Z M114 206 l-4 -7 h8 Z" fill="' + ORANGE + '"/>');
    s.push('<rect x="184" y="270" width="64" height="16" rx="3" fill="#f4f0e8"/>');
    s.push('<text x="216" y="281.5" text-anchor="middle" font-family="' + MONO + '" font-size="8" letter-spacing="1.1" fill="' + ORANGE + '">ANY SIZE</text>');
    s.push('<rect x="76" y="124" width="60" height="16" rx="3" fill="#f4f0e8"/>');
    s.push('<text x="106" y="135.5" text-anchor="middle" font-family="' + MONO + '" font-size="8" letter-spacing="1.1" fill="' + ORANGE + '">BUILT TO FIT</text>');

    // Compass seal
    s.push('<g transform="translate(330 242)">');
    s.push('<circle r="32" fill="#f4f0e8" fill-opacity=".7" stroke="' + INDIGO + '" stroke-width="1.2"/>');
    s.push('<circle r="25" fill="none" stroke="' + INDIGO + '" stroke-width="1" stroke-dasharray="2 4"/>');
    s.push(flame(0, -4, 0.95, ORANGE));
    s.push('<text x="0" y="20" text-anchor="middle" font-family="' + MONO + '" font-size="6.5" letter-spacing="1.2" fill="' + INDIGO + '">MADE TO BRIEF</text>');
    s.push('</g>');
    s.push('</svg>');
    return s.join('');
  }

  function render(kind, opts) {
    var u = uid();
    switch (kind) {
      case 'range-600': return range(u, true);
      case 'range-900': return range(u, false);
      case 'heater-10': return heater(u, 10);
      case 'heater-15': return heater(u, 15);
      case 'heater': return heater(u, null);
      case 'oven-60': return oven(u);
      case 'stove-3': return stove(u);
      case 'hob-3': return hob(u);
      case 'custom': return custom(u);
      default: return oven(u);
    }
  }

  function forCategory(category) {
    var map = {
      'cooking-range': 'range-900',
      'water-heater': 'heater',
      'built-in-oven': 'oven-60',
      'gas-stove': 'stove-3',
      'hob': 'hob-3',
      'custom': 'custom'
    };
    return map[category] || 'oven-60';
  }

  var ART_OPTIONS = [
    { id: 'range-900', label: 'Cooking range — 900mm / 4 burner' },
    { id: 'range-600', label: 'Cooking range — 600mm / 3 burner' },
    { id: 'heater-10', label: 'Water heater — 10 gallon' },
    { id: 'heater-15', label: 'Water heater — 15 gallon' },
    { id: 'heater', label: 'Water heater — classic' },
    { id: 'oven-60', label: 'Built-in oven — 60L' },
    { id: 'stove-3', label: 'Gas stove — 3 burner' },
    { id: 'hob-3', label: 'Hob — 3 burner' },
    { id: 'custom', label: 'Custom order — blueprint' }
  ];

  window.SF_ART = { render: render, forCategory: forCategory, options: ART_OPTIONS };
})();
