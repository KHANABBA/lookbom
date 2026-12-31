<!-- LOOKBOM_V20_OWNER_VERIFIED -->
현재 배포: v20 · 자동 테스트263개/구문/빌드와 [GitHub CI](https://github.com/KHANABBA/lookbom/actions/runs/52907088973) 통과. [검증된 소스 ZIP](https://drive.google.com/file/d/1NPGVqLA2Ei-ArtkdM6oU88Ndk2FFepi9/view?usp=drivesdk) · [검증 기록](https://drive.google.com/file/d/1GZOWxEIzcV45h2PRKGIcuZOLFIPey2eT/view?usp=drivesdk). 실제 브라우저·휴대폰 QA는 미완료입니다. ZIP은 기능 커밋 bff19de46b2eef9f82dffaab9192325aefdb224f의 canonical 원본이며, 이후 변경은 인계 문서·상태 기록입니다. 공개 advisor JS는 테스트한 CRLF 원본과 일치하고 Git 공유본은 검증된 LF 표현입니다. 아래 스테이징 당시 미확정 기록은 이 실제 결과로 보완합니다.

# 현재 기준 — LOOKBOM v20

[공개 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [현재 상태](LOOKBOM_integration_status.json) · [파일 해시](SOURCE_MANIFEST.json)

팀원 비교문서의 기기 내 UI/상담 결함을 반영했습니다. 결과사진 동의 배치, 되돌아오는 체험화면, 전달한 카드의 명시적 수정확인, 읽기 전용 보여주기, 제안/선택 보존, 빈 새 카드, 저장 매장설정, 고정 매장ID, 취소/사진요청 안내와 고객·매장 선택 분리를 포함합니다. 기존 UI19 시간 만료 검증은 유지합니다.

자동263/263·실패/건너뜀0·구문·빌드70assets/10,324,089B의 고정 checkpoint와 원본19개를 대조했습니다. 코드/테스트16개는 Git canonical bytes exact입니다. web/ai-advisor.js 한 파일은 고정 raw/canonical 크기·SHA와 297개 CRLF→LF만 허용하고, package JSON2개는 기존 CRLF→LF 및 JSON 의미 동일 검증을 유지합니다. 이 Git 텍스트의 새 CI 검증은 아직 Owner 진행 전입니다. 스크립트가 검사를 재실행하지 않았습니다. 브라우저/실폰 QA는 사용자 Escape 이후 미검증이며 통과를 만들지 않습니다.

Native20 source cc928db1a79edb34cd8245d747251bb5e5e18d16; saved appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_5d2f836eabf0819187aa20637ede8071; deployment appgdep_6b35e17eaa208191b361bfe8f230c913 succeeded. Public 정적10개 Git canonical exact와 ai-advisor.js 한 파일의 tested RAW exact(공유본은 LF만 다른 동일 텍스트), HTML2개 root/resource smoke는 상호작용·전체사이트·실폰 품질 승인이 아닙니다. 이전 UI19 성공/ZIP은 보존합니다.

실제 로그인·매장승인·다른기기 전달·SMS/알림톡·쿼터·서버자동삭제는 미완입니다. 카메라/유료API/SDK 호출을 실행하지 않았고 헤어 품질 승인은 없습니다. 비밀·개인사진·좌표·마스크·프로필·비공개 실험은 공유하지 않습니다. G: 미탑재이며 이 스크립트는 클라우드 업로드를 하지 않습니다. CI/공유커밋/ZIP/원격검증은 Owner 별도 실제증거 전까지 미확정입니다. TELEGRAM_HANDOFF는 발송이 아닌 파일 초안입니다.

복원: 별도 폴더에 압축해제 후 Node24에서 LOOKBOM_interactive의 npm ci/check/test/build/start. 비밀은 로컬 별도 설정합니다.

