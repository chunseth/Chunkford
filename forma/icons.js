const paths = {
  Overview:
    "M10 9 5 8 2 13m12-4 5-1 3 5M8 9l1 6-2 7m9-13-1 6 2 7M9 15h6M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  Circulatory:
    "M20.5 5.8c-2.3-2.6-6.2-2-8.5 1-2.3-3-6.2-3.6-8.5-1C-.7 10.8 6 16.4 12 21c6-4.6 12.7-10.2 8.5-15.2ZM2.5 12H8l2-3 3 6 2-3h6",
  Respiratory:
    "M10.5 2v9l-4 3M13.5 2v9l4 3M9 7C6 5 2 13 2 18c0 3 1 3 4 2l3-1c1-.3 1.5-1 1.5-3v-5M15 7c3-2 7 6 7 11 0 3-1 3-4 2l-3-1c-1-.3-1.5-1-1.5-3v-5",
  Nervous:
    "M12 5C11 1 6 2 6 6 2 6 2 11 3 12c-2 2-1 6 2 6 0 4 6 5 7 1 1 4 7 3 7-1 3 0 4-4 2-6 1-1 1-6-3-6 0-4-5-5-6-1v14M6 6q0 3 3 3m9-3q0 3-3 3M5 18q0-4 3-4m11 4q0-4-3-4",
  Digestive:
    "M9 2v5c0 3 2 4 0 6-2 2-6 0-7 7l4 1c.3-2 1-3 3-2 7 4 14-3 13-9-1-6-6-5-8-3-1 0-1-1-1-5M13 16q4 0 5-4",
  Skeletal: "M5 15 15 5c-1-4 5-5 5-1 4 0 3 6-1 5L9 19c1 4-5 5-5 1-4 0-3-6 1-5Z",
  Muscular:
    "M3 17 6 6l4-3 4 3-2 3-3-1-1 6c2-2 4-2 6-1 3-5 9-3 8 3-1 6-14 6-19 1Zm5-3-1 2m7-3 2 2",
  Urinary:
    "M9 11C14 3 4 1 2 9 0 17 7 20 9 16c1-2-2-3 0-5Zm6 0c-5-8 5-10 7-2 2 8-5 11-7 7-1-2 2-3 0-5ZM8 12q3 0 3 9m5-9q-3 0-3 9",
  Endocrine:
    "M9 8 6 13m9-5 3 5M8 17h8M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0m14 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  Lymphatic: "M12 2q4 3 9 3c0 8-1 13-9 17C4 18 3 13 3 5q5 0 9-3Zm-4 10 3 3 5-6",
  Integumentary: "m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  Reproductive:
    "M10 8Q7 5 3 6t0 6c2 1 3-3 1-3M14 8q3-3 7-2t0 6c-2 1-3-3-1-3M8 9c-1 5 3 5 3 11h2c0-6 4-6 3-11q-4 2-8 0Z",
  Chemistry: "M8 2h8M10 2v7l-7 11q-.5 2 2 2h14q2.5 0 2-2L14 9V2M7 14h10",
  Circuits: "M13 2 4 14h7l-1 8L20 9h-8l1-7Z",
  guide: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14",
  down: "m6 9 6 6 6-6",
  next: "M4 12h16m-6-6 6 6-6 6",
  prev: "M20 12H4m6-6-6 6 6 6",
  close: "m6 6 12 12M6 18 18 6",
  labels: "M3 3h9l10 10-9 9L3 12V3Zm5 4a1 1 0 1 0 0 2 1 1 0 1 0 0-2",
  solo: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6m5-3a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  home: "M3 10a9 9 0 1 1 1 7M3 4v6h6",
  pause: "M8 5v14m8-14v14",
  play: "M6 4v16l13-8Z",
  quiz: "M7 3h10v6a5 5 0 0 1-10 0V3Zm0 2H2q0 7 6 7m9-7h5q0 7-6 7m-4 2v6m-5 1h10",
  check: "m4 12 5 5L20 6",
  rotate: "M7 6a9 5 0 1 1-1 11M2 7v6h6",
  target:
    "M2 12h4m12 0h4M12 2v4m0 12v4M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  trace:
    "M8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9M2 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0m14 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  share: "M8 9H4v12h16V9h-4M12 15V2m-4 4 4-4 4 4",
};
export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === "pause" ? 3 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
