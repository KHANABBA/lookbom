<!-- LOOKBOM_V19_OWNER_VERIFIED -->
현재 배포: v19 · 자동 테스트243개/빌드 및 [GitHub CI](https://github.com/KHANABBA/lookbom/actions/runs/52902873658) 통과. [검증된 소스 ZIP](https://drive.google.com/file/d/1NDc8_j3zr-u8XQ2dEx7IO4FlHxv6vwSN/view?usp=drivesdk) · [최종 검증 기록](https://drive.google.com/file/d/1bA2YJL-Mi941lDKDaMHEFnQ9bDsaRG3L/view?usp=drivesdk). 브라우저 직접 조작과 실제 휴대폰 검증은 미완료입니다. ZIP은 기능 커밋 607886834fd7a2336c0b886ac3b8164b4a52bb7e의 원본이며, 이후 저장소 변경은 인계 문서·상태 기록만 갱신합니다. 아래 스테이징 당시 미확정 기록은 이 검증 기록으로 보완합니다.

<!-- LOOKBOM_CURRENT_UI19 -->
# 현재 기준 — 룩봄 v19 · 방문 희망시간 검증

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#customer) · [미용실](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon) · [함께 써보기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#both) · [공동 소스](https://github.com/KHANABBA/lookbom)

최신 기준은 [개발 인계](LOOKBOM_v19_개발인계.md)·[현재 상태](LOOKBOM_integration_status.json)·[파일 해시](SOURCE_MANIFEST.json)입니다. 아래 v18 및 이전 기록은 역사로 보존합니다.

팀원 UI2의 지난 날짜/시간 방지를 실제 로컬 상담에 반영했습니다. 고정 추천시간8개와 native 날짜/시간 입력을 유지하고, 표시와 제출 직전에 기기 로컬 분 기준으로 재검증합니다. 18:30 이후 새 날짜 선택은 내일부터 시작하며, 이미 선택한 오늘의 명시적 미래 사용자 지정시간은 그 시간까지 보존합니다. 날짜는 선택 사항이며 매장 예약/영업시간 확인을 뜻하지 않습니다. 예약은 미용실과 별도로 확인하세요.

자동243/243(실패/건너뜀0)·구문·빌드69assets/native Windows10,299,772B를 고정 checkpoint의 원본7개와 현재 worktree의 일치를 확인합니다. 코드/테스트5개는 canonical Git byte exact이며 package JSON2개는 CRLF→LF만 허용하고 JSON 의미 일치 및 testedWorktree/canonicalShared 각각의 SHA·bytes를 기록합니다. 검사를 다시 실행한 것은 아닙니다. 브라우저 QA는 **STOPPED_BY_USER_ESCAPE / 미검증**이며 통과 단계나 정상 종료/정리 증거를 만들지 않습니다. 이 턴에서 추가 브라우저 작업은 하지 않습니다. 실폰·헤어 자연스러움 승인은 아닙니다.

Native source: cd6ffa5c1f30a6dc2497f72116e14490c3c9ee07; saved19: appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_3d0d27b75adc8191a3425dfa623f9044; deployment: appgdep_6b35d9bc64708191858d277a66a48871 (Owner proof succeeded). 같은 public URL/프로젝트/환경revision1을 유지합니다. 배포 성공이 미검증 브라우저 QA를 통과로 바꾸지 않습니다.

상담·사진·알림은 같은 브라우저의 로컬 기능입니다. 실제 인증·SMS/알림톡·다른 기기 서버 동기화·서버 자동삭제는 미완입니다. 기본 카메라와 별도 사진 AI는 기존 구현/동의/설정 그대로이며 이 UI 변경의 테스트가 그 기능 품질을 새로 승인하지 않습니다. 비밀·개인 사진·좌표·마스크·의존성 설치물·비공개 실험·프로필은 공유하지 않습니다.

공개 정적 읽기에서는 변경 JS/CSS4개 byte exact와 HTML2개 root/resource 유지 smoke만 확인했습니다. raw HTML byte identity/전체 사이트 무결성/상호작용/실폰 승인은 아닙니다. 초기 잘못된 root ID 가정의 probe 기록도 보존합니다. 현재 shared commit/새 CI/ZIP/Drive 원격 업로드는 Owner의 별도 실제 증빙 전까지 미확정입니다. 이 스크립트는 commit/push/CI/test/배포/업로드/Telegram 발송을 하지 않습니다. TELEGRAM_HANDOFF.md도 발송이 아닌 초안 파일입니다. ZIP 이름은 LOOKBOM_external_source_v19_qualified_verified.zip; 실제 크기·체크섬·원격ID는 별도 인계기록에서 확인하세요. 로컬 원본은 유지하며 G: 미탑재 상태를 클라우드 업로드 성공으로 간주하지 않습니다.

Node24에서 LOOKBOM_interactive의 npm ci → npm run check → npm test → npm run build → npm start로 복원합니다. 비밀은 로컬 환경에 별도 설정하고 .env.example만 공유합니다. [팀원 제출](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD) · [인계/ZIP 기록](https://drive.google.com/drive/folders/15Uno9p866TSjjMLqVd84oiPxxgpmkSmU) · [협업 안내](CONTRIBUTING.md).

Checkpoint SHA256: 1aaf570e096835edb1cd226ce988db962edffd014f9afe232b16a86d671a52d1; deployment proof SHA256: 69665c95671f11dfafa3711e97f011ca5c2bdd004476571a9c886620e7e5790c.

