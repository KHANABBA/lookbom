# 룩봄 v5 개발 인계 시작

[앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [Telegram 전달문](TELEGRAM_HANDOFF.md) · [개발자 인계](LOOKBOM_개발자_인계.md)

무설치 브라우저 추적·자체 슬릭 보브 1종의 실험적 3D 미리보기를 배포했습니다. 실제 SDK 합성 영상 검사는 완료했고 스마트폰 전면 카메라 실사용 검증은 남아 있습니다. 실사 모발·기존 긴머리 제거·개인 모질 재현·나머지 5종은 추가 개발 대상입니다.

Node24에서 LOOKBOM_interactive 폴더로 이동한 뒤 npm ci → npm run check → npm test → npm run build → npm start 순서로 실행합니다. 기본 실시간 체험에는 API 키·Lens Studio가 필요하지 않습니다. 앱 첫 화면의 실시간 헤어 카메라에서 슬릭 보브를 직접 선택하세요.

외부 작업자는 Fork → 브랜치 → PR로 수정합니다. 공개 링크가 운영 편집·배포 권한을 부여하지 않습니다. 비밀키·토큰·.env.local·개인 사진은 포함하지 않았습니다. 파일별 SHA-256은 최신 SOURCE_MANIFEST.json을 사용하세요.
