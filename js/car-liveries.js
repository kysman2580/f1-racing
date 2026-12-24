// 차마다 다른 도색. 그림이 아니라 차 위의 좌표(x 앞뒤, y 높이, az 가운데에서의 거리)로 칠해 가까이서 봐도 경계가 또렷하다.
// body: 바탕 무늬, detail: 글자 위에 얹는 틈(gap)·카본(under 아래)·검은 안쪽(inside), side·top: 글자를 붙일 자리, trim: 날개의 무늬
//   past(d)는 d > 0인 쪽이 1, seam(d)는 d = 0에 그은 가는 선

export const LIVERIES = {
    redBlack: {
        base: 0xa3060c, wave: 0xe9ebee, line: 0x101114, accent: 0xa3060c, rim: 0x2a2c31, band: 0xc40c14, plate: 0xa3060c,
        // 띠: 코끝에서 가늘게 시작해 콕핏 앞에서 갈라지고, 사이드포드를 비스듬히 타고 내려간다
        body: `
            float slant = x + 1.25 * y + 0.1 * az;
            float nose = 0.012 + 0.018 * smoothstep(-0.92, -0.5, x) + 0.045 * smoothstep(-0.5, -0.2, x) - az;
            float across = min(slant + 0.15 + 0.03 * sin(y * 20.0), 0.085 - slant);
            float wave = mix(across, nose, 1.0 - past(x + 0.205 + az * 0.5));
            colour = mix(uBase, uWave, past(wave));
            colour = mix(colour, uLine, past(wave + 0.0075) * (1.0 - past(wave + 0.0025)));
            if (x > 0.2) colour = mix(colour, uWave, past(0.0035 - abs(x * 0.55 - y - 0.052)));`,
        side: '!(az < 0.075 && x < 0.075)', top: 'x < 0.0',
        detail: `
            gap = max(seam(x + 0.372) * step(az, 0.09), max(seam(x - 0.13 - (0.13 - y) * 0.5) * step(-0.03, y) * step(0.03, x), seam(y + 0.02 + 0.1 * (x - 0.3)) * step(0.16, x) * step(x, 0.6) * step(0.4, abs(way.z))));
            gap = max(gap, seam(x + 0.236) * step(0.0, y));
            vec2 gill = vec2(x - 0.02 + az * 0.25, az - 0.158);
            if (way.y > 0.6 && y > 0.0 && x > -0.06 && x < 0.13 && abs(gill.y) < 0.024) slits = louvre(gill, 0.021, 0.054);
            under = mix(-1.0, -0.108, step(-0.4, x) * step(y, -0.1)); under = mix(under, -0.142, smoothstep(-0.24, 0.02, x)); under = mix(under, -0.1, smoothstep(0.28, 0.5, x)); under = mix(under, 0.03, smoothstep(0.52, 0.66, x));
            bare = max(past(x - 0.605) * past(az - 0.03), past(-0.72 - way.y) * step(y, -0.105));
            edge = 1.0 - past(x - 0.6);
            inside = past(0.065 - az) * past(x + 0.166) * past(0.052 - x) * step(y, 0.075);
            inside = max(inside, past(1.0 - length(vec2(vAt.z / 0.0235, (y - 0.131) / 0.033))) * step(x, 0.15) * step(0.07, x) * step(way.x, 0.35));`,
        trim: `
            if (tag < 2.5) { if (x < -0.6) colour = mix(colour, uWave, past(0.0028 - abs(y + 0.052 + 0.35 * (x + 0.74))) * step(0.32, az)); }
            else { float cut = y - 0.028 + (x - 0.87) * 0.55; colour = mix(carbonColour, uAccent, past(cut)); colour = mix(colour, uWave, past(cut + 0.007) * (1.0 - past(cut))); }`,
    },
    kysman: {
        base: 0x0a3bb5, wave: 0xf0f3f7, line: 0x19b5f1, accent: 0x0a3bb5, rim: 0x1b1d22, band: 0xf2c200, plate: 0x06205e,
        // 짙은 파랑에서 밝은 파랑으로, 엔진 덮개를 가로지르는 흰 사선
        body: `
            colour = mix(uBase * 0.32, uBase, smoothstep(0.55, -0.2, x + 0.6 * y));
            float slant = x + 0.85 * y - 0.32;
            colour = mix(colour, uWave, past(min(slant, 0.075 - slant)));
            colour = mix(colour, uLine, past(min(slant - 0.086, 0.098 - slant)));
            colour = mix(colour, uLine, past(min(slant - 0.109, 0.116 - slant)));
            float nose = 0.011 + 0.016 * smoothstep(-0.9, -0.2, x) - az;
            if (x < -0.18 && way.y > 0.1) { colour = mix(colour, uLine, past(nose + 0.0075)); colour = mix(colour, uBase * 0.2, past(nose + 0.0035)); colour = mix(colour, uWave, past(nose)); }
            float flank = y + 0.052 - 0.1 * smoothstep(-0.05, 0.4, x) + 0.03 * smoothstep(-0.2, -0.8, x);
            if (x < 0.3) colour = mix(colour, uWave, past(0.0032 - abs(flank)) * step(0.35, abs(way.z)));`,
        side: '!(az < 0.105 && x < 0.18) && !(az < 0.25 && y < 0.05 && x < 0.1)', top: 'x < -0.2',
        detail: `
            gap = max(seam(x + 0.655) , seam(x + 0.215 - az * 0.3) * step(0.0, y));
            gap = max(gap, seam(y - 0.03 + 0.12 * (x - 0.2)) * step(0.2, x) * step(0.4, abs(way.z)));
            under = mix(-0.15, -0.135, smoothstep(0.0, 0.1, x)); under = mix(under, -0.02, smoothstep(0.5, 0.68, x));
            inside = max(smoothstep(0.8, 0.66, carOpen) * step(az, 0.08) * step(-0.17, x) * step(x, 0.115) * step(y, 0.082), past(1.0 - length(vec2(vAt.z / 0.024, (y - 0.135) / 0.033))) * step(x, 0.23) * step(0.17, x) * step(way.x, 0.4));
            inside = max(inside, past(x + 0.035) * step(x, 0.12) * past(az - 0.118) * past(0.247 - az) * past(y + 0.075) * past(0.036 - y));`,
        trim: 'if (tag > 2.5) { colour = mix(uPlate, uWave, past(0.004 - abs(y - 0.12 + (x - 0.84) * 0.8))); } else if (x < -0.6 && az > 0.3) colour = mix(colour, uWave, past(0.0032 - abs(y + 0.125 + 0.1 * x + 0.06)));',
    },
    tcrWhite: {
        base: 0xe8eaed, wave: 0xc60f18, line: 0x0d0e11, accent: 0xc60f18, rim: 0x24262b, band: 0xe8e8e8, plate: 0x0d0e11,
        // 흰 바탕, 아래에서 차오르는 검정과 그 위를 따라가는 빨간 선
        body: `
            float rise = -0.105 + 0.115 * smoothstep(-0.12, 0.42, x) + 0.016 * sin(x * 9.0) - y;
            float tip = -0.7 - x - 0.9 * az + 0.25 * (y + 0.1);
            colour = mix(uBase, uWave, past(max(rise + 0.021, tip + 0.02)));
            colour = mix(colour, uBase, past(max(rise + 0.0085, tip + 0.0085)));
            colour = mix(colour, uLine, past(max(rise + 0.0045, tip + 0.0045)));
            float crown = 0.3 * x + y - 0.125;
            if (x > 0.1) { colour = mix(colour, uWave, past(crown)); colour = mix(colour, uLine, past(crown - 0.032)); }
            if (way.y > 0.3 && x < -0.2 && x > -0.66) colour = mix(colour, uWave, past(0.0045 - abs(az - 0.026 - 0.02 * smoothstep(-0.66, -0.2, x))));`,
        side: '!(az < 0.06 && x < 0.13)', top: 'x < -0.2',
        detail: `
            gap = max(seam(x + 0.6), seam(x + 0.25 - az * 0.4) * step(0.02, y));
            gap = max(gap, seam(y - 0.045 + 0.1 * (x - 0.2)) * step(0.16, x) * step(0.35, abs(way.z)));
            vec2 gill = vec2(x - 0.12 + az * 0.4, az - 0.16);
            if (way.y > 0.6 && y > -0.03 && abs(gill.x) < 0.07 && abs(gill.y) < 0.03) slits = louvre(gill, 0.024, 0.056);
            under = mix(-0.128, -0.148, smoothstep(-0.2, 0.0, x)); under = mix(under, 0.03, smoothstep(0.55, 0.68, x));
            inside = max(past(0.068 - az) * past(x + 0.13) * past(0.062 - x) * step(y, 0.07), past(1.0 - length(vec2(vAt.z / 0.027, (y - 0.135) / 0.032))) * step(x, 0.17) * step(0.11, x) * step(way.x, 0.3));
            inside = max(inside, deep * step(abs(x + 0.1), 0.1) * step(0.075, az) * step(y, 0.008));`,
        trim: 'if (tag > 2.5 && x > 0.0) { float cut = y - 0.075 + (x - 0.86) * 0.7; colour = mix(uPlate, uWave, past(cut)); colour = mix(colour, uBase, past(0.0032 - abs(cut + 0.007))); } else if (tag > 2.5) colour = mix(uBase, uWave, past(az - 0.2));',
    },
    white: {
        base: 0xe9ecef, wave: 0x0b8f88, line: 0x0c1a3c, accent: 0x0c1a3c, rim: 0x8f949c, band: 0x2aa9a2, plate: 0xe9ecef,
        // 흰 앞쪽에서 청록 화살 무늬를 지나 남색 뒤쪽으로
        body: `
            float s = x - 0.9 * abs(y + 0.02) + 0.02;
            colour = mix(uBase, uWave, past(min(s - 0.10, 0.122 - s)));
            colour = mix(colour, uWave, past(min(s - 0.142, 0.18 - s)));
            colour = mix(colour, uWave, past(s - 0.205));
            colour = mix(colour, uLine, past(s - 0.265));
            float keel = -0.022 + 0.05 * smoothstep(-0.95, -0.3, x) - 0.035 * smoothstep(-0.3, 0.05, x) - y;
            if (x < 0.04 && az > 0.012) { colour = mix(colour, uWave, past(keel + 0.011) * step(x, -0.18)); colour = mix(colour, uLine, past(keel) * step(x, -0.18)); }`,
        side: '!(az < 0.06 && x < 0.12) && !(az < 0.215 && y < 0.0 && x < 0.1)', top: 'x < -0.2',
        detail: `
            gap = max(seam(x + 0.575), seam(x + 0.18) * step(-0.05, y));
            gap = max(gap, seam(y - 0.012 + 0.07 * (x - 0.3)) * step(0.23, x) * step(0.35, abs(way.z)));
            vec2 gill = vec2(x - 0.36 + az * 0.2, az - 0.105);
            if (way.y > 0.4 && abs(gill.x) < 0.07 && abs(gill.y) < 0.03) slits = louvre(gill, 0.022, 0.056);
            under = -0.172; under = mix(under, -0.03, smoothstep(0.58, 0.7, x));
            inside = max(past(0.069 - az) * past(x + 0.145) * past(0.098 - x) * step(y, 0.052), past(1.0 - length(vec2(vAt.z / 0.02, (y - 0.15) / 0.036))) * step(x, 0.19) * step(0.12, x) * step(way.x, 0.3));
            inside = max(inside, smoothstep(0.8, 0.62, carOpen) * past(x + 0.05) * step(x, 0.12) * step(0.09, az) * past(0.215 - az) * past(y + 0.15) * past(-0.01 - y));`,
        trim: 'if (tag > 2.5) colour = mix(uBase, x > 0.0 ? uLine : uWave, past(x > 0.0 ? 0.045 - y : 0.0035 - abs(y + 0.115))); else if (x > 0.6) colour = mix(colour, uWave, step(az, 0.075) * 0.0);',
    },
    green: {
        base: 0x57c205, wave: 0x0a0c0a, line: 0xf2f4f0, accent: 0x57c205, rim: 0x202226, band: 0x6fd016, plate: 0x0a0c0a,
        // 형광 연두에 뒤로 갈수록 촘촘해지는 검은 사선
        body: `
            float s = x + 0.55 * y + 0.12 * az;
            float run = clamp((s - 0.12) / 0.32, 0.0, 1.0), n = s / 0.047;
            colour = mix(uBase, uWave, past((abs(fract(n) - 0.5) - 0.5 + run * 0.62) * 0.047) * step(0.02, run));
            colour = mix(colour, uWave, past(s - 0.43));
            float low = -0.055 + 0.05 * smoothstep(-0.6, 0.1, x) - y;
            colour = mix(colour, uLine, past(low + 0.007) * step(x, -0.0) * step(-0.86, x)); colour = mix(colour, uWave, past(low) * step(x, 0.0));
            float nose = 0.02 + 0.035 * smoothstep(-0.7, -0.33, x) - az;
            if (x < -0.33 && way.y > 0.35) { colour = mix(colour, uLine, past(nose + 0.0045) * step(-0.82, x)); colour = mix(colour, uWave, past(nose)); }`,
        side: '!(az < 0.06 && x < 0.1)', top: 'x < -0.3',
        detail: `
            gap = max(seam(x + 0.565), seam(y - 0.02 + 0.1 * (x - 0.1)) * step(0.12, x) * step(0.35, abs(way.z)));
            vec2 gill = vec2(x - 0.2 + az * 0.3, az - 0.17);
            if (way.y > 0.6 && y > -0.05 && abs(gill.x) < 0.08 && abs(gill.y) < 0.035) slits = louvre(gill, 0.028, 0.062);
            under = mix(-0.14, -0.128, smoothstep(-0.3, 0.0, x)); under = mix(under, 0.0, smoothstep(0.56, 0.68, x));
            float half_ = 0.104 * sqrt(max(0.0, 1.0 - pow(max(0.0, -0.06 - x) / 0.275, 2.0)));
            inside = past(half_ - az) * step(-0.335, x) * step(x, 0.128) * step(0.0, y) * step(y, 0.13);
            inside = max(inside, deep * step(abs(x + 0.1), 0.12) * step(0.1, az) * step(y, 0.0));
            inside = max(inside, past(1.0 - length(vec2(vAt.z / 0.022, (y - 0.16) / 0.03))) * step(x, 0.17) * step(0.11, x) * step(way.x, 0.0));`,
        trim: 'if (tag < 2.5 && az > 0.2) colour = mix(colour, uWave, past(0.004 - abs(fract((x + y * 0.55) / 0.047) - 0.5) * 0.047 + 0.004) * step(0.33, az) * step(x, 0.0));',
    },
    electric: {
        base: 0x2a0a78, wave: 0xc40f68, line: 0x19d3e6, accent: 0x19c7dd, rim: 0x19c7dd, band: 0x19d3e6, plate: 0xc40f68,
        // 보라에서 자홍으로 번지고, 몸매를 따라 청록 선이 흐른다
        body: `
            float s = x + 0.5 * y;
            colour = mix(uBase, uWave, smoothstep(0.0, 0.62, s + 0.05 * sin(az * 14.0)));
            colour = mix(colour, uBase * 0.35, smoothstep(-0.5, -0.95, x));
            float flow = y + 0.03 - 0.07 * smoothstep(-0.25, 0.45, x);
            if (az < 0.33 || abs(x) < 0.32) { colour = mix(colour, uLine, past(0.0036 - abs(flow)) * step(0.3, abs(way.z)) * step(-0.36, x)); colour = mix(colour, uLine, past(0.0014 - abs(flow - 0.0095)) * step(0.3, abs(way.z)) * step(-0.3, x)); }
            float nose = az - 0.018 - 0.07 * smoothstep(-0.95, -0.2, x);
            if (x < -0.19 && way.y > 0.3 && az < 0.2 && y > -0.105) { colour = mix(colour, uLine, past(0.0032 - abs(nose))); colour = mix(colour, uWave, past(-nose - 0.009)); }
            float archF = abs(length(vec2(x + 0.481, y + 0.078)) - 0.152), archR = abs(length(vec2(x - 0.69, y + 0.08)) - 0.152);
            if (az > 0.33) colour = mix(colour, uLine, past(0.0036 - min(archF, archR)));`,
        side: '!(az < 0.05 && x < 0.18) && !(az > 0.3 && x > 0.4)', top: 'x < -0.25',
        detail: `
            gap = max(seam(x + 0.345) * step(az, 0.16), seam(x - 0.185 - (0.1 - y) * 0.4) * step(0.0, y) * step(az, 0.2));
            gap = max(gap, seam(y - 0.0) * step(0.2, x) * step(x, 0.52) * step(0.3, abs(way.z)) * step(az, 0.3));
            under = -0.163;
            inside = smoothstep(0.8, 0.6, carOpen) * step(az, 0.105) * step(-0.12, x) * step(x, 0.27) * step(0.0, y) * step(y, 0.09);
            inside = max(inside, max(past(0.086 - az) * step(abs(x - 0.13), 0.12) * step(y, 0.055), past(0.053 - az) * step(abs(x + 0.062), 0.044) * step(y, 0.08)));
            inside = max(inside, deep * step(abs(x + 0.08), 0.14) * step(0.13, az) * step(az, 0.32));`,
        trim: '',
    },
    turbo: {
        base: 0xead8b4, wave: 0xe04a05, line: 0x7d1a0a, accent: 0xe04a05, rim: 0xc79a3a, band: 0xf0e4cc, plate: 0xead8b4,
        // 크림색에 노을빛 세 줄이 옆구리를 달리다 엔진 덮개로 치솟는다
        body: `
            vec3 sun = vec3(0.89, 0.42, 0.02);
            float h = y + 0.012 + 0.03 * smoothstep(-0.9, -0.3, -x - 0.6) - 0.15 * smoothstep(0.08, 0.5, x) + 0.02 * smoothstep(-0.2, -0.9, x) + 0.05 * smoothstep(-0.25, -0.9, x);
            float t = 0.021;
            colour = mix(uBase, uLine, past(min(h + t * 1.5, -h - t * 0.55)));
            colour = mix(colour, uWave, past(min(h + t * 0.5, t * 0.45 - h)));
            colour = mix(colour, sun, past(min(h - t * 0.5, t * 1.45 - h)));
            float nose = az - 0.05 * smoothstep(-1.05, -0.45, x);
            if (x < -0.44 && way.y > 0.55) { colour = uBase; }
            if (x > 0.12 && y > 0.17) colour = uWave;`,
        side: '!(az < 0.07 && x < 0.14)', top: 'x < -0.3',
        detail: `
            gap = max(seam(x + 0.44 + az * 0.4) * step(-0.08, y), seam(y - 0.005 - 0.02 * x) * step(-0.08, x) * step(x, 0.6) * step(az, 0.2) * step(0.15, abs(way.z)));
            gap = max(gap, seam(x + 0.665));
            under = -0.182; under = mix(under, -0.03, smoothstep(0.56, 0.68, x));
            inside = max(past(0.075 - az) * past(x + 0.17) * past(0.115 - x) * step(y, 0.063), past(1.0 - length(vec2(vAt.z / 0.021, (y - 0.215) / 0.028))) * step(x, 0.16) * step(way.x, 0.2));
            inside = max(inside, deep * step(-0.25, x) * step(x, 0.3) * step(0.12, az) * step(y, -0.004));`,
        trim: 'if (tag > 2.5 && x > 0.0) { float t = y + (x - 0.84) * 0.5; colour = mix(colour, uLine, past(min(t - 0.0, 0.024 - t))); colour = mix(colour, uWave, past(min(t - 0.03, 0.054 - t))); colour = mix(colour, vec3(0.89, 0.42, 0.02), past(min(t - 0.06, 0.084 - t))); } else if (tag > 2.5 && az > 0.31) colour = mix(colour, uWave, past(-0.12 - y));',
    },
    classic: {
        base: 0xf2ab04, wave: 0x0b3a21, line: 0xf3ead6, accent: 0x0b3a21, rim: 0xb9bdc4, band: 0x111111, plate: 0xf2ab04,
        // 노랑에 짙은 초록 줄과 코 테두리
        body: `
            colour = uBase;
            if (way.y > 0.05) { float stripe = 0.036 - az; colour = mix(colour, uLine, past(stripe + 0.006)); colour = mix(colour, uWave, past(stripe)); }
            float ring = -0.845 - x - 0.25 * (y + 0.03);
            colour = mix(colour, uLine, past(ring + 0.009)); colour = mix(colour, uWave, past(ring));`,
        side: 'abs(x) < 0.33 && az > 0.12', top: 'x < -0.3',
        detail: `
            gap = max(seam(x + 0.29), seam(x - 0.37)); gap = max(gap, seam(y - 0.045) * step(-0.8, x) * step(x, -0.29) * step(0.2, abs(way.z)));
            gap = max(gap, seam(x - 0.76));
            float rivet = length(vec2(fract(x / 0.024) - 0.5, (y - 0.052) / 0.024)); if (abs(way.z) > 0.2 && x > -0.8 && x < -0.3) gap = max(gap, 0.6 * (1.0 - smoothstep(0.06, 0.1, rivet)));
            vec2 gill = vec2(x - 0.52, az - 0.07);
            if (way.y > 0.35 && abs(gill.x) < 0.09 && abs(gill.y) < 0.032) slits = louvre(gill, 0.026, 0.075);
            under = -1.0;
            inside = max(past(0.104 - az) * past(x - 0.035 - az * az * 4.0) * past(0.32 - x) * step(y, 0.056), past(1.0 - length(vec2(vAt.z / 0.104, (y + 0.049) / 0.053))) * step(x, -0.905) * step(way.x, 0.2));`,
        trim: '',
    },
};
