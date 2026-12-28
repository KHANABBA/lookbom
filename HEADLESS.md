# 헤드리스 작업 범위

앱 코드·모델 파일·공유 저장소는 화면 조작 없이 개발하고 검사할 수 있습니다. GitHub Actions의 표준 Ubuntu 러너에서 외부 작업자의 PR과 main 변경을 검사합니다. 현재 워크플로는 구문 검사, 모의 API·SDK 자동 테스트, 앱 빌드, 자체 bob 기하 검사를 실행합니다. 운영 배포·유료 AI 요청·카메라 접근은 포함하지 않습니다.

공개 저장소의 표준 GitHub 호스팅 러너는 현행 안내상 무료입니다. 큰 유료 러너나 캐시·빌드 산출물 업로드를 이 워크플로에 설정하지 않았습니다. [GitHub 비용 안내](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

## Camera Kit API와 제작 도구

현재 앱의 SDK 토큰으로 권한 있는 Lens 목록을 조회하고, 제작된 Lens를 로드·적용할 수 있습니다. 이 토큰이 자체 3D 모델을 Lens로 컴파일할 권한이나 서비스까지 제공한다는 공식 계약은 확인하지 못했습니다.

Lens Studio에는 headless·CLI 모드가 존재합니다. 다만 Camera Kit Web용 자체 Lens를 무설치 환경에서 컴파일하고 Lens Folder로 발행하는 전체 공개 CLI·REST 경로는 아직 확인하지 못했습니다. 이를 단순히 'Studio는 headless 불가'라고 해석하지 않습니다. [확장 API 개요](https://docs.lensstudio.com/develop/foundation/lens-studio-workflow/extending-lens-studio/overview)

공식 Lens Studio MCP 절차는 지원 버전의 Lens Studio를 실행하고 프로젝트를 먼저 열어 두는 방식입니다. 현재 세션에는 해당 제작용 원격 PC가 연결되어 있지 않습니다. [공식 MCP 설정](https://docs.lensstudio.com/build-with-ai/clad/set-up/mcp-server)

## 대체 경로를 바로 적용하지 않은 이유

- Easy Lens CLI는 터미널 빌드·발행 기능이 있지만 공식 문서상 Camera Kit Web·Mobile 미지원으로 표시돼 있습니다. [시작 안내](https://docs.lensstudio.com/build-with-ai/easy-lens/getting-started), [지원 범위](https://docs.lensstudio.com/build-with-ai/easy-lens/easy-lens-overview)
- SPECS의 SPK CI 발행은 다른 대상 플랫폼입니다. Camera Kit 발행으로 바꾸어 설명하지 않습니다.
- HTML ZIP 방식 Web Lens는 Snapchat의 별도 실행 환경이며 카메라 접근이 없어 현재 실시간 헤어 AR 대안이 아닙니다. [Web Lens 기능](https://developers.snap.com/web-lenses/capabilities)

현재 남은 제작 경로는 자체 헤어 모델·얼굴 맞춤·가림을 완성하고, 허가된 Lens Studio 제작 환경에서 웹 호환 Lens를 만들고 발행한 뒤 실기기에서 검증하는 것입니다. [Camera Kit Lens 업로드](https://docs.lensstudio.com/develop/camera-kit/ar-content/upload-lenses)
