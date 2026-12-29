# 룩봄 v13 · 개발·테스트 인계

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객/미용실 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [헤어 시뮬레이터](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/hair-lab.html) · [공동 소스](https://github.com/KHANABBA/lookbom)

배포 소스: 79fc7d9a50370dac0a279153be8f103f9457bde4. 저장 버전: appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_e8ae4360eba0819196e28be7af3b1f41. 배포 ID: appgdep_6b3349f630d88191b3694d531251d0f7. 기존 공개 범위를 유지합니다.

카메라 없이 회색 합성 두상에서 여섯 참조 헤어와 각도를 확인하는 시뮬레이터를 공개합니다. 자체 옆·뒤 모발 후보는 커튼 같은 표현과 strict 겹침 기준 미달로 공개 기능에서 차단했습니다. SIDE_BACK_PREVIEW_ENABLED=false를 유지하고 기존 실시간 기본 렌더를 보존합니다.

자동 197개 검사·구문·빌드와 실제 SDK/합성 입력 검증 결과는 LOOKBOM_interactive/VALIDATION.md 및 tools/browser-qa/evidence/headless-v13.json에 있습니다. 알려진 자세 시뮬레이터는 통제된 입력과 렌더를 비교하는 도구이며 실제 스마트폰이나 숨겨진 머리 정답이 아닙니다. 증거 이미지 6개를 함께 보존합니다.

**완전한 자연스러운 머리 교체는 미완입니다.** 기존 긴머리와 겹침, 작은 메시 경계, 숨겨진 두상·귀·목·옷 복원, 모든 각도와 실제 시술 결과는 해결되지 않았습니다. 실제 스마트폰 전면 카메라·사용자 얼굴·속도·발열도 미검증입니다. 저장 결과 확대는 추가 모발 디테일 생성이 아닙니다.

실시간 체험에는 API 키가 필요하지 않습니다. 별도 사진 AI에는 서버 전용 키와 유효한 크레딧이 필요하고 이번 유료 API 호출은0회입니다. 키·토큰·개인 얼굴 사진·브라우저 프로필을 공개 소스나 제출 폴더에 넣지 마세요.

Node24에서 LOOKBOM_interactive 폴더의 npm ci → npm run check → npm test → npm run build → npm start로 실행합니다. 개발 주소는 http://localhost:4173 입니다. 실제 카메라는 HTTPS 앱을 휴대폰 Chrome/Safari에서 직접 열고 허용하세요. 권한이나 앱 내 브라우저 제한을 우회하지 않습니다.

팀 v4 시안(개발 문서12/안내11)의 매장 등록·승인·상담 취소는 정적 검토와 보존만 마쳤으며 앱 미반영입니다. 실제 계정/OAuth/SMS/알림톡/교차기기 서버·하루3회 제한·자동 사진 삭제는 구현하거나 준수 중이라고 표시하지 않습니다. 현재 상담·사진은 같은 브라우저의 localStorage/IndexedDB 프로토타입이며 실매장 동기화·예약·결제가 아닙니다.

이전 배포/CI는 LOOKBOM_integration_status.json의 previousDeployment/previousVerification에 보존합니다. 새 공유 저장소 CI 상태는 아래 JSON을 따릅니다. 문제가 생기면 권한 있는 소유자가 보존된 이전 저장 버전으로 복구합니다.

검증 소스6da2e8905f7cb06217e1c3eb31ff69b1e3232ebd의 Node24 Linux CI가197개 검사·구문·빌드를 통과했습니다. [CI 결과](https://github.com/KHANABBA/lookbom/actions/runs/52459981103). 자체 측면 모델은 계속 미출시이며 [검증 한계](tools/browser-qa/evidence/v13-fixture-limitations.json)를 참고하세요.
