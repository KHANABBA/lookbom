# 룩봄18 · 카메라 준비 화면 개선

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객·미용실 함께 보기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#both) · [미용실](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon)

카메라 허용 후 영상이 실제 재생되면 원본 내 모습을 먼저 보여주고 헤어 준비 상태를 안내합니다. 모드 준비와 첫 합성 뒤 AR로 전환하며 준비 중 촬영/스타일/맞춤은 차단합니다. 기존6개 스타일과 최신 팀원 UI17 상담 흐름을 유지합니다.

- 구문/자동238개, 집중39개 통과; 빌드69자산/Worker10,292,976B.
- 실제 브라우저+합성 영상: 모의 엔진13조건, 기존 실제 SDK 초기화/얼굴 없는 AR 전환6조건 통과. 하드웨어 카메라/인코딩/유료0.
- 공개 변경JS2개 byte exact, 기본/모바일HTML200, browser provider ready/6styles 확인. 전체 사이트 바이트 무결성 주장은 아닙니다.
- Native source: 93d2c407e09675e2dff8b6281d9e72200faf135f
- Saved18: appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_c5823a5acb1c8191aa4b1d8c3907a528
- Deploy: appgdep_6b34d5f30d5c81918e99bd2cb64f9cd2 succeeded/public/environment revision1

Node24에서 LOOKBOM_interactive 안의 npm ci → npm run check → npm test → npm run build → npm start 순서로 개발합니다. 키는 로컬 .env.local에 별도 보관하며 공유하지 마세요. 팀원은 기준commit·수정파일·검증결과를 [제출 폴더](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD)에 올리면 됩니다.30분 감시를 유지합니다.

실제 스마트폰 권한/실제 얼굴 추종/모발 자연스러움/기존 긴 머리 제거/모든 스타일 품질/FPS·발열은 별도 미검증입니다. 상담·알림·사진은 같은 브라우저 로컬 기능이며 실제 인증·SMS/알림톡·다른 기기 서버 동기화·서버 보관삭제는 미구현입니다. Private side/back 후보는 포함하지 않았고 기존 플래그는 false입니다. 이번 변경은 시작 화면이며 모발 품질 개선을 주장하지 않습니다.
