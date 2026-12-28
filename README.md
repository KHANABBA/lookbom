# LOOKBOM · 룩봄

고객이 방문 전에 원하는 헤어스타일을 준비하고 미용실과 상담하는 앱·플랫폼의 공동 개발 소스입니다.

**현재 실시간 헤어 AR은 개발 중입니다.** Snap Camera Kit 연결 코드와 자체 슬릭 보브 모델 초안을 포함하지만, 실제 헤어 Lens 빌드·발행·얼굴 추종·사실적 품질은 아직 검증하지 않았습니다. 기본 가발이나 염색 효과를 완성 기능으로 제공하지 않습니다.

- [현재 앱 열기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site)
- [외부 작업자 수정 방법](CONTRIBUTING.md)
- [현재 기능·검증 상태](LOOKBOM_integration_status.json)
- [자체 슬릭 보브 모델·생성 코드](LOOKBOM_lens_authoring/README.md)
- [상세 인계 문서](LOOKBOM_개발자_인계.md)

## 시작하기

Node.js 24와 npm으로 실행합니다.

```text
cd LOOKBOM_interactive
npm ci
npm run check
npm test
npm run build
npm start
```

로컬 주소는 http://localhost:4173 입니다. 소스는 LOOKBOM_interactive/ 아래에 있습니다. .env.example을 참고해 본인의 .env.local을 로컬에서 준비합니다. 저장소에 실제 API 키·앱 토큰·사용자 사진·계정 자격증명을 올리지 않습니다.

## 외부 작업자와 공동 수정

GitHub에 로그인하고 Fork → 작업 브랜치 → 수정 → Pull Request 순서로 제안할 수 있습니다. 직접 write 권한 초대는 별도이며, 공개 링크 자체가 운영 사이트 편집·배포 권한을 주지는 않습니다. 담당자가 검토·병합한 변경을 기존 Sites 배포 절차로 반영합니다.

## 헤드리스 검사

GitHub Actions의 표준 Ubuntu 러너에서 설치·구문 검사·자동 테스트·앱 빌드·자체 bob 모델의 기하 검사를 실행합니다. 유료 AI 호출이나 카메라 권한은 요청하지 않습니다. 이 검사는 실제 얼굴에서 헤어가 바뀌거나 추종하는지 확인하는 시험을 대신하지 않습니다.

[헤드리스 처리 범위와 남은 조건](HEADLESS.md)을 확인하세요.

## 남은 핵심 작업

1. 기존 룩봄 스타일 카드에 맞는 자체 헤어 모델·재질·얼굴 맞춤을 완성합니다.
2. 가림 처리와 기존 머리 처리 방법을 구현·검증합니다.
3. Camera Kit Web 호환 Lens를 제작·발행하고 실제 Lens ID만 매핑합니다.
4. 실기기에서 움직임 추종·캡처·카메라 종료를 검증합니다.
5. Snap Production 심사와 승인된 운영 설정을 마칩니다.

Lens Studio는 현재 사용자 PC에 설치하지 않았습니다. 별도 제작 환경이 필요합니다. Snap Easy Lens CLI는 공식 문서상 Camera Kit Web 미지원으로 표시돼 현재 앱의 대체 빌드 경로로 확정하지 않았습니다. 기존 사진 AI의 마지막 실제 요청은 API 크레딧 소진으로 실패했으며, 키를 넣었다는 이유만으로 생성 성공을 보장하지 않습니다.

## 기준 소스

배포 v4 기반 커밋: cc487fbf6d4422b883a849c7210dc6f869e0dafa. 이 GitHub 저장소는 외부 공동 작업용 소스이며 기존 Sites 저장소·운영 환경과 별개입니다. 모델·SDK 의존성의 라이선스 고지는 각 파일에 보존합니다.
