# UI22 기능 소스·CI·로컬 ZIP 검증 완료 — 원격 검증 별도

기능 커밋 [df603babaa47de268e7e16cc2389d49274f05afe](https://github.com/KHANABBA/lookbom/commit/df603babaa47de268e7e16cc2389d49274f05afe), native source eeae640e013b163408b0d85991d7236758f8be16. [CI 52918178013](https://github.com/KHANABBA/lookbom/actions/runs/52918178013)가 check·279 tests/0실패/0건너뜀·71 assets 빌드에 성공했습니다. Linux worker 10,332,717 B와 Windows worker 10,333,789 B는 플랫폼별 기록이며 바이트 동일성을 주장하지 않습니다.

로컬 `LOOKBOM_external_source_v22_qualified_verified.zip`: 15,059,662 B, SHA-256 `b6453713a996cbdf09569eab4635072647e0cb18dc977a240b428eb8603642fa`, MD5 `83f19b1fd7a2a71f153be0063b0fd0ac`. F22 canonical Git 기준 200 files / 199 payload와 self-excluded manifest를 검증한 Root receipt를 소비했습니다. 이 helper는 ZIP이나 테스트를 다시 실행하지 않았습니다. ZIP은 F22를 보존하며 이 후속 루트 메타데이터 변경을 포함하지 않습니다.

공유 입력 4개 중 2개는 RAW/canonical exact, package JSON 2개는 고정 계약의 CRLF→LF와 JSON 의미 동일성만 허용합니다. 공개 client.js RAW 1개와 HTML root/resource smoke 2개만 확인됐습니다. 전체 사이트·native picker·브라우저 상호작용·실폰·헤어 품질은 승인하지 않습니다.

Drive 검증은 별도 실제 receipt에 기록하며 이 helper는 원격 검증 여부를 주장하지 않습니다. 여기에는 새 원격 ID·URL이나 미래 M22 SHA를 만들지 않았습니다. 앱 트리는 고정 F22와 같고 루트 메타데이터 8개만 갱신합니다. 실제 인증·SMS·기기 간 전달·서버 보관삭제는 미완입니다. 비밀·개인사진·좌표·마스크·프로필·비공개 실험은 공유하지 않습니다.

## Previous handoff text — preserved history

# 현재 기준 — LOOKBOM v22

[공개 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [현재 상태](LOOKBOM_integration_status.json) · [파일 해시](SOURCE_MANIFEST.json)

같은 min/max 값의 반복 대입을 막아 네이티브 날짜 입력의 노드·초점과 작성 중 값을 보존하고, 공유 상담카드의 아침 손질 설명 중복을 제거했습니다. 미완성 날짜/시간의 저장·전송 거부와 기존 UI20/21 동의·프로필·독립선택 동작은 유지합니다. 이전 UI21 성공은 역사로 보존합니다.

실제 고정 증거의 자동279/279·실패/건너뜀0·구문·빌드71assets/10,333,789B를 확인했습니다. 테스트를 다시 실행한 것은 아닙니다. 입력4개 중 2개 raw/canonical exact, 2개는 Root 계약에 지정된 경로·크기·SHA의 CRLF→LF만 허용하며 JSON 의미도 같습니다. 공개 web 1개는 테스트 RAW snapshot과 정확히 비교하고 공유본 canonical SHA는 별도로 기록합니다. HTML2개 root/resource smoke는 전체 사이트·상호작용·실폰 승인이 아닙니다.

Native22 source eeae640e013b163408b0d85991d7236758f8be16; saved appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_a257c93aca7081919319b67393a5f762; deployment appgdep_6b35f7e4f7188191a6a45f2747e2ee9a succeeded. 브라우저/실폰 QA는 사용자 Escape 이후 미검증입니다. CI/공유 커밋/ZIP/원격검증은 Owner 별도 실제 증거 전까지 미확정입니다.

상담은 같은 브라우저의 로컬 기능입니다. 실제 로그인·매장승인·다른 기기 전달·SMS/알림톡·쿼터·서버 자동삭제는 미완이며 헤어 품질을 승인하지 않습니다. 이 스크립트는 SDK·카메라·유료API·네트워크·배포·업로드·Telegram발송·STATE/lock변경을 하지 않습니다. 비밀·개인사진·좌표·마스크·프로필·비공개 실험은 공유하지 않습니다. G: 미탑재를 업로드 성공으로 간주하지 않습니다.

복원은 별도 폴더에 압축해제 후 Node24에서 LOOKBOM_interactive npm ci/check/test/build/start; 비밀은 로컬에 별도 설정합니다.

## Previous releases: preserved history

<!-- LOOKBOM_V21_OWNER_VERIFIED -->
현재 배포: v21 · 자동 테스트276개/구문/빌드와 [GitHub CI](https://github.com/KHANABBA/lookbom/actions/runs/52912135830) 통과. [검증된 소스 ZIP](https://drive.google.com/file/d/1UcYdnURzgbVQI-30IEm2S27fqEYSqDb6/view?usp=drivesdk) · [검증 기록](https://drive.google.com/file/d/1yd47emWNzNsTFwTzxbcOd83iCIpTw4Er/view?usp=drivesdk). 실제 브라우저·휴대폰 QA는 미완료입니다. ZIP은 기능 커밋 27516da0682d21783e3534e8eeff470c5dc28784의 canonical 원본이며 이후 저장소 변경은 인계 문서·상태 기록입니다. 공개 advisor JS는 테스트한 CRLF 원본과 일치하고 공유본은 검증된 LF 표현입니다. 아래 스테이징 당시 미확정 기록은 이 결과로 보완합니다.

# 현재 기준 — LOOKBOM v21

[공개 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [현재 상태](LOOKBOM_integration_status.json) · [파일 해시](SOURCE_MANIFEST.json)

네이티브 날짜/시간 입력의 노드·초점 보존, 홍보 동의 철회의 명시적 확인, 새 프로필의 미기입 처리와 기존 선택 보존, 알림점 및 시간버튼 색상 범위를 반영했습니다. 미선택 모질은 추측하지 않고 AI 요청에서 생략하며 서버의 비정상 비어있지 않은 값 검증은 유지합니다. 이전 UI20 성공은 역사로 보존합니다.

실제 고정 증거의 자동276/276·실패/건너뜀0·구문·빌드71assets/10,333,561B를 확인했습니다. 테스트를 다시 실행한 것은 아닙니다. 입력13개 중 10개 raw/canonical exact, 3개는 Root 계약에 지정된 경로·크기·SHA의 CRLF→LF만 허용하며 JSON 의미도 같습니다. 공개 web 7개는 테스트 RAW snapshot과 정확히 비교하고 공유본 canonical SHA는 별도로 기록합니다. HTML2개 root/resource smoke는 전체 사이트·상호작용·실폰 승인이 아닙니다.

Native21 source 6844b8fa9a6088679c5dce17bd089dc26f9431f9; saved appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_3074240c48048191a5ee525c1e9383b9; deployment appgdep_6b35ed4b82048191be3270b690ff3a12 succeeded. 브라우저/실폰 QA는 사용자 Escape 이후 미검증입니다. CI/공유 커밋/ZIP/원격검증은 Owner 별도 실제 증거 전까지 미확정입니다.

상담은 같은 브라우저의 로컬 기능입니다. 실제 로그인·매장승인·다른 기기 전달·SMS/알림톡·쿼터·서버 자동삭제는 미완이며 헤어 품질을 승인하지 않습니다. 이 스크립트는 SDK·카메라·유료API·네트워크·배포·업로드·Telegram발송·STATE/lock변경을 하지 않습니다. 비밀·개인사진·좌표·마스크·프로필·비공개 실험은 공유하지 않습니다. G: 미탑재를 업로드 성공으로 간주하지 않습니다.

복원은 별도 폴더에 압축해제 후 Node24에서 LOOKBOM_interactive npm ci/check/test/build/start; 비밀은 로컬에 별도 설정합니다.

## Previous releases: preserved history

<!-- LOOKBOM_V20_OWNER_VERIFIED -->
현재 배포: v20 · 자동 테스트263개/구문/빌드와 [GitHub CI](https://github.com/KHANABBA/lookbom/actions/runs/52907088973) 통과. [검증된 소스 ZIP](https://drive.google.com/file/d/1NPGVqLA2Ei-ArtkdM6oU88Ndk2FFepi9/view?usp=drivesdk) · [검증 기록](https://drive.google.com/file/d/1GZOWxEIzcV45h2PRKGIcuZOLFIPey2eT/view?usp=drivesdk). 실제 브라우저·휴대폰 QA는 미완료입니다. ZIP은 기능 커밋 bff19de46b2eef9f82dffaab9192325aefdb224f의 canonical 원본이며, 이후 변경은 인계 문서·상태 기록입니다. 공개 advisor JS는 테스트한 CRLF 원본과 일치하고 Git 공유본은 검증된 LF 표현입니다. 아래 스테이징 당시 미확정 기록은 이 실제 결과로 보완합니다.

# 현재 기준 — LOOKBOM v20

[공개 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [현재 상태](LOOKBOM_integration_status.json) · [파일 해시](SOURCE_MANIFEST.json)

팀원 비교문서의 기기 내 UI/상담 결함을 반영했습니다. 결과사진 동의 배치, 되돌아오는 체험화면, 전달한 카드의 명시적 수정확인, 읽기 전용 보여주기, 제안/선택 보존, 빈 새 카드, 저장 매장설정, 고정 매장ID, 취소/사진요청 안내와 고객·매장 선택 분리를 포함합니다. 기존 UI19 시간 만료 검증은 유지합니다.

자동263/263·실패/건너뜀0·구문·빌드70assets/10,324,089B의 고정 checkpoint와 원본19개를 대조했습니다. 코드/테스트16개는 Git canonical bytes exact입니다. web/ai-advisor.js 한 파일은 고정 raw/canonical 크기·SHA와 297개 CRLF→LF만 허용하고, package JSON2개는 기존 CRLF→LF 및 JSON 의미 동일 검증을 유지합니다. 이 Git 텍스트의 새 CI 검증은 아직 Owner 진행 전입니다. 스크립트가 검사를 재실행하지 않았습니다. 브라우저/실폰 QA는 사용자 Escape 이후 미검증이며 통과를 만들지 않습니다.

Native20 source cc928db1a79edb34cd8245d747251bb5e5e18d16; saved appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_5d2f836eabf0819187aa20637ede8071; deployment appgdep_6b35e17eaa208191b361bfe8f230c913 succeeded. Public 정적10개 Git canonical exact와 ai-advisor.js 한 파일의 tested RAW exact(공유본은 LF만 다른 동일 텍스트), HTML2개 root/resource smoke는 상호작용·전체사이트·실폰 품질 승인이 아닙니다. 이전 UI19 성공/ZIP은 보존합니다.

실제 로그인·매장승인·다른기기 전달·SMS/알림톡·쿼터·서버자동삭제는 미완입니다. 카메라/유료API/SDK 호출을 실행하지 않았고 헤어 품질 승인은 없습니다. 비밀·개인사진·좌표·마스크·프로필·비공개 실험은 공유하지 않습니다. G: 미탑재이며 이 스크립트는 클라우드 업로드를 하지 않습니다. CI/공유커밋/ZIP/원격검증은 Owner 별도 실제증거 전까지 미확정입니다. TELEGRAM_HANDOFF는 발송이 아닌 파일 초안입니다.

복원: 별도 폴더에 압축해제 후 Node24에서 LOOKBOM_interactive의 npm ci/check/test/build/start. 비밀은 로컬 별도 설정합니다.

## Previous releases: preserved history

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

## 아래는 v18 및 이전 기록 — 역사로 보존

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

# 룩봄 v14 · 최신 소스와 테스트 인계

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#customer) · [미용실](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon) · [함께 써보기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#both) · [헤어 시뮬레이터](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/hair-lab.html) · [공동 소스](https://github.com/KHANABBA/lookbom)

최신 기준은 이 문서와 [LOOKBOM_integration_status.json](LOOKBOM_integration_status.json)입니다. 같은 폴더의 과거 버전 안내는 이 v14 기록을 우선합니다.

## 바로 실행하기

공동 소스의 `LOOKBOM_interactive/`에서 Node24로 `npm ci` → `npm run check` → `npm test` → `npm run build` → `npm start`를 실행합니다. 개발 주소는 http://localhost:4173 입니다. 실제 값은 로컬 환경에만 설정하며 `.env.example`의 변수 이름을 참고합니다. 공개 저장소에 API 키·토큰·개인 사진·브라우저 프로필을 넣지 않습니다.

## 이번에 반영한 흐름

팀원 최신 v5 시안(개발16/안내15)을 실제 기존 앱에 반영했습니다. 사진 중심 시작 화면, 스타일 발견, 상담 작성·전달·답장·확정, 고객/미용실 함께 보기를 제공합니다. 상담 취소는 이력으로 보존하고 다시 상담하면 새 번호를 만듭니다. 사진 요청에는 사진만 붙여 확정 상태를 유지합니다. 미용실은 원선택/대안, 예상 시간·가격, 함께 확인, 완료 기록을 사용합니다. 결과 사진은 고객이 직접 사용 범위를 고른 뒤 이 기기에 보관하며 삭제·홍보 철회·매장 처리 확인을 구분합니다. 고객 공개 내보내기에 매장 메모를 넣지 않습니다.

## 실제 연결 범위

상담·알림·매장 신청·사진/기록은 같은 브라우저/기기의 실제 로컬 기능입니다. 실제 계정/매장 인증·지도 확인·문자/알림톡·다른 기기 전송·서버 권한/보관삭제·하루3회 제한이 완성된 서비스가 아닙니다. 사진 기한 표시는 이 기기의 화면 계산이며 원격 삭제의 증거가 아닙니다. 외부 홍보 게시 중단은 매장의 확인 기록입니다.

사진 AI는 기존 로그인과 전송 동의, 서버 전용 키·유효 크레딧이 필요한 별도 기능입니다. 기본 실시간 헤어 카메라에는 API 키가 필요하지 않습니다. 실시간 카메라 프레임은 기기 안에서 처리합니다.

## 검증과 남은 일

자동218검사·구문·빌드(68 assets, 10,276,959 bytes), 실제 앱 UI 7+4단계와 별도 큐4검사를 통과했습니다. 최종 좁은 화면 보정 후 320/360px의 한줄 CTA(각242×48/282×48), 가로 overflow0과 깨진 이미지0을 확인했습니다. 새 유료 API 호출0회이며 실제 휴대폰/사용자 얼굴/OS 권한·속도·발열은 검증하지 않았습니다. 상세 범위는 [앱 검증 기록](LOOKBOM_interactive/VALIDATION.md)을 참고하세요.

내부 헤어 V14 실험은 이번 UI 릴리스에 포함하지 않았고 운영 헤어 코드 변경은0입니다. `SIDE_BACK_PREVIEW_ENABLED=false`를 유지합니다. 완전한 기존 머리 제거·숨겨진 머리/피부/옷 복원·자연스러움은 미완입니다. 과거 헤어 실패 증거와 기존 도구는 보존합니다.

## 배포와 협업 기준

- Site 소스: `591b00d174216e6925667f38caa5e5ee836de7d6`
- 저장 버전: `appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_fb56ed2507948191a6d8ae9013d39a8c`
- 배포 ID: `appgdep_6b33666ad1748191a2432cffb6057e88` (succeeded, 기존 public URL/환경 revision1)
- 공동 저장소의 `main`에 있는 앱 소스는 위 Site 소스와 전수 대조합니다. 실행별 CI 결과는 GitHub Actions와 현재 상태 JSON의 검증 커밋을 확인하세요.
- 파일별 해시는 [SOURCE_MANIFEST.json](SOURCE_MANIFEST.json), 현재 상태는 [LOOKBOM_integration_status.json](LOOKBOM_integration_status.json)에 있습니다.

[Fork/PR 안내](CONTRIBUTING.md) 또는 [팀원 제출 폴더](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD)로 변경 소스·기준 커밋·전후 화면·검증 로그를 전달합니다. 소스 공유 권한과 Sites 운영 배포 권한은 별개입니다.

Node24 Linux의 검증 커밋 `7f4abb0c51015ec728c3446bfa76dfa50f911dcb`에서 자동218검사·빌드와 기존 작성 도구 검사가 통과했습니다. [CI 결과](https://github.com/KHANABBA/lookbom/actions/runs/52477296472). 이후 인계 메타데이터 변경은 앱 파일을 바꾸지 않습니다.
