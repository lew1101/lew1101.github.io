export type Point = [number, number];
export type Theme = "light" | "dark";
export type FractalView = {
    family: "quadratic" | "cubic";
    seed: Point;
    morph: number;
    angle: number;
    focus: Point;
};
export type FractalParameters = Omit<FractalView, "family"> & {
    variation: { angle: number; seed: Point };
};

// Each preset has matching first-frame stills in both themes.
export const presets: FractalView[] = [
    {
        family: "quadratic",
        seed: [-0.77, -0.105],
        morph: 0.005,
        angle: 0.25,
        focus: [0.44, 0.18],
    },
    {
        family: "quadratic",
        seed: [0.285, 0.01],
        morph: 0.003,
        angle: -0.36,
        focus: [0.22, 0.32],
    },
    {
        family: "quadratic",
        seed: [-0.70176, -0.3842],
        morph: 0.004,
        angle: 0.49,
        focus: [0.52, 0.2],
    },
    {
        family: "quadratic",
        seed: [-0.835, -0.2321],
        morph: 0.004,
        angle: 0.3,
        focus: [0.49, 0.12],
    },
    {
        family: "quadratic",
        seed: [-0.8, 0.156],
        morph: 0.004,
        angle: -0.57,
        focus: [0.48, -0.2],
    },
    {
        family: "quadratic",
        seed: [-0.74543, 0.11301],
        morph: 0.002,
        angle: 0.12,
        focus: [0.45, -0.24],
    },
    {
        family: "quadratic",
        seed: [-0.4, 0.6],
        morph: 0.006,
        angle: 0.65,
        focus: [0.34, 0.25],
    },
    {
        family: "quadratic",
        seed: [0.355, 0.355],
        morph: 0.025,
        angle: -0.28,
        focus: [0.2, 0.38],
    },
    {
        family: "cubic",
        seed: [0.4397, 0.02307],
        morph: 0.004,
        angle: -0.1,
        focus: [0.32, 0.17],
    },
    {
        family: "cubic",
        seed: [0.49974, 0.08127],
        morph: 0.004,
        angle: 0.48,
        focus: [0.33, -0.25],
    },
    {
        family: "cubic",
        seed: [0.547, 0.29],
        morph: 0.005,
        angle: -0.32,
        focus: [0.37, 0.19],
    },
    {
        family: "cubic",
        seed: [0.51, 0.46],
        morph: 0.005,
        angle: 0.34,
        focus: [0.3, -0.34],
    },
    {
        family: "cubic",
        seed: [0.38, 0.65],
        morph: 0.005,
        angle: -0.56,
        focus: [0.21, 0.36],
    },
    {
        family: "cubic",
        seed: [0.18, 0.752],
        morph: 0.004,
        angle: 0.73,
        focus: [0.44, 0.13],
    },
    {
        family: "cubic",
        seed: [0.07462, 0.77536],
        morph: 0.004,
        angle: 0.54,
        focus: [0.18, -0.36],
    },
    {
        family: "cubic",
        seed: [0.16945, 0.82496],
        morph: 0.003,
        angle: -0.23,
        focus: [0.34, -0.15],
    },
];

export function createFractalParameters(preset: FractalView): FractalParameters {
    const { seed, morph, angle, focus } = preset;
    return {
        seed,
        morph,
        angle,
        focus,
        variation: {
            seed: [(Math.random() - 0.5) * morph, (Math.random() - 0.5) * morph],
            angle: (Math.random() - 0.5) * 0.18,
        },
    };
}

export function nearbyPresetIndices(currentIndex: number, seed: Point) {
    const { family } = presets[currentIndex];
    const distance = (preset: FractalView) =>
        Math.hypot(preset.seed[0] - seed[0], preset.seed[1] - seed[1]);
    return presets
        .map((preset, index) => ({ preset, index }))
        .filter(({ preset, index }) => index !== currentIndex && preset.family === family)
        .sort((left, right) => distance(left.preset) - distance(right.preset))
        .slice(0, 3)
        .map(({ index }) => index);
}

export function pickNearbyPreset(currentIndex: number, seed: Point) {
    const candidates = nearbyPresetIndices(currentIndex, seed);
    return candidates[Math.floor(Math.random() * candidates.length)];
}

export function interpolateFractalParameters(
    from: FractalParameters,
    to: FractalParameters,
    amount: number,
): FractalParameters {
    const mix = (start: number, end: number) => start + (end - start) * amount;
    const mixPoint = (start: Point, end: Point): Point => [
        mix(start[0], end[0]),
        mix(start[1], end[1]),
    ];

    return {
        seed: mixPoint(from.seed, to.seed),
        morph: mix(from.morph, to.morph),
        angle: mix(from.angle, to.angle),
        focus: mixPoint(from.focus, to.focus),
        variation: {
            angle: mix(from.variation.angle, to.variation.angle),
            seed: mixPoint(from.variation.seed, to.variation.seed),
        },
    };
}

export const fallbackWidths = [864, 1280, 1728];
export const fallbackVersion = 2;
export const renderLimits = { minDensity: 1.25, maxDensity: 2, maxSide: 1216 };

export function renderDensity(
    width: number,
    height: number,
    pixelRatio: number,
    maxSide = renderLimits.maxSide,
) {
    return Math.min(
        Math.max(pixelRatio, renderLimits.minDensity),
        renderLimits.maxDensity,
        maxSide / Math.max(width, height),
    );
}

export function fallbackUrl(variant: number, theme: Theme, width: number) {
    return `/assets/julia-fallbacks/${variant + 1}/${theme}-${width}.webp?v=${fallbackVersion}`;
}
