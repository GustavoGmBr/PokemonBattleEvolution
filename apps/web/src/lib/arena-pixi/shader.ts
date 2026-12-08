// Shader próprio da arena: distorce a imagem em volta dos golpes conforme o tipo.
import { defaultFilterVert, Filter, GlProgram } from 'pixi.js';

export const KIND = { heat: 1, water: 2, electric: 3, shock: 4 } as const;
export type Warp = { x: number; y: number; radius: number; kind: number; age: number; life: number };
const MAX = 10;

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform vec4 uInputClamp;
uniform highp vec4 uOutputFrame;
uniform float uTime;
uniform vec4 uSources[${MAX}]; // x, y, raio (px), tipo
uniform vec4 uPhases[${MAX}];  // andamento 0..1

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main(void) {
    vec2 pixel = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
    vec2 shift = vec2(0.0);
    float split = 0.0;
    vec3 light = vec3(0.0);
    for (int i = 0; i < ${MAX}; i++) {
        float kind = uSources[i].w;
        if (kind < 0.5) continue;
        vec2 delta = pixel - uSources[i].xy;
        float radius = uSources[i].z;
        float t = uPhases[i].x;
        float dist = length(delta);
        float fade = 1.0 - t;
        if (kind < 1.5) {
            // Calor: o ar treme e sobe.
            float area = smoothstep(radius * 1.4, 0.0, length(delta * vec2(1.0, 0.65) + vec2(0.0, radius * 0.35)));
            shift.x += sin(pixel.y * 0.09 + uTime * 17.0 + pixel.x * 0.02) * area * fade * radius * 0.035;
            shift.y += sin(pixel.x * 0.07 - uTime * 13.0) * area * fade * radius * 0.02;
            light += vec3(0.16, 0.06, 0.0) * area * fade;
        } else if (kind < 2.5) {
            // Água: ondas em anéis que se abrem.
            float front = radius * (0.25 + t * 1.5);
            float band = smoothstep(radius * 0.8, 0.0, abs(dist - front));
            float wave = sin((dist - front) * 0.11) * band * fade;
            shift += normalize(delta + 0.001) * wave * radius * 0.1;
            light += vec3(0.0, 0.04, 0.1) * band * fade;
        } else if (kind < 3.5) {
            // Descarga: faixas que saltam de lado, cores separadas e clarões.
            float area = smoothstep(radius * 1.5, 0.0, dist);
            float row = floor(pixel.y / 5.0);
            float jump = hash(vec2(row, floor(uTime * 28.0))) - 0.5;
            shift.x += jump * area * fade * radius * 0.16 * step(0.55, abs(jump) * 2.0);
            split += area * fade * 4.0;
            light += vec3(0.2, 0.18, 0.05) * area * fade * step(0.6, hash(vec2(floor(uTime * 22.0), 3.0)));
        } else {
            // Onda de choque do impacto.
            float front = radius * t * 2.2;
            float width = radius * 0.45;
            float band = smoothstep(width, 0.0, abs(dist - front));
            shift -= normalize(delta + 0.001) * band * fade * radius * 0.22;
            split += band * fade * 2.5;
        }
    }
    vec2 uv = clamp(vTextureCoord + shift * uInputSize.zw, uInputClamp.xy, uInputClamp.zw);
    vec4 color = texture(uTexture, uv);
    if (split > 0.05) {
        vec2 side = vec2(split * uInputSize.z, 0.0);
        color.r = texture(uTexture, clamp(uv + side, uInputClamp.xy, uInputClamp.zw)).r;
        color.b = texture(uTexture, clamp(uv - side, uInputClamp.xy, uInputClamp.zw)).b;
    }
    finalColor = vec4(color.rgb + light, color.a);
}
`;

export function createWarpFilter() {
  const sources = new Float32Array(MAX * 4);
  const phases = new Float32Array(MAX * 4);
  const filter = new Filter({
    glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'arena-warp' }),
    resources: {
      warp: {
        uTime: { value: 0, type: 'f32' },
        uSources: { value: sources, type: 'vec4<f32>', size: MAX },
        uPhases: { value: phases, type: 'vec4<f32>', size: MAX },
      },
    },
  });
  return {
    filter,
    /** `screen` leva um ponto do campo (em tiles) para a tela (em pixels). */
    set(warps: readonly Warp[], time: number, screen: (x: number, y: number) => [number, number], unit: number) {
      sources.fill(0);
      warps.slice(-MAX).forEach((warp, i) => {
        const [x, y] = screen(warp.x, warp.y);
        sources.set([x, y, warp.radius * unit, warp.kind], i * 4);
        phases[i * 4] = Math.min(1, warp.age / warp.life);
      });
      (filter.resources.warp as { uniforms: { uTime: number } }).uniforms.uTime = time;
    },
  };
}
