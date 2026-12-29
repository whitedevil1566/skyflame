/**
 * SKYFLAME — Storefront configuration and seed catalog.
 * Everything here is a fallback. Live catalogue, orders and settings live in
 * browser localStorage and are managed from the private admin panel.
 */
(function () {
  'use strict';

  window.SKYFLAME_CONFIG = Object.freeze({
    brand: 'Skyflame',
    legalName: 'Asiagas & Electrical Appliances',
    trademark: 'Regd. Trade Mark No. 61725',
    currency: 'PKR',
    symbol: 'Rs.',
    storagePrefix: 'skyflame.v2.',
    categories: [
      { id: 'cooking-range', name: 'Cooking Ranges', short: 'Ranges', blurb: 'Freestanding ranges for everyday family cooking.' },
      { id: 'water-heater', name: 'Water Heaters', short: 'Water Heaters', blurb: 'Fast-heating storage heaters in two practical sizes.' },
      { id: 'built-in-oven', name: 'Built-in Ovens', short: 'Built-in Ovens', blurb: 'Clean-lined ovens that sit flush in your cabinetry.' },
      { id: 'gas-stove', name: 'Gas Stoves', short: 'Gas Stoves', blurb: 'Toughened-glass tabletop cooking, ready out of the box.' },
      { id: 'hob', name: 'Hobs', short: 'Hobs', blurb: 'Sleek glass hobs for a modern, seamless counter.' },
      { id: 'custom', name: 'Custom Orders', short: 'Custom', blurb: 'Made-to-brief appliances for projects and bulk orders.' }
    ],
    defaultSettings: {
      announcement: 'Nationwide delivery across Pakistan · Order directly on WhatsApp',
      whatsapp: '923278467464',
      phoneDisplay: '0327 8467464',
      email: 'info@skyflame.com',
      location: 'Pakistan',
      replyNote: 'Message us on WhatsApp — we reply during business hours.',
      heroProductId: 'sf-900',
      heroLabel: 'The house special',
      heroSlides: []
    }
  });

  window.SKYFLAME_DEFAULT_PRODUCTS = Object.freeze([
    {
      id: 'sf-600',
      model: 'SF-600',
      name: 'SF-600 Cooking Range',
      category: 'cooking-range',
      tagline: 'A compact range with a full-size appetite for daily cooking.',
      description: 'The SF-600 brings a three-burner gas stove, a grill-equipped oven and a stainless steel body into a footprint made for compact kitchens. Built for everyday Pakistani cooking, with a one-year warranty behind it.',
      price: 45000,
      quoteOnly: false,
      stock: 7,
      art: 'range-600',
      badge: '',
      warranty: '1 year',
      features: ['3 Burner Gas Stove', 'Oven with Grill', 'Stainless Steel Body', '1 Year Warranty'],
      specs: [
        { label: 'Burners', value: '3 gas burners' },
        { label: 'Oven', value: 'Oven with grill' },
        { label: 'Body', value: 'Stainless steel' },
        { label: 'Warranty', value: '1 year' }
      ],
      featured: false,
      active: true,
      createdAt: '2026-01-04T09:00:00.000Z'
    },
    {
      id: 'sf-900',
      model: 'SF-900',
      name: 'SF-900 Cooking Range',
      category: 'cooking-range',
      tagline: 'Five burners, a large oven and auto-ignition — the workhorse of the range.',
      description: 'The SF-900 is our full-size cooking range, made for households that cook in volume and rarely leave the kitchen cold. Five burners, a large oven and auto-ignition give you room to cook several dishes at once, backed by a two-year warranty.',
      price: 65000,
      quoteOnly: false,
      stock: 5,
      art: 'range-900',
      badge: 'Best seller',
      warranty: '2 years',
      features: ['5 Burner Gas Stove', 'Large Oven', 'Auto Ignition', '2 Year Warranty'],
      specs: [
        { label: 'Burners', value: '5 gas burners' },
        { label: 'Oven', value: 'Large capacity' },
        { label: 'Ignition', value: 'Auto-ignition' },
        { label: 'Warranty', value: '2 years' }
      ],
      featured: true,
      active: true,
      createdAt: '2026-01-03T09:00:00.000Z'
    },
    {
      id: 'wh-10',
      model: 'WH-10',
      name: '10 Gallon Water Heater',
      category: 'water-heater',
      tagline: 'Fast hot water in a compact tank for smaller households.',
      description: 'A practical ten-gallon storage water heater with fast heating and simple temperature control. Sized for smaller families, bathrooms or kitchen use.',
      price: 52000,
      quoteOnly: false,
      stock: 14,
      art: 'heater-10',
      badge: '',
      warranty: '1 year',
      features: ['10 Gallon Capacity', 'Fast Heating', 'Temperature Control', '1 Year Warranty'],
      specs: [
        { label: 'Capacity', value: '10 gallons' },
        { label: 'Heating', value: 'Fast-heating element' },
        { label: 'Control', value: 'Adjustable temperature' },
        { label: 'Warranty', value: '1 year' }
      ],
      featured: false,
      active: true,
      createdAt: '2026-01-02T09:00:00.000Z'
    },
    {
      id: 'wh-15',
      model: 'WH-15',
      name: '15 Gallon Water Heater',
      category: 'water-heater',
      tagline: 'More hot water on tap for larger families.',
      description: 'The fifteen-gallon version of our fast-heating water heater. More reserve for busy mornings, with the same straightforward temperature control and a two-year warranty.',
      price: 16000,
      quoteOnly: false,
      stock: 9,
      art: 'heater-15',
      badge: '',
      warranty: '2 years',
      features: ['15 Gallon Capacity', 'Fast Heating', 'Temperature Control', '2 Year Warranty'],
      specs: [
        { label: 'Capacity', value: '15 gallons' },
        { label: 'Heating', value: 'Fast-heating element' },
        { label: 'Control', value: 'Adjustable temperature' },
        { label: 'Warranty', value: '2 years' }
      ],
      featured: true,
      active: true,
      createdAt: '2026-01-02T08:00:00.000Z'
    },
    {
      id: 'bo-60',
      model: 'BO-60',
      name: '60L Built-in Oven',
      category: 'built-in-oven',
      tagline: 'A flush-fit oven with convection heating and digital control.',
      description: 'A modern 60-litre built-in oven designed to sit cleanly within your kitchen cabinetry. Convection heating circulates air for even baking, while digital controls keep temperatures precise. Covered by a three-year warranty.',
      price: 28000,
      quoteOnly: false,
      stock: 4,
      art: 'oven-60',
      badge: '',
      warranty: '3 years',
      features: ['60 Liter Capacity', 'Convection Heating', 'Digital Control', '3 Year Warranty'],
      specs: [
        { label: 'Capacity', value: '60 litres' },
        { label: 'Heating', value: 'Convection' },
        { label: 'Controls', value: 'Digital' },
        { label: 'Warranty', value: '3 years' }
      ],
      featured: true,
      active: true,
      createdAt: '2026-01-01T09:00:00.000Z'
    },
    {
      id: 'gs-3',
      model: 'GS-3',
      name: '3 Burner Gas Stove',
      category: 'gas-stove',
      tagline: 'Three high-efficiency burners on a toughened-glass top.',
      description: 'A tabletop three-burner gas stove with auto-ignition and a toughened glass surface that wipes clean after the day is done. The straightforward choice for daily cooking, with a six-month warranty.',
      price: 8500,
      quoteOnly: false,
      stock: 21,
      art: 'stove-3',
      badge: '',
      warranty: '6 months',
      features: ['3 High-Efficiency Burners', 'Auto Ignition', 'Toughened Glass', '6 Month Warranty'],
      specs: [
        { label: 'Burners', value: '3 high-efficiency burners' },
        { label: 'Ignition', value: 'Auto-ignition' },
        { label: 'Surface', value: 'Toughened glass' },
        { label: 'Warranty', value: '6 months' }
      ],
      featured: false,
      active: true,
      createdAt: '2025-12-28T09:00:00.000Z'
    },
    {
      id: 'hob-3',
      model: 'HOB-3',
      name: '3 Burner Hob',
      category: 'hob',
      tagline: 'Sleek glass cooking for a modern, seamless counter.',
      description: 'A three-burner glass hob with auto-ignition, made to drop into a modern countertop for a clean, built-in look. Easy to clean and covered by our one-year warranty.',
      price: 14000,
      quoteOnly: false,
      stock: 11,
      art: 'hob-3',
      badge: 'New',
      warranty: '1 year',
      features: ['3 Burner Glass Hob', 'Auto Ignition', 'Easy to Clean', '1 Year Warranty'],
      specs: [
        { label: 'Burners', value: '3 burners' },
        { label: 'Surface', value: 'Glass' },
        { label: 'Ignition', value: 'Auto-ignition' },
        { label: 'Warranty', value: '1 year' }
      ],
      featured: true,
      active: true,
      createdAt: '2025-12-20T09:00:00.000Z'
    },
    {
      id: 'custom',
      model: 'MTO',
      name: 'Custom Appliance Order',
      category: 'custom',
      tagline: 'A size, layout or finish that is not off the shelf — built to your brief.',
      description: 'Need a different size, a bulk run for a project, or a finish you do not see here? Tell us what you need and our team will confirm feasibility, pricing and lead time on WhatsApp.',
      price: null,
      quoteOnly: true,
      stock: null,
      art: 'custom',
      badge: 'Made to order',
      warranty: '',
      features: ['Custom Size & Design', 'Bulk Order Discount', 'Direct Factory Delivery', 'Technical Support'],
      specs: [
        { label: 'Pricing', value: 'Tailored quote' },
        { label: 'Lead time', value: 'Confirmed on WhatsApp' },
        { label: 'Support', value: 'Technical guidance included' }
      ],
      featured: false,
      active: true,
      createdAt: '2025-12-18T09:00:00.000Z'
    }
  ]);
})();
