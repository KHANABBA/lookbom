# LOOKBOM · 룩봄 v5

고객이 미용실 방문 전에 원하는 헤어스타일을 준비하고 상담하는 앱·플랫폼의 공동 개발 소스입니다.

**v5 배포 완료:** [앱 열기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site). 무설치 브라우저 얼굴 추적에 자체 bob 1종을 연결했습니다. 현재는 실험적인 3D 겹쳐보기이며 실사 모발·기존 긴머리 제거·나머지 스타일은 미완입니다. 스마트폰 전면 카메라 실사용 품질 검증이 필요합니다.

- [개발자 인계·기기 테스트](LOOKBOM_개발자_인계.md)
- [Telegram 전달문](TELEGRAM_HANDOFF.md)
- [검증 기록](LOOKBOM_interactive/VALIDATION.md)
- [현재 상태 JSON](LOOKBOM_integration_status.json)
- [공동 수정 방법](CONTRIBUTING.md)
- [자체 bob 생성 코드](LOOKBOM_lens_authoring/README.md)
- [실제 SDK를 사용하는 로컬 검증 영상](tools/browser-qa/README.md)

## 실행

Node.js 24 환경에서 LOOKBOM_interactive 폴더로 이동하여 npm ci → npm run check → npm test → npm run build → npm start 순서로 실행합니다. 로컬 주소는 http://localhost:4173 입니다. 스마트폰은 운영 HTTPS 링크를 Safari/Chrome에서 여세요. 기본 실시간 체험에는 API 키가 필요하지 않습니다.

MediaPipe Tasks Vision 1.5.0과 Three.js 0.188.0을 사용합니다. 실제 카메라 프레임·얼굴 좌표는 기기에서 처리합니다. 최초 실행 시 고정 버전 CDN 런타임·모델을 다운로드합니다. 원본/헤어 비교·크기/높이 조절·동일 프레임 촬영·브라우저 사진 기록·상담 카드 연결을 구현했습니다. 자세한 범위는 앱 README를 참고하세요.

## 공동 수정

외부 작업자는 Fork → 작업 브랜치 → Pull Request로 변경을 제안합니다. 공개 소스 링크가 운영 사이트 편집·배포 권한을 부여하지 않습니다. 직접 write 권한은 초대하지 않았습니다. 소유자가 검토·병합하고 기존 Sites 절차로 배포합니다. GitHub main 푸시는 운영 자동 배포가 아닙니다.

GitHub Actions는 구문 검사·자동 테스트·빌드·bob 기하 검사·기존 Lens 플러그인 mock을 실행하며 유료 API·카메라는 사용하지 않습니다. v5 로컬 검사 73개 통과와 실제 SDK의 합성 영상 통합 시험은 실제 스마트폰 검증과 구분합니다.

## 이전 Snap 작업

기본 경로는 브라우저 엔진입니다. 기존 Snap 드라이버와 제작 소스는 보존했지만 자체 Lens는 발행되지 않았습니다. 임시 GitHub Windows에서 Lens Studio 설치·도움말은 성공했고 실제 내보내기는 GPU 부재로 실패했습니다. 사용자 PC에는 설치하지 않았습니다. [진단 기록](HEADLESS.md)

별도 OpenAI 사진 분석·합성·상담은 API 크레딧 소진 이후 성공 미검증입니다. 키·토큰·.env.local·개인 사진은 저장소·Telegram에 공유하지 마세요. 이 저장소는 배포 Site 소스 b2fe533cfd3ef88d913aaac9a4b21e4c5ffda16d를 바탕으로 하며 운영 자격증명은 포함하지 않습니다.

[v5 클라우드 검사 성공 기록](https://github.com/KHANABBA/lookbom/actions/runs/52256967573): 앱73개·제작 플러그인mock4개·빌드·기하 검사가 통과했습니다. 검사 대상 커밋은 4358e8fba54c70d8145a85575cfa87979c5a9d23이며 이후 인계문/증거만 갱신했습니다.
