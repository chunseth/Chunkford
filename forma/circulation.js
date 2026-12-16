// Front view in anatomy coordinates. Negative X is the person's right.
// Each state describes blood LEAVING that stop. The final segment returns to 0.
// The bends are drawing guides, not additional physiological stages.
export const waypoints = [
  {
    label: "Body tissues",
    position: [0, -2.02, 0.72],
    oxygen: "low",
    explanation:
      "In tiny vessels called capillaries, oxygen leaves the blood and enters nearby cells.",
    bends: [
      [-0.23, -1.97, 0.74],
      [-0.27, -1.67, 0.7],
    ],
  },
  {
    label: "Venae cavae",
    position: [-0.2, -1.05, 0.63],
    oxygen: "low",
    explanation:
      "Two large veins bring blood back to the heart from the upper and lower body.",
    bends: [
      [-0.18, -0.48, 0.64],
      [-0.19, -0.07, 0.74],
    ],
  },
  {
    label: "Right atrium",
    position: [-0.16, 0.12, 0.82],
    oxygen: "low",
    explanation:
      "The upper right chamber passes blood through a valve into the chamber below.",
    bends: [[-0.085, 0.015, 0.86]],
  },
  {
    label: "Right ventricle",
    position: [0.09, -0.13, 0.88],
    oxygen: "low",
    explanation:
      "The lower right chamber squeezes to send blood toward the lungs.",
    bends: [
      [0.16, 0.02, 0.92],
      [0.24, 0.25, 0.92],
    ],
  },
  {
    label: "Pulmonary arteries",
    position: [0.24, 0.53, 0.83],
    oxygen: "low",
    explanation: "These arteries carry blood away from the heart to the lungs.",
    bends: [
      [0.02, 0.62, 0.68],
      [-0.48, 0.56, 0.54],
      [-0.78, 0.68, 0.51],
      [-0.97, 0.58, 0.51],
    ],
  },
  {
    label: "Lung capillaries",
    position: [-0.96, 0.39, 0.58],
    oxygen: "high",
    explanation:
      "Oxygen moves from tiny air sacs in the lungs into the blood, where red blood cells pick it up.",
    bends: [
      [-0.82, 0.21, 0.61],
      [-0.64, 0.26, 0.73],
    ],
  },
  {
    label: "Pulmonary veins",
    position: [-0.43, 0.3, 0.76],
    oxygen: "high",
    explanation:
      "These veins bring oxygen-rich blood from the lungs back to the heart.",
    bends: [
      [-0.21, 0.33, 0.83],
      [0.03, 0.31, 0.83],
    ],
  },
  {
    label: "Left atrium",
    position: [0.29, 0.22, 0.79],
    oxygen: "high",
    explanation:
      "The upper left chamber passes blood through a valve into the left ventricle.",
    bends: [[0.39, 0.09, 0.83]],
  },
  {
    label: "Left ventricle",
    position: [0.49, -0.18, 0.8],
    oxygen: "high",
    explanation:
      "The lower left chamber squeezes to pump oxygen-rich blood into the aorta.",
    bends: [
      [0.54, 0.04, 0.85],
      [0.45, 0.43, 0.85],
      [0.28, 0.71, 0.74],
    ],
  },
  {
    label: "Aorta",
    position: [0.135, 0.82, 0.63],
    oxygen: "high",
    explanation:
      "The body's largest artery branches into smaller vessels that supply tissues with oxygen.",
    bends: [
      [0.38, 0.88, 0.43],
      [0.68, 0.62, 0.42],
      [0.72, 0.12, 0.37],
      [0.45, -0.56, 0.55],
      [0.2, -1.18, 0.66],
      [0.25, -1.89, 0.74],
    ],
  },
];

export const lungIndex = waypoints.findIndex(
  (point) => point.label === "Lung capillaries",
);
