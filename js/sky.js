import * as THREE from 'three';

/** 사진(assets/sky/day.webp, 위쪽 반구만) 속 해의 위치: 가로 0~1, 높이(라디안) */
const SUN_U = 0.5952, SUN_HEIGHT = 48 * Math.PI / 180;
const SUN_HEADING = Math.atan2(-0.387, 0.794);

/** 햇빛과 그림자는 하늘 사진 속 해와 같은 방향에서 온다. */
export const SUN_DIRECTION = new THREE.Vector3(Math.sin(SUN_HEADING) * Math.cos(SUN_HEIGHT), Math.sin(SUN_HEIGHT), Math.cos(SUN_HEADING) * Math.cos(SUN_HEIGHT));

/** 실제 하늘 사진을 두른 반구. 늘 카메라를 따라다닌다. 가장 먼 깊이에 놓고 맨 나중에 그려, 나무와 건물에 가린 하늘은 칠하지 않는다. */
export function createSky(scene, renderer, lite, ready) {
    new THREE.TextureLoader().load(`assets/sky/day${lite ? '-m' : ''}.webp`, map => {
        map.encoding = THREE.sRGBEncoding;
        map.wrapS = THREE.RepeatWrapping;
        map.repeat.y = 2;   // 사진은 지평선 위만 담고 있다. 아래는 지평선의 안개색이 이어진다.
        map.offset.y = -1;
        map.anisotropy = 4;
        const turn = SUN_HEADING - Math.atan2(-Math.cos(SUN_U * Math.PI * 2), Math.sin(SUN_U * Math.PI * 2));
        const dome = (radius, tint) => {
            const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), new THREE.MeshBasicMaterial({ map, color: tint, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
            mesh.rotation.y = turn;
            mesh.frustumCulled = false;
            return mesh;
        };
        const sky = dome(800, new THREE.Color(1.1, 1.17, 1.13)); // 보랏빛을 살짝 덜어 낸다
        sky.name = 'clear sky';
        sky.renderOrder = 1;
        sky.material.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w;'); };
        sky.material.customProgramCacheKey = () => 'far-sky';
        sky.onBeforeRender = (r, s, camera) => sky.matrixWorld.setPosition(camera.matrixWorld.elements[12], camera.matrixWorld.elements[13], camera.matrixWorld.elements[14]);
        scene.add(sky);

        // 차체와 금속에 비칠 환경: 하늘 + 눈부신 해 + 어두운 땅
        const around = new THREE.Scene(), sun = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 54, 44) }));
        sun.position.copy(SUN_DIRECTION).multiplyScalar(40);
        const ground = new THREE.Mesh(new THREE.SphereGeometry(46, 32, 8, 0, Math.PI * 2, Math.PI * 0.515, Math.PI * 0.485), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.105, 0.09), side: THREE.BackSide }));
        around.add(dome(50, new THREE.Color(1.35, 1.4, 1.4)), sun, ground);
        const pmrem = new THREE.PMREMGenerator(renderer());
        ready(pmrem.fromScene(around, 0, 0.1, 1000).texture);
        pmrem.dispose();
    });
}
