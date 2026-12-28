# LOOKBOM · 룩봄 v10

방문 전 원하는 헤어스타일을 준비하고 상담하는 앱·플랫폼의 공동 개발 소스입니다.

[공개 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [Drive 공동 프로젝트](https://drive.google.com/drive/folders/1m9GH_b1hqmJXafMeV1fqwzUmsPZkh3Ht) · [팀원 업로드](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD)

## 카메라 권한 먼저 요청

사용자가카메라허용설정을바꿀수없다고알려왔습니다. 모델12초초기화뒤권한요청하던순서를권한→모델→영상으로고쳤고설정도움말·주소복사를넣었습니다.137개검사와새실제SDK헤드리스의6종/촬영/종료/순서검증통과. 실제폰의권한설정은추가확인필요합니다. 사진AI스크린샷은API선불크레딧소진이며헤드리스로과금조건을바꾸지않습니다.

## 실시간 카메라 검증과 안내

실제Chrome159헤드리스·productionMediaPipe/Three·합성영상으로토큰없이6스타일얼굴추적/렌더/촬영/종료를확인했습니다. 카메라촬영을서버AI합성으로잘못부르던문구를교정했습니다.131개검사통과. 당시미재현이었으며이후스크린샷으로사진AI선불크레딧소진임을확인했습니다.

## 모바일 전용 화면

[룩봄 모바일](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · 모바일 전용 화면/QR/홈화면추가용 manifest/로그인 후 복귀를 제공합니다.130개 검사와 빌드 통과.320px·390px 세로/844px 가로 UI확인, 실제 스마트폰 성능·키보드·독립실행은 추가 확인이 필요합니다. 소스의 web/mobile.html을 실행하며 별도 모바일 앱스토어 설치는 필요하지 않습니다.

## v7 상담 흐름

AI 없이 사진으로 카드를 만들고, 고객 원래 선택을 보존한 제안→질문/재요청→상호 확정→실제 시술 기록까지 연결합니다. 방문 희망일·최근 시술·모질5항목을 함께 보고 매장 메모는 고객/함께보기/내보내기에서 제외합니다. 고객·매장 연결은 같은 브라우저 체험입니다. 새 자동 검사18개를 더해129개와 빌드 통과,390px 고객/1024px 매장 UI 검증을 마쳤습니다.

## 유지한 v6 실시간 상태

쇄골 레이어드·슬릭 보브·내추럴 가르마·소프트 단발·에어리 웨이브·애쉬 브라운 여섯 스타일을 선택·전환·촬영합니다. 기존 룩봄 사진의 머리만 기기에서 분리해 얼굴 자세에 맞춘 **정면 중심2.5D 사진 머릿결**을 우선 사용하고, 사진 준비가 안 되면 각 스타일의 독립3D 헤어 카드를 사용합니다. API 키·유료 AR SDK·Lens Studio 설치가 필요하지 않습니다.

**기존 머리 정리는 실험적 부분 정리**입니다. 원래 긴 머리가 옷이나 피부를 가린 영역은 남고 경계 흔적도 있습니다. 완전제거·모든 각도에서 자연스러운 입체 모발·개인 모질·실제 시술 결과를 보장하지 않습니다. 기본 off이며 같은 프레임 원본 비교가 가능합니다.

실제 SDK·WebGL로6종 사진 렌더, 합성 예시 VIDEO에서 bob→wave→color 전환/부분 정리/원본 복귀/720×960 촬영/IndexedDB·상담 카드 연결/새로고침 복원을 확인했습니다. 로컬 구문 검사·테스트111개·빌드 통과. **실제 스마트폰 전면 카메라와 사용자 얼굴의 속도·발열·추종 품질은 미검증**입니다.

## 개발과 공동 수정

Node24, LOOKBOM_interactive에서 npm ci → npm run check → npm test → npm run build → npm start. 로컬 http://localhost:4173. 기본 실시간 기능에는 키가 필요하지 않습니다. 실제 SDK 합성 영상 검사: tools/browser-qa/README.md. 실행 범위·증거·한계는 앱 README와 VALIDATION.md를 참고하세요.

팀원은 Drive 01_팀원업로드에 수정 코드·참고 자료·테스트 결과를 제출하거나 GitHub Fork→브랜치→PR을 사용합니다. 검토·diff·시험 후 기존 Site에 반영하고 02_검토기록에 결과를 남깁니다. Drive 편집 권한이 운영 Site/GitHub 배포 권한을 뜻하지 않습니다. 이 PC와 Codex가 실행 가능한 동안 30분마다 팀원 제출을 확인하고 검토·개선·테스트·배포하는 로컬 자동화가 활성화돼 있습니다. 별도 업로드 통보는 필요하지 않습니다.

키·토큰·.env.local·개인 사진·설치 의존성은 소스/Drive/Telegram에 공유하지 않습니다. 별도 OpenAI 사진 분석·합성은 크레딧 소진 이후 성공 미검증이며 이번 유료 호출은0회입니다. 기존 Snap 자체 Lens는 미발행이고 기본 경로는 브라우저입니다.

현재 Site v10 소스:4bb11e7c592ed58784f48ed86d240ddaa255d747. GitHub는 공동 수정용이며 자동 운영 배포가 아닙니다.

[v6 클라우드 검사 성공](https://github.com/KHANABBA/lookbom/actions/runs/52264162254): 앱111개·기존제작플러그인mock4개·빌드·기하검사 통과. 검사 커밋 067283b6ba428cd8a3390b13eedbe7dd57d599c3 이후 안내문·검증 증거만 갱신했습니다.

[v7 클라우드 검사 성공](https://github.com/KHANABBA/lookbom/actions/runs/52270800664): 기능 커밋 9e1cb716955aec8678b39998d1617d91ccc6a0de, 앱129개·제작플러그인mock4개·빌드·기하검사 통과. 운영 v7 배포 성공, 기존 공개 범위 유지.

[v8 클라우드 검사 성공](https://github.com/KHANABBA/lookbom/actions/runs/52272432212): 기능 커밋 4ddad872bddce60e1e8edc27d4ff03a2d2104848, 앱130개·제작플러그인mock4개·빌드·기하검사 통과. 모바일 전용 v8 배포 성공.

[v9 CI 성공](https://github.com/KHANABBA/lookbom/actions/runs/52274257012): 앱131개·기하·제작plugin mock·빌드 통과. 실시간모델의 실제헤드리스 결과는별도evidence 참조.

[v10 CI 성공](https://github.com/KHANABBA/lookbom/actions/runs/52276878945): 앱137개·구문·빌드·기하·plugin mock 통과. 카메라 권한 요청을 모델 초기화보다 앞에 둔 버전입니다.
