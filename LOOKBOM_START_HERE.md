# 룩봄 v12 · 개발·테스트 인계

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객/미용실 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [공동 소스](https://github.com/KHANABBA/lookbom)

Site v12 소스: 565a8c0cebd99f2c21ec782f5c8433e43957aa4e. 검증된 배포: appgdep_6b333a19302881918b2360038353c9d3. 공개 범위는 기존 public을 유지했습니다.

여섯 스타일 모발 경계 RGB 보정과 한글 조합 입력·첫 클릭·버튼 글색·실제 스타일 기준 필터를 개선했습니다. 곡면 표현·자세 안정화·관찰 배경 정리·촬영 일관성을 유지했습니다. 주변색 추정 제거는 기본 경로에서 제외했고, 움직이는 귀/두상을 보수적으로 보호합니다. 키나 유료 API 없이 실시간 체험할 수 있습니다.

자동 186개 검사, 실제 SDK의 정적12조건·VIDEO36프레임 A/B, 원본 복귀, 얼굴/목 보호, 촬영/종료를 확인했습니다. 분석은 긴 변960px, 저장은1536px까지이며 확대 출력이 추가 모발 디테일을 뜻하지 않습니다.

완전한 기존 머리 제거·숨겨진 목/옷 복원·모든 각도의 자연스러움은 미완입니다. 짧은 헤어 아래 원래 긴 머리와 작은 메시 경계가 남습니다. 실제 스마트폰 권한/얼굴/속도/발열은 추가 검증이 필요합니다. 별도 사진 AI 크레딧 문제는 해소하지 않았으며 유료 호출0회입니다.

## 최신 팀 시안과 구현 범위

12월29일 시안은 고객20/매장11화면이며 로그인·사진 보관30일·홍보 철회·알림은 데모/설계입니다. 실제 OAuth/SMS/교차기기 서버·자동삭제는 아직 없습니다. 7개 버그 제보 중 입력/클릭/글색/필터를 개선했고, 앞머리/컬러 메모 누적과 매장 이름/ID 연결은 후속 항목입니다. 실제 OS 키보드/전체 앱 shell과 달리 이번 360px 검사는 실제 mountCustomer/store/CSS에 주입 서비스 컨텍스트와 DOM 이벤트를 사용했습니다.

## 직접 실행

Node24에서 LOOKBOM_interactive 폴더를 열고 npm ci, npm run check, npm test, npm run build, npm start 순서로 실행합니다. 개발 주소는 http://localhost:4173 입니다. 스마트폰 카메라는 위 HTTPS 앱을 Chrome/Safari에서 직접 여세요. 권한 차단을 우회하지 않습니다.

원하는 스타일을 선택해 실시간 헤어 카메라를 켭니다. 정면과 작은 이동부터 확인하고 헤어/원본 비교, 여섯 스타일 전환, 촬영·보관함을 검사하세요. 긴 머리→단발의 잔상은 알려진 미완 항목입니다. 문제가 생기면 기기/브라우저, 스타일, 움직임과 동의받은 익명 예시를 별도로 남겨주세요. 개인 얼굴이나 API 키를 공개 GitHub/Drive 제출에 넣지 마세요.

상담/사진은 같은 브라우저 localStorage/IndexedDB 기반 프로토타입입니다. 실제 매장 간 동기화·예약·결제 기능은 아닙니다. Drive 제출 원본을 보존하고 검토·검증 후 배포합니다. 30분 자동 작업은 새 제출이 없어도 미완료 핵심 개발을 이어갑니다.

## 근거와 복구

LOOKBOM_interactive/VALIDATION.md 및 tools/browser-qa/evidence/headless-v12.json, v12 정적/움직임 비교 이미지를 참고하세요. 이전 정상 v11 source 243a89173aa1d600364acda401e9bd3614e161b5, saved version appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_f61080a652c48191990a03012c8c637c를 보존했습니다. 운영 복구는 권한 있는 소유자가 그 저장 버전을 배포합니다. 원본·비밀 환경·공개 권한은 변경하지 않습니다.
