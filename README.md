# race.kysman.com (F1 스타일 3D 레이싱)

원본 소스를 PC에서 찾지 못해, 2026-12-07에 배포된 사이트(https://race.kysman.com)에서 파일을 그대로 받아 복구한 폴더입니다.

## 실행
```
python -m http.server 5401
```
브라우저에서 http://localhost:5401 을 엽니다. (index.html을 더블클릭으로 열면 3D 모델을 불러오지 못합니다.)

기록·피드백·결제 API 서버는 별도 비공개 저장소 `racing-api`(Cloudflare Workers)에 있습니다.

## 검사
```
npm test          # 규칙, 피트, AI 레이스, 서킷, 번역과 파일 연결 (몇 초, 설치할 것 없음)
npm install       # 처음 한 번
npm run check     # 크롬으로 두 서킷을 열어 오류, 새는 벽, 억울한 페널티를 찾는다 (약 1분)
```
배포하기 전에 둘 다 통과해야 합니다.

개선 순서와 하지 말아야 할 일은 `IMPROVEMENTS.md`에 있습니다.

## 구조
- `index.html`: 화면, 차량 물리, 랩 판정, 레이스 진행
- `js/track-path.js`: 서킷 도로 메시에서 계산한 레이싱 라인 (AI, 미니맵, 순위 계산에 사용)
- `js/track-line.js`, `js/ai-racers.js`: 경로 계산과 AI 상대 (난이도 수치는 `ai-racers.js`의 `LEVELS`, 드라이버 성격은 `DRIVERS`)
- `css/ui.css`, `js/menu-scene.js`: 메뉴와 주행 화면 디자인, 첫 화면 배경과 차량 쇼룸 카메라
- 예선: 차고에서 레이스를 시작하면 한 바퀴를 혼자 달려 출발 순서를 정한다(`beginEvent` → `finishQualifying` → `startRace`). AI 기록은 `simulateQualifying()`이 실제 주행 규칙으로 계산한다
- `js/tyres.js`, `js/pit-lane.js`, `js/pit-path.js`: 5랩 레이스의 타이어 마모와 피트스톱. 피트에 들어가면 자동으로 달리고 플레이어는 타이어만 고른다. 줄 서기와 합류도 `pit-lane.js`의 `step()`이 정하고, 본선의 차는 `guest()`로 피트 길 위의 자리로 옮겨 함께 본다. AI의 피트 판단은 `ai-racers.js`의 `wantsPit()`
- `js/pit-signs.js`: 피트 입구 안내의 자리 계산(표지판, 바닥 화살표, 화면에 띄우는 남은 거리). 표지판과 바닥 그림은 `js/trackside.js`가 만든다
- `js/stewards.js`: 심판. 트랙 이탈 경고와 5초 페널티, 질러가기, 부정 출발, 황색기 추월, 기록 주행의 랩 삭제. 스파의 실제 노면 폭은 `js/spa-edges.js`(모델에서 잰 값). AI 스핀은 `ai-racers.js`의 `startSpin()`
- `js/director.js`: 중계 카메라(출발 전 그리드 소개, 피트스톱, 결승 장면). 아무 키나 누르면 넘어가고, 움직임 줄이기 설정에서는 나오지 않는다
- `js/pit-people.js`, `js/pit-crew.js`: 피트 크루. 앞의 것은 사람 모형과 역할마다의 세 자세(`ROLES`의 손·발 자리만 고치면 관절은 저절로 맞는다), 뒤의 것은 멈춰 있는 시간에 맞춘 작업 순서
- `js/party.js`: 체커기·불꽃놀이·색종이·관중석 깃발. 물리에는 영향이 없다
- `js/i18n.js`: 화면 언어(영어 기본, 한국어). 영어 원문이 열쇠라서 새 문구는 `t('English')`로 쓰고 `KO`에 번역을 더한다. 태그가 섞인 문장은 `data-t`와 `KO_HTML`. `?lang=ko`로 바로 한국어로 열 수 있다
- `js/race-car.js`: 차 모델 불러오기, 재질, 바퀴 회전과 조향. 도색은 `js/car-liveries.js`가 차 위의 좌표로 칠한다
- `tools/build-car.mjs`: 단면 곡선으로 그린 차체에 정밀 부품을 붙여 `assets/Cars/opt/*.bin`(PC 40000면), `m/`(휴대폰 24000면), `ai/`(상대 차, 9000면에 `LITE=8000,1700`)를 만든다. 차마다의 단면과 부품은 `tools/cars/*.mjs`, 도구는 `tools/car-kit.mjs`, 차체는 `tools/car-hull.mjs`(덩어리 `hull`, 조종석 구멍 `well`, 흡입구 `mouth`, 바닥 `floorPlate`, 바퀴 덮개 `fender`), 부품은 `tools/car-parts.mjs`. 부품의 안팎은 `outward`가 바로잡는다
- 새 차를 더할 때: `tools/cars/`, `CAR_MODELS`·`VEHICLE_STATS`·이름·카드(`index.html`), `car-liveries.js`, `livery-marks.js`, `driver.js`, `cockpit.js`의 `KIT`, `car-traits.js`, 썸네일, 그리고 racing-api `records.js`의 `TOP_KMH`
- `js/cockpit.js`, `js/speed-feel.js`: 조종석(핸들·헤일로, 화면 위에 겹쳐 그림)과 고개 쏠림·떨림·공기 줄기. 시점 위치는 `index.html`의 `MOUNTS`. 움직임 줄이기 설정에서는 떨림을 끈다
- `js/rear-view.js`: 조종석 거울(작은 화면에 몇 프레임마다 한 번 그림)과 `B`를 누르는 동안의 뒤돌아보기
- `js/weather.js`: 비(흐린 하늘, 빗줄기, 물보라, 카메라 물방울). 젖은 노면은 `track-look.js`의 `WET`. 젖음은 0~1 값이라 서서히 바꿀 수 있다. 타임어택은 늘 맑다
- `js/cinema.js`, `js/driver.js`: 비 오는 날의 화면 마무리(빛 번짐, 가장자리 흐림, 색 보정)와 드라이버 헬멧. 밤비의 조명탑은 `weather.js`의 `buildLamps`, 노면에 비치는 불빛은 `track-look.js`의 `LIGHTS`
- `js/livery-marks.js`, `js/livery.js`: 차 번호와 스폰서 글자(모두 지어낸 이름). 앞의 것은 자리와 크기, 뒤의 것은 그림. 차체나 글자를 바꾸면 `test/livery.test.js`가 잘리는 곳을 알려 준다(모형을 재는 도구는 `tools/car-surface.mjs`). `race-car.js`가 옆면과 윗면에 비춰 붙인다. 그림에는 글자가 있는 네모만 담는다(크기 계산은 `js/decal-sheet.js`). 바닥이 긁히는 불꽃은 `js/effects.js`의 `scrape`
- `js/neon.js`: 해안 서킷 코너 바깥의 화살표 전광판과 방호벽 위의 빛나는 띠, 곧은 길의 광고 전광판(자리는 `coast-path.js`의 `straightBoards`)
- `js/onboard.js`, `js/seat.js`: 머리 위 카메라(T캠)에서 보이는 드라이버. 핸들과 손은 1인칭과 같은 것을 차에 붙여 쓴다. `seat.js`의 숫자는 `tools/cars/*.mjs`와 같아야 한다(`test/onboard.test.js`가 견준다). 새 차에는 헬멧·핸들·거울 자리를 함께 적는다
- `js/rumble.js`: 게임패드와 휴대폰의 진동. `js/shapes.js`: 조종석과 드라이버를 빚는 도구
- `js/notices.js`: 잠깐 떴다 사라지는 안내(알림, 구간 기록, 깃발, 시점 이름). 다시 시작할 때와 차고로 갈 때는 모두 index.html의 `clearRace`를 거친다. 경주 동안 켜지는 표시, 소리, 효과를 새로 만들면 여기에서 거두게 한다. 소리를 낼지는 `matchSound` 한 곳에서 정한다
- `js/views.js`: 시점의 순서와, 시점 사이를 옮겨 가는 카메라의 움직임. 떠난 자리를 차 기준으로 기억해 잇는 일은 index.html의 `flyFrom`과 `followFlight`
- `js/outfield.js` · `js/seating.js`: 해안 서킷 방호벽 너머의 관람 데크·정원 조명·빛줄기와, 줄을 맞춘 관중 자리
- `js/park-plan.js`, `js/park.js`: 해안 서킷 코너 안쪽의 공원, 구난 차고지, 중계차 마당, 주차장, 의료 대기소. 앞의 것은 자리, 뒤의 것은 모양이다. 코스를 바꾸면 `test/park.test.js`가 방호벽을 넘는 곳을 알려 준다
- `js/hedge.js`: 공원과 방호벽 뒤의 생울타리(잎 그림과 모양)
- `js/pit-wall.js`: 두 서킷의 팀 지휘석과, 해안 서킷 차고 위층의 불 켜진 라운지
- `js/start-lights.js`: 그리드 앞 코스 위의 출발 신호등
- `js/attract.js`, `js/menu-scene.js`: 첫 화면의 경주 중계와 차고의 카메라. 중계를 시작할 자리는 `js/circuits.js`의 `openings`
- `js/helicopter.js`, `js/flight.js`: 경주를 따라다니는 중계 헬리콥터의 모습과 나는 길. 소리는 `js/engine-audio.js`의 `chopper`
- `js/board-spots.js`: 가드레일 뒤와 모래밭 너머 타이어 벽 앞의 광고판 자리. 구간은 `js/circuits.js`의 `boards`, `runoffs`
- `tools/standing.mjs`, `tools/settle-trees.mjs`: 나무와 표지판이 방호벽을 뚫거나 코스 쪽에 서지 않는지 재는 자(`npm run check`가 쓴다)와, 걸린 스파의 나무를 옮겨 `js/spa-trees.js`를 고쳐 쓰는 도구. 관람 계단이나 방호벽을 바꾸면 다시 돌린다
- `js/fans.js`: 스파 숲길의 나무 관람대와 구경하는 사람들
- `js/verge.js`, `js/sow.js`: 코스 옆에 풀을 심는다. 자리는 `js/verge-map.js`에 있고, 서킷 모델이나 레이싱 라인을 바꾸면 `node tools/measure-verge.mjs`로 다시 잰다
- `js/shade.js`, `js/shade-map.js`: 나무 그림자 지도와 흘러가는 구름 그림자
- `js/forest.js`, `js/crowd.js`: 서킷 모델의 판자 나무를 부피 있는 나무로 바꾸고, 관중석과 방호벽 뒤에 관중을, 가드레일 뒤에 가상 광고판을 놓는다. 물리에는 영향이 없다
- `js/car-traits.js`: 차마다 다른 레이스 전용 능력과 느린 차의 성능 보정. 타임어택은 원래 성능(`VEHICLE_STATS`) 그대로이고, 리더보드에는 타임어택 랩만 올릴 수 있다
- `js/car-contact.js`: 차 크기와 차끼리 겹침 판정. 밀어내기는 `ai-racers.js`의 `contact()`(플레이어)와 `separate()`(AI끼리)
- `js/forecast.js`: 도중에 바뀌는 날씨. 비(`rain`)와 노면의 물기(`road`)를 따로 재고, 접지력은 `js/tyres.js`의 `SOAKED`·`bareGrip`. 타임어택은 늘 맑다. 알린 변화까지 내다본 노면은 `ahead()`, 그것으로 고르는 타이어는 `Tyres.forChange()`
- `js/wall-contact.js`: 벽의 종류(철판·콘크리트·타이어)마다 다른 충격 흡수와 쿵 소리를 낼 때. 불꽃·먼지·자국·조각은 `js/effects.js`의 `wall`·`scuff`·`shatter`, 소리는 `js/engine-audio.js`의 `hit`·`scrape`
- `js/race-control.js`: 통과 시간으로 재는 차 간격, 패스티스트 랩, 추월 모드(섹터 끝에서 앞차와 1초 안이면 4초), 팀 라디오.
- `js/touch.js`, `css/touch.css`: 휴대폰·태블릿 조작과 화면 배치. 휴대폰은 서킷만 가벼운 `scene-m.glb`를 불러오고, 차는 면을 줄인 `opt/m/`을 쓴다
- `js/car-look.js`: 차 밑의 접지 그림자
- `js/circuits.js`: 서킷 목록(스파, 해안)과 출발선·섹터·광고판 자리. `?circuit=coast`로 바로 열 수 있다. 차고에서 바꾸면 페이지를 다시 열지 않고 서킷에 딸린 것만 갈아 끼운다(index.html의 raiseWorld, showWorld). 휴대폰은 메모리 때문에 새로 연다
- `js/coast-path.js`, `js/coast.js`: 코드로 그린 해안 야간 서킷. 꼭짓점과 코너 반지름(`CORNERS`)만 고치면 도로, 벽, AI 라인, 미니맵이 함께 바뀐다. 피트 길은 `pitRoad`, 바깥벽은 `pitEdge`
- `js/track-look.js`: 서킷의 노면·잔디 질감, 타이어 자국, 재질 반사
- `js/sky.js`: 실제 하늘 사진(Poly Haven, CC0)과 햇빛 방향, 차체에 비칠 환경맵
- `js/grove.js`: 여덟 방향 그림으로 그리는 나무와 야자수. 그림과 바닥 사진(`assets/nature/`)은 `tools/bake-nature.mjs`로 만든다 (원본 Poly Haven, CC0)
- `js/trackside.js`, `js/pile.js`: 두 서킷에 함께 쓰는 트랙 옆 소품과, 코드로 모형을 쌓는 도구
- `js/warm-shaders.js`: 셰이더(그림자용까지)를 걸어 두고 화면을 막지 않고 기다린다. 화면이 도는 동안에는 `warmGently`로 두세 개씩 나눠 건다
- `js/rehearsal.js`: 헬리콥터, 비, 조종석처럼 나중에 나올 것을 메뉴와 차고에서 한 점 크기로 미리 그려 둔다. 새 물건을 `scene`에 넣기 전에 `warmGently`와 `rehearse`를 거치게 한다. 빠뜨리면 `npm run check`가 알려 준다
- `js/detail.js`, `js/car-detail.js`: 화면에 작게 보이는 차는 면을 줄인 모형으로 그린다. `js/draw-order.js`: 앞을 가리는 것부터 그려 가려질 땅은 칠하지 않는다. `js/light-chunks.js`: three.js의 빛 계산에서 버려지는 일을 던다(three.js를 올리면 맞는지 확인한다)
- `js/quality.js`: 프레임이 밀리면 화질을 단계적으로(PC와 휴대폰이 따로) 낮추고, 여유가 생기면 다시 올린다. 고른 단계는 다음 접속 때도 쓴다
- 배포: `node tools/pack-site.mjs <폴더>`로 배포용 폴더를 만든다. 코드를 버전별 주소에 두어 옛 파일과 섞이지 않는다
- `js/shadow-casters.js`: 서킷 그림자를 구역마다 합쳐 그리기 호출을 줄인다
- `js/driver-aids.js`: 주행 라인 표시와 ERS 부스트
- `js/collision-grid.js`: 바닥·벽 충돌 검사. 벽을 가로지르면 되돌리는 안전장치는 `index.html`의 `holdInside`
- `js/spa-repairs.js`: 스파 모델에서 가드레일이 끊긴 곳과 빠진 땅을 메운다
- `js/ghost.js`, `js/minimap.js`, `js/effects.js`: 고스트, 미니맵, 연기·스키드 마크
- `js/cockpit.js`, `js/driver-arms.js`: 1인칭 조종석, 핸들, 장갑 낀 손과 팔. 손 모델 `assets/cockpit/driver.bin`은 `node tools/bake-driver.mjs`로 다시 굽는다
- `js/road-wear.js`, `js/crowd.js`: 노면의 고무·제동 자국·덧댄 자리, 관중과 광고판. 새로 깐 구간의 자리는 `repairs`, 이음매와 메운 금은 `pave`가 정한다
- `js/ambience.js`: 관중과 멀리서 달리는 차의 녹음(PC만). 재생 장치를 준비하는 데 2초쯤 걸려 메뉴에 있을 때 `prepare`로 미리 받아 둔다
- `js/engine-voice.js`, `js/engine-audio.js`: V6 터보 엔진음 합성(오디오 스레드), 바람·타이어·상대 차·울림 섞기
- `assets/Cars/opt/`, `assets/map/scene.glb`: 실제로 불러오는 경량 모델. `assets/Cars/kysman/`과 `assets/map/scene.gltf`·`textures/`는 원본 보관용

물리와 랩 타임은 모니터 주사율과 무관하게 1/60초 간격으로 계산합니다.
