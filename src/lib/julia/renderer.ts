import type { FractalView, Point } from "./presets";

export const maxIterations = 144;

export type JuliaViewport = {
    width: number;
    height: number;
    origin: Point;
    planeSize: number;
};

type JuliaFrame = {
    seed: Point;
    angle: number;
    center: Point;
    zoom: number;
    pointer: Point;
    density: number;
    iterations: number;
};

const vertexSource = /* glsl */ `
		attribute vec2 a_position;
		void main() {
			gl_Position = vec4(a_position, 0.0, 1.0);
		}
	`;

const fragmentSource = /* glsl */ `
		#ifdef GL_FRAGMENT_PRECISION_HIGH
		precision highp float;
		const float derivativeLimit = 1.0e12;
		#else
		precision mediump float;
		const float derivativeLimit = 16384.0;
		#endif
	#ifdef FRACTAL_CUBIC
	const float escapeRadiusSquared = 16.0;
	const float logDegree = 1.5849625; // log2(3)
	#else
	const float escapeRadiusSquared = 64.0;
	const float logDegree = 1.0;
	#endif

		uniform vec2 u_viewOrigin;
		uniform vec2 u_planeSize;
		uniform vec2 u_seed;
		uniform vec2 u_center;
		uniform vec2 u_pointer;
		uniform float u_angle;
		uniform float u_zoom;
		uniform int u_iterations;
		uniform vec3 u_shadow;
		uniform vec3 u_mid;
		uniform vec3 u_highlight;
		uniform bool u_lightTheme;
		uniform bool u_goldTheme;

		vec3 gradient(float amount) {
			vec3 base = mix(u_shadow, u_mid, smoothstep(0.04, 0.67, amount));
			return mix(base, u_highlight, smoothstep(0.58, 0.97, amount));
		}

		vec4 sampleJulia(vec2 z, float direction, float pixelSize, bool checkEdge, out bool refine) {
			// Smooth escape time and a circular orbit trap color the Julia boundary.
			float steps = float(u_iterations);
			float trap = 1.0;
			float radiusSquared = dot(z, z);
			float derivativeSquared = 1.0;
			bool escaped = false;
			for (int i = 0; i < ${maxIterations}; i++) {
				if (i >= u_iterations) break;
				#ifdef FRACTAL_CUBIC
				derivativeSquared = clamp(9.0 * radiusSquared * radiusSquared * derivativeSquared, 0.0001, derivativeLimit);
				vec2 squared = z * z;
				z = vec2(z.x * (squared.x - 3.0 * squared.y), z.y * (3.0 * squared.x - squared.y)) + u_seed;
				#else
				derivativeSquared = clamp(4.0 * radiusSquared * derivativeSquared, 0.0001, derivativeLimit);
				z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + u_seed;
				#endif
				radiusSquared = dot(z, z);
				if (radiusSquared > escapeRadiusSquared) {
					steps = float(i) + 2.0 - log2(0.5 * log2(radiusSquared)) / logDegree;
					escaped = true;
					break;
				}
				trap = min(trap, abs(radiusSquared - 0.36));
			}

			float trapGlow = exp(-10.0 * trap);
			vec3 color = gradient(0.02 + 0.38 * direction + 0.08 * trapGlow);
			float alpha = 0.79;
			if (u_lightTheme) {
				color = gradient(0.07 + 0.22 * direction);
				alpha = 0.40;
			}
			refine = checkEdge && derivativeSquared > 128.0;
			if (escaped) {
				float distanceToSet = 0.25 * sqrt(radiusSquared / derivativeSquared) * log(radiusSquared);
				float distanceInPixels = distanceToSet / pixelSize;
				refine = checkEdge && distanceInPixels < 2.0;
				float glow = smoothstep(2.4, 15.5, steps);
				float depth = smoothstep(5.5, 31.0, steps);
				float band = 0.5 + 0.5 * cos(0.61 * steps);
				// Suppress bands narrower than a pixel while retaining the resolved rings.
				float contrast = (1.0 - 0.78 * smoothstep(16.0, 52.0, steps)) * smoothstep(0.25, 1.25, distanceInPixels);
				float filament = mix(0.42, smoothstep(0.38, 0.95, band), contrast) * smoothstep(6.0, 17.0, steps);
				color = gradient(0.03 + 0.55 * direction + 0.26 * depth + 0.20 * filament + 0.06 * trapGlow);
				alpha = 0.47 * glow + 0.31 * depth + 0.20 * filament;
				if (u_goldTheme) {
					// Keep early-escaping structures visible in the explorer.
					alpha = max(alpha, 0.80 * smoothstep(1.5, 9.0, steps));
				}
				if (u_lightTheme) {
				// On the light background, darker escape bands trace the fine structure.
				float structure = smoothstep(12.0, 20.0, steps);
				float rim = smoothstep(9.5, 12.5, steps) * (1.0 - structure);
				float tone = 0.25 + 0.57 * direction + 0.21 * (1.0 - depth);
				color = gradient(tone - 0.43 * filament);
				alpha = structure * (0.20 + 0.38 * depth + 0.40 * filament) + 0.025 * rim;
				}
				#ifdef GL_FRAGMENT_PRECISION_HIGH
				if (u_lightTheme) {
					// Keep the remaining halo close to the Julia boundary.
					float nearBoundary = 1.0 - smoothstep(0.006, 0.028, distanceToSet);
					alpha *= mix(0.10, 1.0, nearBoundary);
				}
				#endif
			}
			return vec4(color * alpha, alpha);
		}

		void main() {
			vec2 uv = 2.0 * (gl_FragCoord.xy - u_viewOrigin) / u_planeSize;

			float angle = u_angle + 0.065 * u_pointer.x;
			float sine = sin(angle);
			float cosine = cos(angle);
			mat2 rotation = mat2(cosine, sine, -sine, cosine);
			// Zoom the sampled complex plane. The canvas size only controls sample density.
			vec2 z = u_center + (rotation * (uv * 1.56) + 0.032 * u_pointer) / u_zoom;
			float direction = clamp(0.52 + dot(uv, vec2(0.49, 0.37)), 0.0, 1.0);
			float pixelSize = 3.12 / (u_zoom * u_planeSize.x);
			bool refine;
			#ifdef JULIA_MULTISAMPLING
			vec4 color = sampleJulia(z, direction, pixelSize, true, refine);
			if (refine) {
				// A rotated grid covers edges in both directions. Average premultiplied samples.
				vec2 offset = rotation * vec2(0.125, 0.375) * pixelSize;
				vec2 crossOffset = rotation * vec2(0.375, -0.125) * pixelSize;
				bool unused;
				vec4 taps = sampleJulia(z - offset, direction, pixelSize, false, unused)
					+ sampleJulia(z + offset, direction, pixelSize, false, unused);
				taps += sampleJulia(z - crossOffset, direction, pixelSize, false, unused)
					+ sampleJulia(z + crossOffset, direction, pixelSize, false, unused);
				color = 0.25 * taps;
			}
			#else
			vec4 color = sampleJulia(z, direction, pixelSize, false, refine);
			#endif

			gl_FragColor = vec4(color.rgb / max(color.a, 0.0001), color.a);
		}
	`;

