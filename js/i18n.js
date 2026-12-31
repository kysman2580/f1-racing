// 화면 언어. 영어 원문이 곧 열쇠이고, 번역이 없으면 영어가 그대로 나온다.
const KEY = 'race_lang';

const KO = {
    // 첫 화면
    'How to play': '게임 방법', 'Leaderboard': '리더보드', 'Feedback · Bug · Idea': '후기 · 버그 · 아이디어',
    'Formula racing': '포뮬러 레이싱', 'simulator': '시뮬레이터',
    'Formula racing at Spa and on a night circuit by the sea, with qualifying, pit stops and overtake mode. Free in your browser.':
        '스파와 바닷가 야간 서킷을 달리는 포뮬러 레이스. 예선과 피트스톱까지 설치 없이 무료예요.',
    'Nickname': '닉네임', 'Nickname, 3 to 12 characters': '닉네임, 3~12자', 'Join race': '레이스 참가', 'Hide the address bar': '주소창 숨기기',
    'Fastest laps': '가장 빠른 랩', 'Loading…': '불러오는 중…', 'Terms of Service': '이용약관', 'Privacy Policy': '개인정보처리방침', 'Credits': '제작 정보',
    'Track: 1992 Spa Francorchamps by Dave Love SketchFab (CC-BY-4.0) ·': '서킷: 1992 Spa Francorchamps by Dave Love SketchFab (CC-BY-4.0) ·',
    'Your best lap: ': '내 최고 랩: ', ' in {car}': ' ({car})',
    'No laps submitted yet. Set the first one.': '아직 등록된 기록이 없어요. 첫 기록을 남겨 보세요.',
    'The leaderboard is not available right now.': '지금은 리더보드를 불러올 수 없어요.',
    'Nickname must be 3–12 characters.': '닉네임은 3~12자로 입력해 주세요.',
    'Spaces and special characters are not allowed.': '띄어쓰기와 특수문자는 쓸 수 없어요.',
    'Loading the circuit… {percent}%': '서킷 불러오는 중… {percent}%', 'Preparing the circuit…': '서킷 준비 중…', 'Loading vehicle & track…': '차량과 서킷을 불러오는 중…',
    'Load failed. Refresh (F5) to retry.': '불러오지 못했어요. 새로고침(F5)해 주세요.',
    'Turn your phone sideways to race.': '휴대폰을 가로로 돌려 주세요.',
    // 설치 안내
    'Play in full screen': '전체 화면으로 하기', 'Got it': '확인',
    'Your nickname and best laps start fresh there, because the iPhone keeps them separate from Safari.': '아이폰은 Safari와 저장 공간이 달라서, 닉네임과 최고 기록은 새로 시작해요.',
    // 도움말
    'How to Play': '게임 방법', 'Controls': '조작', 'Rules': '규칙', 'Race': '레이스', 'Close': '닫기',
    'Drift: brake and steer together above 100 km/h. Slipstream: follow close behind a rival for extra speed.': '드리프트: 100 km/h 이상에서 브레이크와 조향을 함께 하세요. 슬립스트림: 앞차 바로 뒤에 붙으면 더 빨라져요.',
    '{n} laps': '{n}랩', 'Clear night': '맑은 밤', 'Rainy night': '밤비', 'WINNER!': '우승!', 'FINISH  P{place}': '완주  P{place}', 'Press any key to skip': '아무 키나 누르면 넘어가요', 'Tap to skip': '화면을 누르면 넘어가요',
    'TRACK LIMITS · Warning {n}/{of}': '트랙 이탈 · 경고 {n}/{of}',
    'LAP DELETED · Track limits': '이번 랩 기록 삭제 · 트랙 이탈',
    'LAP DELETED · Go again': '기록이 삭제됐어요. 한 바퀴 더 달려요',
    'LAP DELETED': '트랙 이탈로 이 랩은 기록되지 않아요',
    '+{n}s PENALTY · {why}': '페널티 +{n}초 · {why}',
    'Track limits': '트랙 이탈',
    'Cutting the track': '코스 질러가기',
    'False start': '부정 출발',
    'Overtaking under yellow': '사고 구간에서 추월',
    'Five second penalty. We can serve it at the pit stop.': '5초 페널티예요. 피트에 들어가면 그때 치를 수 있어요.',
    'Five second penalty. It is added to our finish time.': '5초 페널티예요. 완주 시간에 더해져요.',
    'Yellow flag! A car has spun ahead. No overtaking.': '조심! 앞에 스핀한 차가 있어요. 추월하면 안 돼요.',
    '{name} has spun. Watch for yellow flags.': '{name}, 스핀했어요. 그 근처에서는 추월하면 안 돼요.',
    'YELLOW FLAG · Let {name} back past': '추월 금지 구간 · {name}에게 자리를 돌려주세요',
    'Position returned': '자리를 돌려줬어요',
    'YELLOW FLAG · No overtaking': '사고 주의 · 추월 금지',
    'GREEN FLAG': '이제 추월 가능',
    'Serving a {n}s penalty': '{n}초 페널티 수행',
    'Includes a {n}s penalty': '페널티 {n}초 포함',
    'The car follows the road by itself. Drag anywhere to move it sideways, and let go to drift back to the racing line. Arrows, a wheel and tilt are in the pause menu.': '차가 길을 따라 스스로 돌아요. 화면 아무 데나 좌우로 끌면 그만큼 옆으로 움직이고, 놓으면 주행 라인으로 돌아와요. 방향키, 핸들, 기울이기는 일시정지 화면에서 골라요.',
    'Straightens the car along the road when you let go. Turn it off for full control.': '손을 떼면 차를 길과 나란히 세워 줘요. 모두 직접 하려면 끄세요.',
    'Steer by': '조향 방법', 'Wheel': '핸들', 'Arrows': '방향키', 'Tilt': '기울이기', 'Steering help': '조향 도움', 'Tilt is not available. Using drag instead': '이 기기에서는 기울이기를 쓸 수 없어 끌기로 바꿨어요',
    'It is automatic. Choose Pedal in the garage to press it yourself.': '자동으로 밟아요. 직접 밟으려면 차고에서 페달을 고르세요.',
    'Steer': '조향', 'Brake': '브레이크',
    'The car slows for corners by itself. Brake later than it does by choosing Manual, or press the pedal any time to slow down more.': '코너 앞에서 알아서 속도를 줄여요. 더 늦게 밟아 빨라지고 싶으면 제동을 수동으로 바꾸세요. 페달은 언제든 밟을 수 있어요.', 'Braking': '제동', 'Drag': '끌기',
    'Hold it on the straights for extra speed while the battery lasts.': '직선에서 누르고 있으면 배터리가 남은 동안 더 빨라져요.',
    'One qualifying lap sets your grid position, then beat the field.': '예선 한 바퀴로 출발 순서를 정하고 상대 차들과 겨뤄요.',
    'Drive alone against the ghost of your best lap. Only these laps can go on the leaderboard.': '내 최고 랩의 고스트와 함께 혼자 달려요. 리더보드에는 이 기록만 올릴 수 있어요.',
    'Map': '지도', 'The arrow shows the next corner. Red means brake now. Tap the map to see the whole circuit.': '화살표가 다음 코너예요. 빨간색이면 지금 브레이크예요. 지도를 누르면 서킷 전체가 보여요.',
    'Drift, slipstream': '드리프트, 슬립스트림', 'Brake and steer together above 100 km/h to drift. Follow close behind a rival for extra speed.': '100 km/h 이상에서 브레이크와 조향을 함께 하면 미끄러져요. 앞차 바로 뒤에 붙으면 더 빨라져요.',
    'Overtake mode': '추월 모드',
    'Finish a sector within one second of the car ahead and your ERS is stronger for four seconds.': '섹터가 끝날 때 앞차와 1초 안이면 ERS가 4초 동안 더 강해져요.',
    'Pit stops': '피트스톱',
    'Tyres wear out in 5-lap races. Turn right into the pit lane after the last corner and pick a fresh set. The car drives itself.': '5랩 레이스에서는 타이어가 닳아요. 마지막 코너를 나와 오른쪽 피트 레인으로 들어가 새 타이어를 고르세요. 운전은 자동이에요.',
    'Blue wet tyres are faster on a wet track.': '젖은 노면에서는 파란 빗길 타이어(웨트)가 빨라요.',
    'Vehicles': '차량',
    'All five are free. Each one trades top speed, cornering and acceleration differently.': '다섯 대 모두 무료예요. 최고 속도, 코너, 가속이 서로 달라요.',
    'Go when the lights go out. Moving early costs five seconds in a race, and restarts qualifying and Time Attack.': '신호등이 모두 꺼지면 출발하세요. 먼저 움직이면 레이스에서는 5초 페널티를 받고, 예선과 타임어택은 다시 시작해요.',
    'Keep at least one wheel inside the white lines. A race gives you a few warnings, then five seconds each time. In qualifying and Time Attack the lap is deleted.': '바퀴 하나는 흰 선 안에 있어야 해요. 레이스에서는 몇 번 경고한 뒤 이탈할 때마다 5초를 더하고, 예선과 타임어택에서는 그 랩의 기록이 삭제돼요.',
    'Yellow flag': '사고 주의(황색기)',
    'A car has stopped ahead. Do not overtake until you are past it, or give the place back.': '앞에 멈춘 차가 있어요. 지날 때까지 추월하면 안 되고, 했다면 자리를 돌려주세요.',
    'Grass': '잔디',
    'Off the track your speed is limited and grip is reduced.': '코스를 벗어나면 속도가 제한되고 미끄러워져요.',
    'Sector layout (S1, S2, S3)': '섹터 구간 (S1, S2, S3)',
    // 후기
    'Your feedback helps us improve the service.': '보내 주신 의견은 게임을 고치는 데 쓰여요.', 'Review': '후기', 'Bug Report': '버그 신고', 'Idea': '아이디어',
    'Enter your message...': '내용을 입력해 주세요', 'Email or nickname (optional)': '이메일이나 닉네임 (선택)', 'Country / Region': '국가 / 지역', 'Country / Region (optional)': '국가 / 지역 (선택)',
    'South Korea': '대한민국', 'United States': '미국', 'Japan': '일본', 'China': '중국', 'Other': '기타', 'Send': '보내기',
    'Please enter your message.': '내용을 입력해 주세요.', 'Sent. Thank you for your feedback.': '보냈어요. 의견 고맙습니다.',
    'Send failed. Please try again later.': '보내지 못했어요. 잠시 후 다시 시도해 주세요.', 'Could not connect. Please check your network.': '연결하지 못했어요. 네트워크를 확인해 주세요.',
    // 차고
    'Back': '뒤로', 'Top speed': '최고 속도', 'Cornering': '코너링', 'Acceleration': '가속',
    'Mode': '모드', 'Race vs AI': 'AI 레이스', 'Time Attack': '타임어택', 'Easy': '쉬움', 'Normal': '보통', 'Hard': '어려움', 'Laps': '랩 수',
    'Weather': '날씨', 'Clear': '맑음', 'Rain': '비', 'Night rain': '밤비', 'Changeable': '소나기', 'Wet': '웨트',
    'Rain is coming in the next half lap. Think about wet tyres.': '반 바퀴 안에 비가 와요. 빗길 타이어를 생각하세요.', 'Rain is coming in the next half lap. Brake earlier.': '반 바퀴 안에 비가 와요. 브레이크를 일찍 밟으세요.',
    'Here comes the rain. The grip is going.': '비가 내리기 시작했어요. 곧 미끄러워져요.', 'The rain will stop soon. The track dries slowly.': '비가 곧 그쳐요. 노면은 천천히 말라요.', 'The rain has stopped. The track is drying.': '비가 그쳤어요. 노면이 마르고 있어요.',
    'The track is wet. Box for wet tyres!': '노면이 젖었어요. 피트에 들어와 빗길 타이어로 바꿔요!', 'The track is dry enough. Box for dry tyres!': '노면이 충분히 말랐어요. 피트에 들어와 마른 노면 타이어로 바꿔요!',
    'Qualifying': '예선', 'On': '켬', 'Off': '끔', 'Start on': '시작 타이어', 'Soft': '소프트', 'Medium': '미디엄', 'Throttle': '가속', 'Auto': '자동', 'Pedal': '페달',
    'Gears': '변속', 'Manual': '수동', 'Racing line': '주행 라인', 'Steering': '조향 감도', 'Low': '낮음', 'High': '높음',
    'Start': '출발', 'Start race': '레이스 시작', 'Free': '무료', 'Unlocked': '사용 가능', 'Not on sale': '판매 안 함', 'Not on sale right now': '지금은 판매하지 않아요',
    '{price}, one-time purchase': '{price}, 한 번만 결제', 'Buy for {price} with PayPal': 'PayPal로 {price} 결제',
    'Bruiser': '몸싸움', 'Pushes rivals aside and barely slows down in contact': '상대를 밀어내고, 부딪혀도 거의 느려지지 않아요',
    'Big battery': '대용량 배터리', 'ERS lasts twice as long and recharges twice as fast': 'ERS가 2배 오래가고 2배 빨리 충전돼요',
    'The fastest car on the straights': '직선에서 가장 빨라요', 'Downforce': '다운포스', 'Carries the most speed through corners': '코너에서 속도를 가장 잘 지켜요',
    'Circuit': '서킷', 'Spa': '스파', 'Coast': '해안', 'Heading to Spa': '스파 서킷으로 이동 중', 'Heading to the Coast': '해안 서킷으로 이동 중',
    'Regeneration': '회생 충전', 'ERS recharges three times as fast': 'ERS가 3배 빨리 충전돼요',
    'Slingshot': '새총', 'Slipstream pulls twice as hard': '앞차 뒤에 붙으면 2배로 빨려 들어가요',
    'Old school': '클래식', 'Gains more from slipstream and keeps its speed in contact': '앞차 뒤에서 더 빨라지고, 부딪혀도 덜 느려져요',
    'Launch': '순간 가속', 'The quickest off the line and out of corners': '출발과 코너 탈출이 가장 빨라요',
    'Failed to load vehicle. Refresh (F5) and try again.': '차량을 불러오지 못했어요. 새로고침(F5)해 주세요.',
    'Failed to load vehicle or track. Refresh (F5) and try again.': '차량이나 서킷을 불러오지 못했어요. 새로고침(F5)해 주세요.',
    // 구매
    'You get this one vehicle, usable in your browser after payment. One-time price in USD, no subscription. Full refund within 7 days of purchase.': '결제하면 이 차량 한 대를 브라우저에서 쓸 수 있어요. 미국 달러로 한 번만 결제하며 구독이 아닙니다. 구매 후 7일 안에는 전액 환불됩니다.',
    'Already purchased?': '이미 구매하셨나요?', "Already purchased? Enter the email you used at checkout. We'll send a one-time login link to unlock the paid vehicle in this browser.": '결제할 때 쓴 이메일을 입력하면, 이 브라우저에서 차량을 쓸 수 있는 일회용 링크를 보내 드려요.',
    'Email used at checkout': '결제할 때 쓴 이메일', 'Get link': '링크 받기', 'Opening PayPal…': 'PayPal 여는 중…', 'Checking…': '확인 중…',
    'Could not open the checkout. You have not been charged.': '결제창을 열지 못했어요. 결제되지 않았습니다.',
    '{car} is now unlocked in this browser.': '이제 이 브라우저에서 {car}을(를) 쓸 수 있어요.', 'Activation failed. Please check your network.': '활성화하지 못했어요. 네트워크를 확인해 주세요.',
    'The payment was not completed. If PayPal shows a charge, contact us through Feedback.': '결제가 완료되지 않았어요. PayPal에 결제 내역이 있다면 후기 메뉴로 알려 주세요.',
    'Payment complete.': '결제가 완료됐어요.', '{car} is unlocked in this browser.': '이 브라우저에서 {car}을(를) 쓸 수 있어요.',
    'To unlock it in another browser, use “Already purchased?” with your PayPal email.': '다른 브라우저에서는 “이미 구매하셨나요?”에 PayPal 이메일을 입력하세요.',
    'Please enter your email.': '이메일을 입력해 주세요.', 'An activation link was sent to your email. Check your inbox.': '이메일로 링크를 보냈어요. 받은편지함을 확인해 주세요.',
    'Click this link to unlock on this device.': '이 기기에서 사용하려면 이 링크를 누르세요.', 'No purchase found for this email.': '이 이메일로 구매한 내역이 없어요.', 'Request failed. Please check your network.': '요청하지 못했어요. 네트워크를 확인해 주세요.',
    // 주행 화면
    'TIME': '시간', 'LAP': '랩', 'CURR': '현재', 'BEST': '최고', 'TYRE': '타이어', 'SECTOR BEST': '섹터 최고', 'Quali': '예선', 'Leader': '선두', 'PIT': '피트',
    'ERS (Shift / E)': 'ERS (Shift / E)', 'SLIPSTREAM': '슬립스트림', 'OVERTAKE {left}': '추월 모드 {left}', 'Ghost {time}': '고스트 {time}', '{delta}s vs best': '최고 기록 대비 {delta}초',
    'Radio': '팀 라디오', 'Submit record': '기록 등록', 'End race': '레이스 종료',
    'Shift/E ERS · Space Upshift · C, 1–4 Camera · L Line · N Map · B Look back · T Back to track · R Restart · M Mute · Esc Pause': 'Shift/E ERS · Space 변속 · C, 1–4 시점 · L 라인 · N 지도 · B 뒤 보기 · T 코스 복귀 · R 다시 시작 · M 음소거 · Esc 일시정지',
    'Drag sideways to move the car': '좌우로 끌면 차가 움직여요', 'Slide to steer': '밀어서 조향', 'GEAR+': '변속', 'BRAKE': '브레이크', 'GAS': '가속', 'Back to track': '코스로 복귀', 'Pause': '일시정지', 'REAR': '뒤',
    'Sound off': '소리 끔', 'Sound on': '소리 켬', 'Racing line on': '주행 라인 켬', 'Racing line off': '주행 라인 끔', 'Choose your view': '시점을 골라 보세요', 'Chase': '기본', 'Far': '멀리', 'Cockpit': '조종석', 'T-cam': '중계 카메라',
    'WRONG WAY': '반대 방향이에요', 'Tap “Back to track”': '“코스로 복귀”를 누르세요', 'Press T to return to the track': 'T를 누르면 코스로 돌아가요',
    'LAP {n}  {time}': '{n}랩  {time}', 'LAP  {time}': '랩  {time}', 'REACTION  {time}s': '반응 시간  {time}초', 'NEW BEST LAP  {time}': '최고 기록!  {time}',
    'QUALIFYING  One lap sets your grid position': '예선  한 바퀴로 출발 순서를 정해요',
    'Disqualified!': '실격!', 'You moved before the lights went out.': '신호가 꺼지기 전에 움직였어요.', 'Restarting...': '다시 시작합니다...',
    // 피트
    'Entry in {n} m, on the right': '입구까지 {n}m, 오른쪽', 'Turning into the pits': '피트로 들어가요', 'Keep right to enter': '지금 오른쪽으로 들어가세요',
    'Choose your tyres': '타이어를 고르세요', 'Box in {n} m': '정비 칸까지 {n}m', 'Waiting for the car ahead': '앞차를 기다리는 중', 'Serving the penalty': '페널티 받는 중', 'Letting a car pass': '지나가는 차를 보내는 중', '{n} laps': '{n}바퀴', 'Best': '추천', 'Hard tyre': '하드', 'PIT EXIT': '피트 출구',
    // 무전
    'Box this lap for fresh tyres. The pit lane is on the right after the last corner.': '이번 랩에 피트로 들어와요. 마지막 코너를 나오면 오른쪽이에요.',
    'The tyres are gone. Be careful in the corners.': '타이어가 다 닳았어요. 코너를 조심해요.',
    'Fastest lap! {time}': '가장 빠른 랩이에요! {time}', '{name} has the fastest lap, {time}.': '{name}, 가장 빠른 랩 {time}.',
    'Overtake mode on. Use ERS to pass {name}.': '추월 모드 켜졌어요. ERS로 {name}, 제쳐요!', '{name} behind has overtake mode. Defend!': '뒤에 {name}, 추월 모드예요. 막아요!',
    '{name} locked up! Go for it!': '{name}, 브레이크 실수! 지금이에요!', '{name} ahead is going into the pits.': '앞차 {name}, 피트로 들어가요.', '{name} behind is going into the pits.': '뒤차 {name}, 피트로 들어가요.',
    '{name} is fighting back on the exit!': '{name}, 탈출에서 되받아쳐요!',
    'Overtakes {n}': '추월 {n}번',
    '{name} is covering the inside. Try the outside.': '{name}, 안쪽을 막고 있어요. 바깥쪽을 노려요.',
    'We are leading the race!': '우리가 선두예요!', 'We are P{place}. {name} is ahead.': '현재 {place}위. 앞차는 {name}.', 'Good move, P{place}.': '좋아요, {place}위!', '{name} is {gap}s ahead.': '앞차 {name}, {gap}초 차이.',
    'We lost a place. P{place}.': '순위를 내줬어요. {place}위.', 'Final lap. Push!': '마지막 랩이에요. 힘내요!', 'Battery is empty. Braking recharges it.': '배터리가 비었어요. 브레이크를 밟으면 충전돼요.',
    // 일시정지, 결과
    'Paused': '일시정지', 'Resume': '계속하기', 'Restart': '다시 시작', 'Skip qualifying': '예선 건너뛰기', 'Change view': '시점 바꾸기', 'Submit best lap': '최고 랩 등록', 'Change vehicle / mode': '차량 / 모드 변경',
    'My best lap': '내 최고 랩', 'Fastest lap': '가장 빠른 랩', 'Overtakes': '추월', 'Places': '순위 변화', 'Penalty': '페널티', 'My lap': '내 기록', 'Pole': '1위', '+{n}s': '+{n}초', 'Race again': '다시 레이스', 'Qualify again': '예선 다시', 'Pole position!': '폴 포지션!', 'You start P{place}': '{place}번째로 출발해요', 'Your lap {time}': '내 기록 {time}', 'Pole {name} {time}': '1위 {name} {time}',
    'You win!': '우승!', 'Finished P{place}': '{place}위로 완주', 'Your best lap {time}': '내 최고 랩 {time}', 'Fastest {name} {time}': '가장 빠른 랩 {name} {time}',
    'Race Over': '주행 종료', 'Submit your best lap to the server?': '최고 랩을 리더보드에 등록할까요?', 'End': '종료', 'Best lap': '최고 랩', 'Only Time Attack laps count for the leaderboard.': '리더보드에는 타임어택 기록만 올릴 수 있어요.',
    'Record submitted.': '기록을 등록했어요.', 'Failed to submit record.': '기록을 등록하지 못했어요.', 'Could not connect to server.': '서버에 연결하지 못했어요.',
    // 리더보드
    'Records · Leaderboard': '기록 · 리더보드', 'Lap time': '랩 타임', 'No records yet.': '아직 기록이 없어요.', 'Complete a race and submit your time!': '타임어택을 완주하고 기록을 올려 보세요!', 'Connection failed.': '연결하지 못했어요.', 'API is not configured.': 'API가 설정되지 않았어요.',
    // 서버가 보내는 말
    'Request failed.': '요청하지 못했어요.', 'Activation failed.': '활성화하지 못했어요.', 'Invalid request.': '잘못된 요청이에요.', 'This lap time is not valid.': '올바른 랩 타임이 아니에요.',
    'This nickname is already taken. Please choose another one.': '이미 쓰고 있는 닉네임이에요. 다른 닉네임을 골라 주세요.', 'Please choose another nickname.': '다른 닉네임을 골라 주세요.', 'This vehicle is not unlocked in this browser.': '이 브라우저에서는 아직 쓸 수 없는 차량이에요.',
    'Too many requests. Please try again in a minute.': '요청이 너무 많아요. 1분 뒤에 다시 시도해 주세요.', 'Daily limit reached. Please try again tomorrow.': '오늘 한도에 도달했어요. 내일 다시 시도해 주세요.', 'Please enter a valid email.': '올바른 이메일을 입력해 주세요.',
    'Paid vehicles are not on sale right now.': '지금은 유료 차량을 판매하지 않아요.', 'Could not start checkout. Please try again later.': '결제를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.', 'Invalid or already used link.': '잘못됐거나 이미 사용한 링크예요.',
    'Please read and accept the current terms. Reload the page if you already did.': '현재 약관을 읽고 동의해 주세요. 이미 동의했다면 새로고침해 주세요.',
    'If this email has a purchase, we sent an activation link to it. If nothing arrives in a few minutes, check spam or contact us through Feedback.': '구매 내역이 있는 이메일이면 링크를 보냈어요. 몇 분이 지나도 오지 않으면 스팸함을 확인하거나 후기 메뉴로 알려 주세요.',
};

