import * as THREE from 'three';

/** 그림자가 어둡게 한 만큼을 버퍼의 알파에 적어 둔다. 움직임의 흐림이 그림자와 노면을 나누어 본다(js/cinema.js의 lit) */
export const NOTED = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

let shadowTexture = null;
/** 해 그림자를 해의 반대쪽으로 옮긴다. sun이 없으면 끈다 */
export function sunShadow(shadow, heading, sun) {
    const cast = shadow.children[0]; cast.visible = !!sun; if (!sun) return;
    // 차 높이의 절반쯤 되는 곳이 땅에 떨어지는 자리
    const reach = -0.95 / sun.y, x = sun.x * reach, z = sun.z * reach, c = Math.cos(heading), s = Math.sin(heading);
    cast.position.x = (x * c - z * s) / shadow.scale.x; cast.position.y = -(x * s + z * c) / shadow.scale.y;
}

/** 차 바로 아래의 부드러운 그림자. 바퀴 네 곳이 조금 더 진하다. */
export function contactShadow() {
    if (!shadowTexture) {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 128;
        const g = canvas.getContext('2d');
        const blob = (x, y, rx, ry, a) => {
            g.save();
            g.translate(x, y);
            g.scale(rx, ry);
            const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
            grad.addColorStop(0, `rgba(0,0,0,${a})`);
            grad.addColorStop(0.6, `rgba(0,0,0,${a * 0.9})`);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = grad;
            g.fillRect(-1, -1, 2, 2);
            g.restore();
        };
        blob(32, 64, 31, 62, 0.72);
        for (const x of [12, 52]) for (const y of [29, 103]) blob(x, y, 12, 20, 0.75);
        shadowTexture = new THREE.CanvasTexture(canvas);
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        ...NOTED, map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    const sun = new THREE.Mesh(mesh.geometry, mesh.material.clone()); // 그림자 지도를 끈 화질에서 쓰는 해 그림자
    sun.material.opacity = 0.62; sun.renderOrder = 2; sun.visible = false; sun.position.z = 0.01;
    mesh.add(sun);
    return mesh;
}
