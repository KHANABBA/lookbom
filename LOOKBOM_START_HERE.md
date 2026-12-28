# LOOKBOM 개발 인계

이 패키지는 배포된 v4 앱 소스와 자체 단발 모델 제작 준비물을 포함합니다. **실시간 헤어 합성이 완성된 릴리스가 아닙니다.**

- 현재 앱: https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site
- 최신 작업 현황·수정 방법: [개발자 인계](LOOKBOM_개발자_인계.md)
- 기계 판독용 상태: [integration_status](LOOKBOM_integration_status.json)
- 자체 슬릭 보브 모델·생성 코드: [모델 제작 안내](LOOKBOM_lens_authoring/README.md)
- 소스: `LOOKBOM_interactive/`
- 파일별 SHA-256: `LOOKBOM_handoff_manifest.json`

코드와 모델은 수정 가능합니다. API 키·실제 토큰·사용자 사진·Git 자격증명·설치된 의존성은 전달하지 않습니다. 앱의 예시 이미지들은 기존 프로토타입 자산입니다. 공개 테스트 주소의 열람 권한은 소스 편집 권한과 다릅니다.

## 실행

Node.js와 npm이 있는 다른 작업자 PC에서:

```text
cd LOOKBOM_interactive
npm ci
npm run check
npm test
npm run build
npm start
```

로컬 앱은 `http://localhost:4173`을 사용합니다. 실제 AI·Snap 실행 설정은 소유자가 별도로 공급해야 합니다. `.env.example`만 포함돼 있으며 실제 `.env.local`은 없습니다.

## 먼저 해결할 항목

사용자는 비용 없는 Snap 엔진 활용을 선호하지만 현재 PC의 용량 문제로 Lens Studio 설치를 보류했습니다. 자체 헤어 Lens 제작을 마칠 별도 작업 PC 또는 허가된 원격 데스크톱이 필요합니다. 현재 ChatGPT 세션에는 해당 제작용 원격 데스크톱이 연결돼 있지 않습니다.

자체 bob 모델은 좌표·면 구성 검사를 통과한 구조 검증용 초안입니다. 기존 룩봄 슬릭 보브 스타일을 참고했지만 사실적 품질, 얼굴 맞춤, 긴 기존 머리 처리, 실제 추종은 아직 검증하지 않았습니다. 원래 스타일과 다른 stock 가발·염색 필터를 완성 기능으로 배포하지 않습니다.

헤어 Lens 제작·발행 → 실제 Lens ID 매핑 → 실기기 추종·촬영 검증 → Snap Production 심사·운영 설정 순서가 남아 있습니다. 미완성 AR을 운영 완료로 기록하지 않습니다.