/** 문장 안에 태그가 섞인 곳: data-t="이름"인 요소의 내용을 통째로 바꾼다. */
const KO_HTML = {
    install1: 'Safari에서 <b>공유</b> 버튼 <span aria-hidden="true">⬆︎</span>을 누르세요.',
    install2: '<b>홈 화면에 추가</b>를 고르고 <b>추가</b>를 누르세요.',
    install3: '홈 화면에서 <b>Race</b>를 여세요.',
    drive: '<kbd>↑</kbd> 또는 <kbd>W</kbd> 가속 · <kbd>↓</kbd> 또는 <kbd>S</kbd> 브레이크 / 후진',
    steer: '<kbd>←</kbd><kbd>→</kbd> 또는 <kbd>A</kbd><kbd>D</kbd> 조향',
    ers: '<kbd>Shift</kbd> 또는 <kbd>E</kbd> ERS 가속. 브레이크를 밟으면 배터리가 충전돼요.',
    gear: '<kbd>Space</kbd> 수동 변속에서 단수 올리기 (8단). 내리는 것은 자동이에요. 직접 일찍 올리면 자동보다 가속이 빨라요.',
    keys: '<kbd>C</kbd> 다음 시점 · <kbd>1</kbd>–<kbd>4</kbd> 시점 고르기 · <kbd>B</kbd> 뒤 보기 (누르는 동안) · <kbd>L</kbd> 주행 라인 · <kbd>N</kbd> 지도 · <kbd>T</kbd> 코스 복귀 · <kbd>R</kbd> 다시 시작 · <kbd>M</kbd> 음소거 · <kbd>Esc</kbd> 일시정지',
    phone: '<b>휴대폰</b>: 차가 길을 따라 스스로 돌고, 화면을 끌면 옆으로 움직여요. 브레이크와 ERS는 오른쪽에 있어요. 가속은 자동이고, 페달로 바꿀 수도 있어요.',
    pad: '게임패드: 오른쪽 / 왼쪽 트리거로 가속 / 브레이크, 왼쪽 스틱으로 조향, <kbd>A</kbd> 변속, <kbd>X</kbd> ERS.',
    agree: '<a href="terms.html" target="_blank">이용약관</a>과 <a href="terms.html#refunds" target="_blank">환불 정책</a>을 읽었으며 동의합니다. (영문)',
    hard: '하드',
    laps5: '5 <small>+ 피트스톱</small>',
};

