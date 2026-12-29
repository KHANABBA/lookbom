# LOOKBOM · 룩봄 v13

방문 전 헤어스타일을 준비하고 미용실과 상담하는 앱·플랫폼 공동 소스입니다.

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [전체 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [시뮬레이터](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/hair-lab.html) · [인계](LOOKBOM_개발자_인계.md)

카메라 없는 합성 두상에서 여섯 참조 헤어와 각도를 확인하는 시뮬레이터를 제공합니다. 자체 옆·뒤 모발 후보는 품질 미달로 비활성화했고 기존 실시간 기본 렌더를 유지합니다. 자동 197검사·실제 SDK 합성 입력 검증과 알려진 자세 시뮬레이터를 기록했습니다.

**완전한 헤어 교체·숨겨진 머리/피부/옷 복원은 미완이며 기존 긴머리와 겹침이 남을 수 있습니다. 실제 스마트폰 품질·권한·성능·발열은 미검증입니다.**

Node24에서 LOOKBOM_interactive의 npm ci → npm run check → npm test → npm run build → npm start로 시작하세요. 실시간 기본 기능은 API 키가 필요하지 않고 별도 사진 AI 비용·설정은 분리됩니다.

v4 팀 시안은 정적 검토만 마쳤으며 앱 미반영입니다. 실제 로그인·SMS/알림·서버 사진 보관/자동삭제·하루3회 제한을 새로 구현한 것은 아닙니다. 상담과 사진은 같은 브라우저 프로토타입입니다.

[Drive 제출](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD) 또는 Fork/PR로 협업합니다. 개인 얼굴·비밀·의존성·브라우저 상태는 공유하지 마세요.

Site v13 source: 79fc7d9a50370dac0a279153be8f103f9457bde4. 최신 상태는 LOOKBOM_integration_status.json, 상세 검증은 앱 VALIDATION.md에 있습니다.

검증 소스6da2e8905f7cb06217e1c3eb31ff69b1e3232ebd의 Node24 Linux CI가197개 검사·구문·빌드를 통과했습니다. [CI 결과](https://github.com/KHANABBA/lookbom/actions/runs/52459981103). 자체 측면 모델은 계속 미출시이며 [검증 한계](tools/browser-qa/evidence/v13-fixture-limitations.json)를 참고하세요.
