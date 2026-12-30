# 현재 릴리스18

[최신 개발 인계](LOOKBOM_v18_개발인계.md)를 먼저 확인하세요. 카메라 준비 중 원본 미리보기 개선을 배포했습니다. 실제 폰·모발 자연스러움은 미검증입니다. 아래는 이전 인계 기록입니다.

<!-- LOOKBOM_CURRENT_UI17_COMPLETED -->
# 현재 기준 — 룩봄 v17 · 기능·CI·공개 UI 확인

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#customer) · [미용실](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon) · [함께 써보기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#both) · [공동 소스](https://github.com/KHANABBA/lookbom) · [검증 CI](https://github.com/KHANABBA/lookbom/actions/runs/52679178923)

최신 기준은 [현재 상태](LOOKBOM_integration_status.json)·[최신 인계](LOOKBOM_START_HERE.md)·[파일 해시](SOURCE_MANIFEST.json)입니다. 아래 v16 자료는 역사로 보존합니다. UI17은 실제 날짜/요일, 첫 사진 수신 안내, 받은 사진을 지웠을 때의 한 번만 요청 안내와 보관 문구 줄바꿈을 반영합니다. 기존 qualified cache와 SIDE_BACK_PREVIEW_ENABLED=false를 유지하며 비공개 groom/V39는 배포·공유 소스에 포함하지 않습니다.

Native source: 9d1e367c32ed50f241a704d58a8f6e45751dde60; 실제 공유 기능 commit F: dd9759ef6cca1c3f4ed9410795fda0316c20fb73. CI completed/success232/232·69assets·Linux worker10287984B를 증빙에서 확인했습니다. Native Windows worker10,289,220B와 구분하며 플랫폼별 byte 동일성을 주장하지 않습니다. 이 메타데이터의 최종 commit M은 Owner가 만든 enclosing commit으로 식별하고 미래 hash를 만들지 않습니다.

실제 UI 증빙 요약:

> Actual local app8stages: real #both upload yields exactly1final receipt toast; controlled remove-media preserves sticky once-only request/receipt and salon+together fallback; existing reply/confirm/complete/cancel/history/consent/settings flows and320/360/1280/1600responsive pass. Desktop headless, no real phone/hair quality claim.

공개 확인은 변경 UI5파일 byte exact + HTML2개 raw-only smoke입니다. HTML integrity/all71 source equality·실폰·헤어 자연스러움 승인은 아닙니다. Saved17: appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_431bae2944e08191bbd515b8597c1f93; deployment: appgdep_6b348729a7948191a56443ff3c0409ce succeeded, 같은 public URL/환경revision1 유지.

