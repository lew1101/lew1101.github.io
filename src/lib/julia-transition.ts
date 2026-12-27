import {
    createFractalParameters,
    interpolateFractalParameters,
    nearbyPresetIndices,
    presets,
    type FractalParameters,
    type FractalView,
    type Point,
} from "./julia-presets";

export type JuliaViewport = {
    width: number;
    height: number;
    origin: Point;
    planeSize: number;
};

const columns = 12;
const rows = 10;
const segments = 12;
const probeIterations = 28;

function escapeTone(x: number, y: number, seed: Point, cubic: boolean) {
    let steps = probeIterations;
    for (let i = 0; i < probeIterations; i++) {
        const xx = x * x;
        const yy = y * y;
        const xy = x * y;

        if (cubic) {
            x = x * (xx - 3 * yy) + seed[0];
            y = y * (3 * xx - yy) + seed[1];
        } else {
            x = xx - yy + seed[0];
            y = 2 * xy + seed[1];
        }

        const radiusSquared = x * x + y * y;
        if (radiusSquared > (cubic ? 16 : 64)) {
            steps = i + 2 - Math.log2(0.5 * Math.log2(radiusSquared)) / (cubic ? Math.log2(3) : 1);
            break;
        }
    }
    // Probe the broad structure. Late escape bands and orbit-trap texture add noise to the metric.
    return Math.max(0, Math.min(1, steps / probeIterations));
}

function sampleGeometry(
    field: Float32Array,
    parameters: FractalParameters,
    viewport: JuliaViewport,
    zoomProgress: number,
    cubic: boolean,
) {
    const sine = Math.sin(parameters.angle);
    const cosine = Math.cos(parameters.angle);
    const scale = 3.12 / (viewport.planeSize * 2.8 ** zoomProgress);
    const centerX = parameters.focus[0] * zoomProgress;
    const centerY = parameters.focus[1] * zoomProgress;

    // Sample the visible right-hand area away from the strongest parts of the hero fades.
    for (let row = 0; row < rows; row++) {
        const y =
            (viewport.height * (0.16 + (0.72 * (row + 0.5)) / rows) - viewport.origin[1]) * scale;

        for (let column = 0; column < columns; column++) {
            const x =
                (viewport.width * (0.38 + (0.62 * (column + 0.5)) / columns) - viewport.origin[0]) *
                scale;

            field[row * columns + column] = escapeTone(
                centerX + cosine * x - sine * y,
                centerY + sine * x + cosine * y,
                parameters.seed,
                cubic,
            );
        }
    }
}

function measurePath(
    from: FractalParameters,
    target: FractalView,
    viewport: JuliaViewport,
    zoomProgress: number,
) {
    const to = { ...target, variation: from.variation };
    const cubic = target.family === "cubic";

    let previous = new Float32Array(columns * rows);
    let current = new Float32Array(previous.length);

    const lengths: number[] = [];
    sampleGeometry(previous, from, viewport, zoomProgress, cubic);

    for (let i = 1; i <= segments; i++) {
        const sample = interpolateFractalParameters(from, to, i / segments);
        sampleGeometry(current, sample, viewport, zoomProgress, cubic);

        let squaredDistance = 0;
        for (let pixel = 0; pixel < current.length; pixel++) {
            const difference = current[pixel] - previous[pixel];
            squaredDistance += difference * difference;
        }

        lengths.push(Math.sqrt(squaredDistance / current.length));
        [previous, current] = [current, previous];
    }

    const seedDistance = Math.hypot(target.seed[0] - from.seed[0], target.seed[1] - from.seed[1]);
    const displacement = Math.hypot(
        seedDistance,
        0.2 * (target.angle - from.angle),
        zoomProgress * (target.focus[0] - from.focus[0]),
        zoomProgress * (target.focus[1] - from.focus[1]),
    );

    return {
        lengths,
        distance: lengths.reduce((total, length) => total + length, 0),
        peak: Math.max(...lengths),
        seedDistance,
        displacement,
    };
}

function createPacing(lengths: number[], distance: number) {
    const average = Math.max(distance / segments, 0.002);
    // Smooth neighboring samples and retain a floor so sparsely sampled stretches cannot rush past.
    const rates = Array.from({ length: segments + 1 }, (_, index) => {
        const local =
            (lengths[Math.max(0, index - 1)] + lengths[Math.min(segments - 1, index)]) / 2;
        return Math.min(2.4 * average, Math.max(0.55 * average, 0.35 * average + 0.65 * local));
    });

    const cumulative = [0];
    for (let i = 0; i < segments; i++) {
        cumulative.push(cumulative[i] + (rates[i] + rates[i + 1]) / 2);
    }

    return (progress: number) => {
        if (progress <= 0 || progress >= 1) return progress;

        const length = progress * cumulative[segments];
        const end = cumulative.findIndex((sample, index) => index > 0 && sample >= length);
        const start = end - 1;
        const offset = length - cumulative[start];
        const rate = rates[start];

        // Invert the integral of the linear rate. A shared rate at each knot keeps velocity smooth.
        const within =
            (2 * offset) / (rate + Math.sqrt(rate ** 2 + 2 * (rates[end] - rate) * offset));

        return (start + within) / segments;
    };
}

export function planPresetTransition(
    variant: number,
    from: FractalParameters,
    viewport: JuliaViewport,
    zoomProgress: number,
    baseSeconds: number,
) {
    const candidates = nearbyPresetIndices(variant, from.seed)
        .map((index) => {
            const path = measurePath(from, presets[index], viewport, zoomProgress);
            return { index, path, cost: path.distance + 2 * path.peak + 0.3 * path.displacement };
        })
        .filter(({ path }) => {
            const peakLimit = Math.min(0.29, 0.075 + (2.1 * path.distance) / segments);
            return path.seedDistance <= 0.78 && path.peak <= peakLimit && path.distance <= 2.05;
        })
        .sort((left, right) => left.cost - right.cost);

    const best = candidates[0];
    const choices = best ? candidates.filter(({ cost }) => cost <= best.cost * 1.35 + 0.03) : [];
    const selected = choices[Math.floor(Math.random() * choices.length)];

    // If the alternatives are too abrupt, stay in the current preset and renew its small offsets.
    const index = selected?.index ?? variant;
    const path = selected?.path ?? measurePath(from, presets[index], viewport, zoomProgress);
    const durationScale = Math.min(1.35, 0.8 + 0.23 * path.distance + 0.22 * path.displacement);

    return {
        index,
        to: createFractalParameters(presets[index]),
        duration: baseSeconds * durationScale,
        amountAt: createPacing(path.lengths, path.distance),
    };
}
