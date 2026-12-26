import * as THREE from 'three';
import { drawShade } from './shade-map.js';

// 맑은 날의 그늘. 나무 그림자는 해의 방향으로 눕혀 지도 한 장에 구워 두고(멀리서도 보인다), 구름 그림자는 천천히 흘려보낸다.

const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); blank.needsUpdate = true;
const SHADE = { map: { value: blank }, area: { value: new THREE.Vector4(0, 0, 1, 1) }, drift: { value: new THREE.Vector2() }, noise: { value: blank } };
const NONE = { map: blank, area: new THREE.Vector4(0, 0, 1, 1) };

export function bakeShade(trees, slabs, area, sun, lite) {
    const { data, W, H, unit } = drawShade(trees, area, sun, lite ? 1536 : 3072, slabs), map = new THREE.DataTexture(data, W, H, THREE.LuminanceFormat);
    map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
    return showShade({ map, area: new THREE.Vector4(area.x0, area.z0, 1 / (W * unit), 1 / (H * unit)) });
}
/** 구워 둔 그늘 지도를 쓴다. 없으면 그늘도 없다 */
export function showShade(baked) { const { map, area } = baked || NONE; SHADE.map.value = map; SHADE.area.value.copy(area); return baked; }
/** 구름 그림자가 흘러가는 자리 */
export const driftClouds = seconds => SHADE.drift.value.set(seconds * 0.0021, seconds * 0.0009);
export const cloudNoise = texture => { SHADE.noise.value = texture; };

export const useShade = shader => Object.assign(shader.uniforms, { uShade: SHADE.map, uShadeArea: SHADE.area, uCloudDrift: SHADE.drift, uCloudNoise: SHADE.noise });
export const SHADE_HEAD = `uniform sampler2D uShade, uCloudNoise; uniform vec4 uShadeArea; uniform vec2 uCloudDrift;
float cloudShade(vec2 p) { return 1.0 - 0.5 * smoothstep(0.5, 0.66, texture2D(uCloudNoise, p * 0.00031 + uCloudDrift).g); }`;
/** 그늘진 곳은 햇빛을 거의 못 받고, 하늘빛도 조금 가려진다. 가장자리는 잎 사이로 새는 빛처럼 흩뜨린다 */
export const SHADE_CODE = `{
            float fair = (1.0 - uWet) * (1.0 - uNight);
            if (fair > 0.01) {
                vec3 leaf = texture2D(uCloudNoise, vLook.xz * 0.041).rgb;
                float open = texture2D(uShade, (vLook.xz + (leaf.rg - 0.5) * 7.0 - uShadeArea.xy) * uShadeArea.zw).r;
                open = smoothstep(0.2, 0.75, open + (leaf.b - 0.5) * 0.4);
                float lit = mix(1.0, (0.16 + 0.84 * open) * cloudShade(vLook.xz), fair);
                reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit;
                reflectedLight.indirectDiffuse *= 0.8 + 0.2 * lit;
            }
        }`;
