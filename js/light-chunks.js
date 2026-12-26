import * as THREE from 'three';

// three.js의 빛 계산에서 결과에 남지 않는 일을 덜어 낸다. 셰이더를 만들기 전에 한 번 불러야 한다.
const chunk = THREE.ShaderChunk;
/** 바꾼 것이 없으면(three.js를 올려 원문이 달라졌으면) 바로 알 수 있게 멈춘다 */
const swap = (text, from, to) => { const out = text.replace(from, to); if (out === text) throw new Error('셰이더에서 바꿀 곳을 찾지 못했다: ' + from); return out; };

// 그림자: 네 귀퉁이와 가운데가 모두 밝거나 모두 어두우면 그 사이도 같다. 경계에서만 열일곱 번을 다 잰다
chunk.shadowmap_pars_fragment = swap(chunk.shadowmap_pars_fragment, /(float dy3 = dy1 \/ 2\.0;\s*)shadow = \(([\s\S]*?)\) \* \( 1\.0 \/ 17\.0 \);/, (_, head, taps) => {
    const at = (x, y) => `texture2DCompare( shadowMap, shadowCoord.xy + vec2( ${x}, ${y} ), shadowCoord.z )`;
    return `${head}float core = ${at('dx0', 'dy0')} + ${at('dx1', 'dy0')} + ${at('dx0', 'dy1')} + ${at('dx1', 'dy1')} + ${at('0.0', '0.0')};
        if (core < 0.5) shadow = 0.0; else if (core < 4.5) shadow = (${taps}) * ( 1.0 / 17.0 );`;
});

/** 잔디와 흙처럼 해가 비쳐 반짝이지 않는 재질: 반짝임을 아예 계산하지 않는다 */
export const MATTE_LIGHT = swap(chunk.lights_physical_pars_fragment, /reflectedLight\.directSpecular \+= \( 1\.0 - clearcoatDHR \) \* irradiance \* BRDF_Specular_GGX\([^;]*;/, '');