const read = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
export let lang = (new URLSearchParams(location.search).get('lang') || read()) === 'ko' ? 'ko' : 'en';

/** t('Hello {name}', { name }) */
export function t(text, values) {
    const out = lang === 'ko' ? KO[text] ?? text : text;
    return values ? out.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all) : out;
}

const originals = new Map(); // 텍스트 노드 → { en, shown }
const htmlOriginals = new Map();
const ATTRIBUTES = ['placeholder', 'aria-label'];

/** 문서에 적혀 있는 글자를 지금 언어로 바꾼다. 스크립트가 그 사이 바꾼 글자는 건드리지 않는다. */
export function translatePage(root = document.body) {
    document.documentElement.lang = lang;
    if (lang === 'ko') window.koreanFont?.();
    for (const el of root.querySelectorAll('[data-t]')) {
        if (!htmlOriginals.has(el)) htmlOriginals.set(el, el.innerHTML);
        el.innerHTML = lang === 'ko' ? KO_HTML[el.dataset.t] : htmlOriginals.get(el);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, node => node.parentElement.closest('script, style, [data-t], #startBoardList, #recordsList, #tower') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    while (walker.nextNode()) {
        const node = walker.currentNode, saved = originals.get(node);
        const en = saved && saved.shown === node.data ? saved.en : node.data;
        const key = en.replace(/\s+/g, ' ').trim();
        if (!KO[key]) continue;
        node.data = lang === 'ko' ? en.replace(/\S[\s\S]*\S|\S/, () => KO[key]) : en;
        originals.set(node, { en, shown: node.data });
    }
    for (const name of ATTRIBUTES) {
        for (const el of root.querySelectorAll('[' + name + ']')) {
            const store = 'en' + name.replace(/\W/g, '');
            const en = el.dataset[store] ?? el.getAttribute(name);
            if (!KO[en]) continue;
            el.dataset[store] = en;
            el.setAttribute(name, t(en));
        }
    }
}

translatePage(); // 로딩 화면부터 바로 보이게

export function setLanguage(value) {
    lang = value;
    try { localStorage.setItem(KEY, value); } catch (e) {}
    translatePage();
}
