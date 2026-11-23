export const SITE = {
  name: "Oline Industries",
  tagline: "Nigeria's eyes in the sky.",
  description:
    "AI that reads satellite images to stop oil theft and spot threats before they strike. Built in Nigeria, for the Niger Delta.",
  email: "hello@olineindustries.ng",
  locations: "Lagos / Abuja",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;

export const NAV_LINKS = [
  { href: "/solutions/oil", label: "Oil & pipeline" },
  { href: "/solutions/security", label: "Security" },
  { href: "/responsible-use", label: "Responsible use" },
  { href: "/about", label: "About" },
] as const;

export const FOOTER_LINKS = [
  { href: "/solutions/oil", label: "Oil & pipeline" },
  { href: "/solutions/security", label: "Security" },
  { href: "/responsible-use", label: "Responsible use" },
  { href: "/about", label: "About" },
  { href: "/login", label: "Log in" },
  { href: "/demo", label: "Request a demo" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;

export const THREATS = [
  "Illegal refineries",
  "Pipeline taps",
  "Oil spills",
  "Vessel clusters",
  "Night fires",
  "Forest clearing",
] as const;

export const USE_CASES = [
  {
    index: "01 / 04",
    title: "Pipeline & refinery monitoring",
    discipline: "Available now",
    detail: "Corridors and zones",
    href: "/solutions/oil",
    image: "/media/refinery-night.jpg",
    alt: "Night satellite view of an illegal refinery clearing",
    label: "Read the brief ↗",
  },
  {
    index: "02 / 04",
    title: "Oil spill detection",
    discipline: "Available now",
    detail: "Slicks and staining",
    href: "/solutions/oil",
    image: "/media/slick.jpg",
    alt: "Iridescent oil slick spreading across dark Delta water",
    label: "Read the brief ↗",
  },
  {
    index: "03 / 04",
    title: "Illegal fishing",
    discipline: "Coming soon",
    detail: "Inshore and creek fleets",
    href: "/solutions/oil",
    image: "/media/vessels.jpg",
    alt: "Cluster of vessels anchored in a Delta creek",
    label: "Read the brief ↗",
  },
  {
    index: "04 / 04",
    title: "Forest & border security",
    discipline: "Coming soon",
    detail: "Clearings and movement",
    href: "/solutions/security",
    image: "/media/delta-after.jpg",
    alt: "Cleared and stained wetland seen from orbit",
    label: "Join the waitlist ↗",
  },
] as const;

export const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Collect",
    body: "Optical and radar imagery over your corridor on every available pass — no aircraft, no permission from the weather.",
    image: "/media/corridor.webp",
    alt: "Pipeline corridor cut through mangrove forest",
  },
  {
    step: "02",
    title: "Compare",
    body: "Each capture is registered against a cloud-free baseline and differenced, so change stands out from season and tide.",
    image: "/media/delta-before.jpg",
    alt: "Pristine Delta wetland baseline",
  },
  {
    step: "03",
    title: "Detect",
    body: "Models flag new refineries, taps, slicks, vessel clusters and night fires, and score how confident they are.",
    image: "/media/refinery-night.jpg",
    alt: "Refinery tanks and smoke at night",
  },
  {
    step: "04",
    title: "Alert",
    body: "An Oline analyst reviews every flag, writes the summary, then releases it to the people who need it.",
    image: "/media/slick.jpg",
    alt: "Oil slick on dark water",
  },
  {
    step: "05",
    title: "Verify",
    body: "Field crews confirm on the ground with a note, a photo and GPS — closing the loop on every alert.",
    image: "/media/vessels.jpg",
    alt: "Vessels anchored near mangroves",
  },
] as const;

export const PLANS = [
  {
    index: "01 / Pilot",
    name: "Corridor Pilot",
    price: "₦2.4M / 90 days",
    features: [
      "Up to 200 km monitored",
      "Weekly imagery passes",
      "Released alerts on map",
      "One field team",
      "Email and SMS",
    ],
    dark: false,
  },
  {
    index: "02 / Standard",
    name: "Standard",
    price: "From ₦9.6M / year",
    features: [
      "Up to 1,500 km monitored",
      "Twice-weekly passes",
      "Weekly PDF reporting",
      "Five seats and roles",
      "WhatsApp and webhooks",
    ],
    dark: false,
  },
  {
    index: "03 / Enterprise",
    name: "Enterprise",
    price: "Custom",
    features: [
      "Nationwide coverage",
      "Dedicated analyst",
      "Custom alert rules",
      "Field training",
      "Priority escalation",
    ],
    dark: true,
  },
] as const;

export const COVERAGE = [
  {
    year: "2026",
    name: "Trans-Niger corridor",
    meta: "Rivers · pipeline corridor · 214 km",
    image: "/media/corridor.webp",
    alt: "Trans-Niger pipeline corridor",
  },
  {
    year: "2026",
    name: "Nembe Creek",
    meta: "Bayelsa · pipeline corridor · 96 km",
    image: "/media/slick.jpg",
    alt: "Nembe Creek oil slick",
  },
  {
    year: "2025",
    name: "Escravos",
    meta: "Delta · facility zone · 43 km²",
    image: "/media/refinery-night.jpg",
    alt: "Escravos facility zone at night",
  },
  {
    year: "2025",
    name: "Ohaji-Egbema",
    meta: "Imo · zone · 61 km²",
    image: "/media/vessels.jpg",
    alt: "Vessels in a forest area zone",
  },
] as const;

export const PROBLEM_STATS = [
  {
    count: "6.85",
    prefix: "$",
    suffix: "B",
    headline: "Lost to crude oil theft in the first eight months of 2025",
    source: "Source: Niger Delta Roundtable via AllAfrica, Mar 2026",
  },
  {
    count: "580",
    prefix: "",
    suffix: "+",
    headline: "Nigerian Navy anti-theft operations recorded in one quarter of 2026",
    source: "Source: ThisDay, Jul 2026",
  },
  {
    count: "450",
    prefix: "$",
    suffix: "M",
    headline: "Lost to illegal fishing in Nigerian waters every year",
    source: "Source: industry estimates, 2025",
  },
  {
    count: "90",
    prefix: "",
    suffix: "",
    headline: "Days of cloud-free imagery behind every new alert we release",
    source: "Oline baseline window, typical for a monitored corridor",
  },
] as const;

export const JOURNAL = [
  {
    label: "Read /",
    title: "What a pipeline tap looks like from 500 km up",
    category: "01 / Fieldcraft",
    year: "2026",
    href: "/solutions/oil",
    image: "/media/corridor.webp",
    alt: "Pipeline corridor from orbit",
  },
  {
    label: "Orbit /",
    title: "Optical or radar: choosing the right eye for the Delta",
    category: "02 / Method",
    year: "2026",
    href: "/solutions/oil",
    image: "/media/slick.jpg",
    alt: "Oil slick seen from orbit",
  },
  {
    label: "Field /",
    title: "Why every alert gets a human before it gets a phone",
    category: "03 / Process",
    year: "2025",
    href: "/responsible-use",
    image: "/media/vessels.jpg",
    alt: "Field verification vessels",
  },
  {
    label: "Policy /",
    title: "Responsible use of satellite intelligence in the Niger Delta",
    category: "04 / Governance",
    year: "2025",
    href: "/responsible-use",
    image: "/media/refinery-night.jpg",
    alt: "Refinery site at night",
  },
] as const;

export const FAQS = [
  {
    question: "How accurate are the alerts?",
    answer:
      "Confidence is shown on every flag, and nothing reaches your team until an Oline analyst has reviewed the imagery and written the summary. Precision varies by watch area and season, so we publish confirmation rates for your own corridor rather than a headline number.",
  },
  {
    question: "Is this only for oil and gas?",
    answer:
      "Oil theft, spills and vessel activity are live today. Forest clearing and border monitoring are in pilot with a small group of partners, and organisations can join the waitlist for early access.",
  },
  {
    question: "Who sees our watch areas and alert data?",
    answer:
      "Only your organisation and authorised Oline staff, enforced with row-level rules in the database. Imagery and reports are served through short-lived signed links, and every status change is written to an audit log.",
  },
  {
    question: "Do we need our own satellite provider?",
    answer:
      "No. We source imagery from public and commercial providers, handle the processing, and deliver alerts through the web app, email, SMS, WhatsApp or a webhook into your own systems.",
  },
  {
    question: "How quickly can we start?",
    answer:
      "A pilot corridor can usually be live within a week of activation: we define the watch area, load a baseline, agree notification rules and add your field users. Accounts are reviewed before activation.",
  },
  {
    question: "What does it cost?",
    answer:
      "Pilots are priced in naira by monitored kilometres, with plans for larger corridors and enterprise coverage. Request a demo with your corridor length and we will send a written scope.",
  },
] as const;
