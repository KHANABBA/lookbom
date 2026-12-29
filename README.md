# LOOKBOM · 룩봄 v14

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#customer) · [미용실](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon) · [함께 써보기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#both) · [헤어 시뮬레이터](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/hair-lab.html)

팀원 최신 시안을 실제 고객 앱·미용실 플랫폼에 반영했습니다. 내 사진으로 스타일을 준비하고 상담 카드 전달, 답장, 확정, 취소/다시 상담, 시술 기록까지 이어서 확인하세요. 상단 **함께 써보기**는 양쪽 실제 화면을 연결합니다. 하단 메뉴는 사용자 선호대로 아이콘만 표시합니다.

**처음 볼 파일:** [최신 인계](LOOKBOM_START_HERE.md) · [개발자 안내](LOOKBOM_개발자_인계.md) · [현재 상태](LOOKBOM_integration_status.json) · [앱 소스](LOOKBOM_interactive) · [검증 범위](LOOKBOM_interactive/VALIDATION.md). 과거 버전 문서보다 이 v14 안내를 우선하세요.

Node24에서 `LOOKBOM_interactive/`의 `npm ci` → `npm run check` → `npm test` → `npm run build` → `npm start`로 실행합니다.

자동218검사·빌드와 실제 UI11단계/별도 큐4검사를 통과했습니다. 상담·알림·매장 신청·사진은 같은 브라우저/기기의 로컬 기능이며 실제 계정 인증·SMS·교차기기 서버·자동 서버 삭제는 미구현입니다. 사진 AI는 기존 별도 로그인/동의/유료 API 설정을 사용하며 이번 새 유료 호출은0회입니다.

운영 헤어 코드는 변경하지 않았고 실험 측면 모델은 비활성입니다. 완전한 자연스러운 헤어 교체와 실제 스마트폰 품질/권한/속도/발열 검증은 미완입니다.

Site 배포 소스: `591b00d174216e6925667f38caa5e5ee836de7d6`. 공동 저장소 main의 앱 소스는 배포 소스와 전수 대조하며, CI 결과와 검증 커밋은 상태 JSON과 GitHub Actions에서 확인합니다. [협업 방법](CONTRIBUTING.md) · [Drive 제출](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD). 비밀·개인 얼굴·설치 의존성은 공유하지 마세요.

Node24 Linux의 검증 커밋 `7f4abb0c51015ec728c3446bfa76dfa50f911dcb`에서 자동218검사·빌드와 기존 작성 도구 검사가 통과했습니다. [CI 결과](https://github.com/KHANABBA/lookbom/actions/runs/52477296472). 이후 인계 메타데이터 변경은 앱 파일을 바꾸지 않습니다.
