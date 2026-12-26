import * as THREE from 'three';
import { GLOW_HEAD, NIGHT, POOLS, WET, useGlow } from './track-look.js';
import { SHADE_CODE, SHADE_HEAD, useShade } from './shade.js';
import { sowVerge } from './sow.js';
import { VERGES, VERGE_STEP } from './verge-map.js';
import { randomFrom } from './pile.js';

// 코스 옆의 풀. 납작한 바닥 사진 위로 진짜 풀잎이 솟는다. 노면 가장자리는 짧고 촘촘하게, 가드레일 밑은 깎이지 않아 길게 자란다.
const CHUNK = 12, FAR = 112; // 한 덩어리에 담는 칸 수, 풀이 보이는 거리

/** 풀 한 포기: 밖으로 벌어진 풀잎 여러 장. 높이 1 */
function tuft(blades, random) {
    const position = [], color = [];
    for (let i = 0; i < blades; i++) {
        const a = i / blades * 6.283 + random(), r = random() * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.016 + random() * 0.018, lean = 0.2 + random() * 0.45, tall = 0.6 + random() * 0.4, side = a + 1.2 + random();
        position.push(x - Math.cos(side) * w, 0, z - Math.sin(side) * w, x + Math.cos(side) * w, 0, z + Math.sin(side) * w, x + Math.cos(a) * lean, tall, z + Math.sin(a) * lean);
        color.push(0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 1.5, 1.5, 1.3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); // 모두 땅처럼 빛을 받는다
    return g;
}

function grassMaterial(time, eye) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { uTime: time, uEye: eye, // Lambert 재질에는 three.js가 cameraPosition을 넣어 주지 않는다
            uNight: NIGHT, uWet: WET }); useGlow(shader); useShade(shader);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uEye; varying vec3 vLook;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
                float far = distance(root, uEye);
                transformed.xz *= 1.0 + far * 0.02; // 멀리서 픽셀보다 가늘어지지 않게
                transformed.y *= 1.0 - smoothstep(${(FAR * 0.55).toFixed(1)}, ${FAR.toFixed(1)}, far); // 멀어지면 땅으로 스며든다
                transformed.xz += vec2(sin(uTime * 2.1 + root.x * 0.13 + root.z * 0.07), cos(uTime * 1.7 + root.z * 0.11)) * 0.09 * position.y;
                vLook = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`)
            .replace('#include <lights_lambert_vertex>', '#include <lights_lambert_vertex>\nvLightBack = vLightFront; vIndirectBack = vIndirectFront;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vLook; uniform float uNight, uWet; ${GLOW_HEAD}\n${SHADE_HEAD}`)
            .replace('#include <aomap_fragment>', POOLS + SHADE_CODE + '\n#include <aomap_fragment>');
    };
    material.customProgramCacheKey = () => 'verge-grass';
    return material;
}

/** 코스 옆의 풀을 만든다. update(시각, 보는 자리)를 매 프레임 부른다 */
export function growVerge(line, id, { lite, colour }) {
    const random = randomFrom(23), group = new THREE.Group(), time = { value: 0 }, look = { value: new THREE.Vector3() }, material = grassMaterial(time, look), shape = tuft(lite ? 6 : 15, random), length = CHUNK * VERGE_STEP;
    const chunks = new Map(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();
    for (const t of sowVerge(line, VERGES[id], VERGE_STEP, { share: lite ? 0.35 : 1, random })) { const key = Math.floor(t.s / length); if (!chunks.has(key)) chunks.set(key, []); chunks.get(key).push(t); }
    for (const list of chunks.values()) {
        for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
        const mesh = new THREE.InstancedMesh(shape.clone(), material, list.length), box = new THREE.Box3();
        list.forEach((t, i) => {
            const wide = 0.7 + t.size * 0.8;
            matrix.compose(at.set(t.x, t.y, t.z), turn.setFromAxisAngle(up, t.tone * 40), size.set(wide, t.size, wide)); mesh.setMatrixAt(i, matrix); box.expandByPoint(at);
            // 마른 풀이 섞인다
            const dry = t.tone > 0.82 ? 1 : t.tone * 0.35; mesh.setColorAt(i, tint.setRGB(colour[0] * (0.85 + dry * 0.75), colour[1] * (0.9 + dry * 0.25), colour[2] * (0.9 + dry * 0.35)));
        });
        mesh.receiveShadow = !lite; mesh.visible = false; mesh.userData.decor = true; mesh.userData.total = list.length;
        const ball = mesh.geometry.boundingSphere = mesh.userData.ball = box.getBoundingSphere(new THREE.Sphere()); ball.radius += 2; mesh.frustumCulled = true; // 화면 밖의 덩어리는 그리지 않는다
        group.add(mesh);
    }
    group.name = 'verge';
    return {
        group,
        /** 화질에 맞춰 그리는 비율. 순서를 섞어 두었으니 앞부분만 그리면 고르게 성겨진다 */
        thin(share) { for (const m of group.children) m.count = Math.round(m.userData.total * share); },
        update(seconds, eye) { time.value = seconds % 1000; look.value.copy(eye); for (const m of group.children) { const { center, radius } = m.userData.ball; m.visible = center.distanceTo(eye) < radius + FAR; } },
    };
}