const palettes = {
    dark: {
        shadow: [7, 25, 47],
        mid: [0, 112, 192],
        highlight: [147, 235, 242],
    },
    light: {
        shadow: [117, 19, 85],
        mid: [175, 31, 115],
        highlight: [223, 64, 145],
    },
    gold: {
        shadow: [59, 30, 5],
        mid: [229, 149, 38],
        highlight: [255, 230, 154],
    },
};

async function createProgram(gl: WebGLRenderingContext, fragment: string, signal: AbortSignal) {
    const program = gl.createProgram();
    if (!program) return null;

    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    for (const [type, source] of [
        [gl.VERTEX_SHADER, vertexSource],
        [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
        const shader = gl.createShader(type);
        if (!shader) {
            gl.deleteProgram(program);
            return null;
        }
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }

    gl.linkProgram(program);
    // Poll completion before querying link status, which can block during compilation.
    while (
        parallel &&
        !signal.aborted &&
        !gl.isContextLost() &&
        !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
    ) {
        await new Promise<number>((resolve) => window.requestAnimationFrame(resolve));
    }
    if (signal.aborted || gl.isContextLost() || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return null;
    }
    return program;
}

export async function createJuliaRenderer(
    canvas: HTMLCanvasElement,
    family: FractalView["family"],
    signal: AbortSignal,
    { allowSoftware = false } = {},
) {
    const gl = canvas.getContext("webgl", {
        alpha: true,
        antialias: false,
        depth: false,
        premultipliedAlpha: false,
        powerPreference: "low-power",
        failIfMajorPerformanceCaveat: !allowSoftware,
    });
    if (!gl) return null;

    if (!allowSoftware) {
        // Some browsers still expose a software context when the homepage requests a GPU.
        const rendererInfo = gl.getExtension("WEBGL_debug_renderer_info");
        const backend = gl.getParameter(rendererInfo?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
        if (
            typeof backend === "string" &&
            /swiftshader|llvmpipe|softpipe|swrast|software rasteri[sz]er|software renderer|microsoft basic render driver|\bwarp\b/i.test(
                backend,
            )
        ) {
            return null;
        }
    }

    // Keep animation available on drivers that cannot compile the multisample shader.
    const cubic = family === "cubic";
    const source = cubic ? `#define FRACTAL_CUBIC\n${fragmentSource}` : fragmentSource;
    let program = await createProgram(gl, `#define JULIA_MULTISAMPLING\n${source}`, signal);
    if (!program && !signal.aborted && !gl.isContextLost()) {
        program = await createProgram(gl, source, signal);
    }

    if (!program) return null;

    const triangle = gl.createBuffer();
    if (!triangle) {
        gl.deleteProgram(program);
        return null;
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, canvas.width, canvas.height);

    const viewOrigin = gl.getUniformLocation(program, "u_viewOrigin");
    const planeSize = gl.getUniformLocation(program, "u_planeSize");
    const pointer = gl.getUniformLocation(program, "u_pointer");
    const center = gl.getUniformLocation(program, "u_center");
    const zoom = gl.getUniformLocation(program, "u_zoom");
    const angle = gl.getUniformLocation(program, "u_angle");
    const seed = gl.getUniformLocation(program, "u_seed");
    const iterations = gl.getUniformLocation(program, "u_iterations");
    const shadow = gl.getUniformLocation(program, "u_shadow");
    const mid = gl.getUniformLocation(program, "u_mid");
    const highlight = gl.getUniformLocation(program, "u_highlight");
    const lightTheme = gl.getUniformLocation(program, "u_lightTheme");
    const goldTheme = gl.getUniformLocation(program, "u_goldTheme");

    const setPalette = (theme: keyof typeof palettes) => {
        const palette = palettes[theme];

        gl.uniform3fv(
            shadow,
            palette.shadow.map((channel) => channel / 255),
        );
        gl.uniform3fv(
            mid,
            palette.mid.map((channel) => channel / 255),
        );
        gl.uniform3fv(
            highlight,
            palette.highlight.map((channel) => channel / 255),
        );
        gl.uniform1i(lightTheme, theme === "light" ? 1 : 0);
        gl.uniform1i(goldTheme, theme === "gold" ? 1 : 0);
    };

    const draw = (
        viewport: JuliaViewport,
        {
            seed: value,
            angle: rotation,
            center: focus,
            zoom: magnification,
            pointer: offset,
            density,
            iterations: iterationLimit,
        }: JuliaFrame,
    ) => {
        const { width, height, origin, planeSize: span } = viewport;
        const bufferWidth = Math.max(1, Math.round(width * density));
        const bufferHeight = Math.max(1, Math.round(height * density));

        if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
            canvas.width = bufferWidth;
            canvas.height = bufferHeight;
            gl.viewport(0, 0, bufferWidth, bufferHeight);
        }

        const scaleX = bufferWidth / width;
        const scaleY = bufferHeight / height;

        gl.uniform2f(viewOrigin, origin[0] * scaleX, origin[1] * scaleY);
        gl.uniform2f(planeSize, span * scaleX, span * scaleY);
        gl.uniform2f(pointer, ...offset);
        gl.uniform2f(center, ...focus);
        gl.uniform1f(zoom, magnification);
        gl.uniform1f(angle, rotation);
        gl.uniform2f(seed, ...value);
        gl.uniform1i(iterations, iterationLimit);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const dispose = () => {
        gl.useProgram(null);
        gl.deleteBuffer(triangle);
        gl.deleteProgram(program);
    };
    return { setPalette, draw, dispose };
}