소스 ZIP LOOKBOM_external_source_v17_qualified_verified.zip와 [Drive 외부 인계기록](https://drive.google.com/drive/folders/15Uno9p866TSjjMLqVd84oiPxxgpmkSmU)은 최종 metadata commit 뒤 Owner가 archive/checksum/원격 검증을 기록할 때까지 pending입니다. 이 finalizer는 commit/push/CI실행/배포/업로드/Telegram 발송을 하지 않습니다.

상담·사진·알림은 같은 브라우저의 실제 로컬 기능입니다. 실제 계정·매장 인증, SMS/알림톡, 다른 기기 서버 동기화와 서버 권한·보관삭제는 미완입니다. 별도 사진 AI는 기존 동의/서버 키/크레딧 조건을 사용하고, 기본 실시간 카메라는 기기 내 처리입니다. 기존 머리 완전 제거·숨겨진 피부/목/옷 복원·자연스러움·실폰 권한/속도/발열 검증은 미완입니다.

Node24에서 LOOKBOM_interactive의 npm ci → npm run check → npm test → npm run build → npm start로 실행합니다. 비밀/개인 사진/프로필은 공유하지 않고 .env.example만 사용합니다. [팀원 제출](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD) · [협업 안내](CONTRIBUTING.md).

## 아래는 v16 및 과거 기록 — 역사로 보존

<!-- LOOKBOM_CURRENT_V16_QUALIFIED_TEMPORAL -->
# 현재 기준 — 룩봄 v16 · qualified temporal 수정

현재 공개 배포는 **v16**, 고객·미용실 UI는 v14 기준입니다. 아래 이전 기록은 역사로 보존합니다.

[최신 인계](LOOKBOM_v16_개발인계.md) · [현재 상태](LOOKBOM_integration_status.json) · [CI](https://github.com/KHANABBA/lookbom/actions/runs/52632363678) · [모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer)

Native source: 78b6fc19f9fafa4975666a4a7d6195bf33775268; 공유 기능 C: 9c8a05cedbca078a0c7542cfb0340382ce539511; saved16: appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_cac01bca8d508191b9b2090d08a2bd8e; deployment: appgdep_6b343b86e7bc8191aba1828def636727. Public/environment revision1 유지.

Node228/228·69assets, 원 CI spec reporter를 TAP로 오인한 최초 proof parser 수정은 기존 로그 재파싱만이며 CI/test 재실행0입니다. Linux worker 10284624B와 native Windows 10285860B는 분리하고 빌드 byte 동일성을 주장하지 않습니다. Browser cache18회/출력54/39stats×18=702 exact, supplemental known74·E밖변경0입니다. 원 tool/Chrome exit0이지만 PowerShell wait 관찰 경고와 미보관 전체 stderr를 보존하고, 별도 후속 direct CIM에서 기록11/profile/helper PID0을 확인했습니다.

기존 direct를 유지하고 changed cue8-connected size3 이상에 한해 Chebyshev4칸의 현재 eligible·known evidence만 추가 폐기합니다. 새 donor/피부·목·옷·배경 생성은 없으며 채움이 줄거나 원래 머리가 남을 수 있습니다. 동일 인물 heldT2 wrong244→31/correct182 유지라는 제한적 결과이며 실폰·전체합성·자연스러움 승인이 아닙니다. Canvas/no-face/recovery는 null입니다. B/거절된 whole-component Reach4는 제외합니다.

공개66nonHTML exact·HTML3 raw-only smoke·alias2를 구분하며 HTML integrity/all71 exact는 미확립입니다. ZIP LOOKBOM_external_source_v16_qualified_verified.zip는 최종 metadata M에서 root가 만든 뒤 [외부 Drive 인계기록](https://drive.google.com/drive/folders/15Uno9p866TSjjMLqVd84oiPxxgpmkSmU)에 SHA/원격 검증을 남깁니다. 이 문서는 ZIP 준비·업로드 완료나 미래 M hash를 주장하지 않습니다.

## 아래는 기존 v15 및 이전 기록 — 역사로 보존

<!-- LOOKBOM_CURRENT_V15_LIMITED_TEMPORAL -->
# 현재 기준 — 룩봄 v15 · 제한적 temporal 수정

현재 공개 배포: **v15**. 고객·미용실 UI는 v14 기준을 유지합니다. 이 머리말이 아래 과거 기록보다 최신입니다.

[최신 인계](LOOKBOM_v15_개발인계.md) · [현재 상태](LOOKBOM_integration_status.json) · [앱 소스](LOOKBOM_interactive) · [검증 CI](https://github.com/KHANABBA/lookbom/actions/runs/52594581780) · [모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer)

배포 소스: `fbfeaed3760ceba191ab0cf3379010461e64df1b`. 검증된 공유 기능 commit: `59f3ccd9eccd83f056bbfde02a8441ec37c36206`. version ID: `appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_a1a004e1943481919c79d38a705f3f1a`. deployment ID: `appgdep_6b34076f93d4819197d24860b486d884`. 공개/환경 revision1 유지.

Node221/221·68 assets 빌드, 브라우저 cache14회/known77 exact. Linux worker10,279,279B와 native Windows10,280,515B는 플랫폼/checkout 차이로 구분하며 byte 동일성을 주장하지 않습니다. Runner exit1(즉시 종료 확인 실패)은 보존하고 후속 실행 프로세스0을 별도로 확인했습니다. 새 SDK·카메라·실폰 검증은0입니다.

수정은 직접 관측한 오래된 배경 cache의 재사용 제한입니다. 채움이 줄 수 있으며 완전 제거·실사 자연스러움 완성을 뜻하지 않습니다. 측·뒷머리 실험은 꺼져 있고 Reach4/optics/groom은 포함하지 않습니다. 공개65 nonHTML byte exact와 HTML3 raw-only smoke를 구분하며 HTML integrity 전체 성공을 주장하지 않습니다.

해당 커밋의 소스 ZIP `LOOKBOM_external_source_v15_temporal_verified.zip`과 SHA256·원격 ID는 [Drive 외부 인계기록](https://drive.google.com/drive/folders/15Uno9p866TSjjMLqVd84oiPxxgpmkSmU)을 확인하세요. 기록 상태는 external-receipt-after-archive이며 이 문서가 ZIP 준비·업로드 완료를 주장하지 않습니다. 이 문서의 metadata commit은 이를 담은 Git commit으로 식별하며 이 도구는 commit/push를 하지 않습니다.

## 아래는 기존 v14 및 이전 인계 기록 — 역사로 보존

# LOOKBOM · 룩봄 v14

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#customer) · [미용실](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon) · [함께 써보기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#both) · [헤어 시뮬레이터](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/hair-lab.html)

팀원 최신 시안을 실제 고객 앱·미용실 플랫폼에 반영했습니다. 내 사진으로 스타일을 준비하고 상담 카드 전달, 답장, 확정, 취소/다시 상담, 시술 기록까지 이어서 확인하세요. 상단 **함께 써보기**는 양쪽 실제 화면을 연결합니다. 하단 메뉴는 사용자 선호대로 아이콘만 표시합니다.

**처음 볼 파일:** [최신 인계](LOOKBOM_START_HERE.md) · [개발자 안내](LOOKBOM_개발자_인계.md) · [현재 상태](LOOKBOM_integration_status.json) · [앱 소스](LOOKBOM_interactive) · [검증 범위](LOOKBOM_interactive/VALIDATION.md). 과거 버전 문서보다 이 v14 안내를 우선하세요.

Node24에서 `LOOKBOM_interactive/`의 `npm ci` → `npm run check` → `npm test` → `npm run build` → `npm start`로 실행합니다.

자동218검사·빌드와 실제 UI11단계/별도 큐4검사를 통과했습니다. 상담·알림·매장 신청·사진은 같은 브라우저/기기의 로컬 기능이며 실제 계정 인증·SMS·교차기기 서버·자동 서버 삭제는 미구현입니다. 사진 AI는 기존 별도 로그인/동의/유료 API 설정을 사용하며 이번 새 유료 호출은0회입니다.

운영 헤어 코드는 변경하지 않았고 실험 측면 모델은 비활성입니다. 완전한 자연스러운 헤어 교체와 실제 스마트폰 품질/권한/속도/발열 검증은 미완입니다.

Site 배포 소스: `591b00d174216e6925667f38caa5e5ee836de7d6`. 공동 저장소 main의 앱 소스는 배포 소스와 전수 대조하며, CI 결과와 검증 커밋은 상태 JSON과 GitHub Actions에서 확인합니다. [협업 방법](CONTRIBUTING.md) · [Drive 제출](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD). 비밀·개인 얼굴·설치 의존성은 공유하지 마세요.

Node24 Linux의 검증 커밋 `7f4abb0c51015ec728c3446bfa76dfa50f911dcb`에서 자동218검사·빌드와 기존 작성 도구 검사가 통과했습니다. [CI 결과](https://github.com/KHANABBA/lookbom/actions/runs/52477296472). 이후 인계 메타데이터 변경은 앱 파일을 바꾸지 않습니다.
