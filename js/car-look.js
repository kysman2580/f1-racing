import * as THREE from 'three';

let shadowTexture = null;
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
        map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    return mesh;
}
