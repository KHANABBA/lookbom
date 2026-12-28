# 외부 작업자 공동 수정

## 수정안 보내기

1. GitHub 로그인 후 저장소를 Fork합니다.
2. 자신의 Fork에서 fix/문제명 또는 feat/기능명 브랜치를 만듭니다.
3. LOOKBOM_interactive/에서 수정하고 npm ci, npm run check, npm test, npm run build를 실행합니다.
4. 원본 저장소의 main을 대상으로 Pull Request를 보냅니다. 바뀐 동작·검증 결과·아직 미검증인 부분을 적습니다.
5. 담당자가 검토·병합하고 기존 Sites 운영 배포에 반영합니다.

웹에서 작은 파일을 수정할 때도 GitHub의 편집 기능으로 자신의 Fork와 PR을 만들 수 있습니다. 다른 사람의 변경을 덮어쓰는 ZIP 교환보다 브랜치와 PR을 우선합니다.

## 파일 담당

- 고객 앱: LOOKBOM_interactive/web/client.js, client.css
- 미용실 플랫폼: LOOKBOM_interactive/web/salon.js, salon.css
- 사진 AI·상담: web/ai-ui.js, web/ai-advisor.js, worker/api.js
- 카메라·Snap: web/camera.js, web/snap-ar.js, web/ar-camera.js
- 자체 헤어 자산: LOOKBOM_lens_authoring/

여러 작업자가 같은 파일을 고칠 때는 작업 시작 전에 이슈나 PR에서 범위를 맞춥니다. main을 최신으로 반영한 뒤 충돌을 해결합니다.

## 설정과 테스트

.env.example에는 변수 이름과 예시만 있습니다. 실제 OPENAI_API_KEY, Snap 앱 토큰, .env.local, 개인 사진, Git 자격증명은 커밋·PR·이슈·스크린샷에 포함하지 않습니다. 각 작업자는 승인된 별도 설정을 사용합니다.

자동 테스트는 모의 API·SDK 검사입니다. 실제 유료 AI 호출과 실제 카메라·헤어 Lens 실험은 분리해 결과를 기록합니다. 테스트가 통과해도 헤어 품질이나 운영 승인이 완료된 것으로 기록하지 않습니다.

## 배포

이 저장소는 앱 자동 배포를 수행하지 않습니다. 공개 소스 권한과 Sites 편집·배포 권한은 다릅니다. 운영 배포 담당자는 검토한 커밋을 기존 프로젝트로 옮겨 정식 Sites 검사·저장·배포 흐름을 실행합니다. API 키와 배포 쓰기 자격증명은 외부 작업자에게 복사해 전달하지 않습니다.
