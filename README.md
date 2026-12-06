# racing.kysman.com (F1 스타일 3D 레이싱)

원본 소스를 PC에서 찾지 못해, 2026-12-07에 배포된 사이트(https://race.kysman.com)에서 파일을 그대로 받아 복구한 폴더입니다.

## 실행
```
python -m http.server 5401
```
브라우저에서 http://localhost:5401 을 엽니다. (index.html을 더블클릭으로 열면 3D 모델을 불러오지 못합니다.)

## 복구되지 않은 것
- `recorded-path.js`, `og-image.png`: 배포 사이트에도 없는 파일 (원래부터 빠져 있었음)
- 기록·피드백 API 서버(`racing-api.kysman2580.workers.dev`): 별도 Cloudflare Worker라 이 폴더에 없음. Cloudflare 대시보드 > Workers에서 코드를 확인할 수 있습니다.
