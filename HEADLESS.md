# 현재 기본 구조: 브라우저 실시간 미리보기

사용자가 무설치 브라우저 엔진을 선택하여 v6 기본 provider를 lookbom-web-ar로 변경했습니다. 실제 SDK VIDEO·Three·여섯 사진 머릿결과 부분 머리 정리의 합성 영상 통합 검사를 완료했고, 스마트폰 카메라 실검증은 남아 있습니다. API 키나 Lens Studio 설치 없이 동작합니다. GitHub CI는 소스 검사이며 실제 얼굴 시험은 아닙니다.

아래는 대체 이전 Snap 경로의 진단 기록입니다.

# 헤드리스 작업 범위

## 클라우드 Lens Studio 실측

사용자 동의를 받아 공식 Lens Studio 5.26을 임시 GitHub Windows 실행 환경에만 설치했습니다. 공식 설치 파일의 Snap Inc. 서명 검증과 기본 `--help` 실행은 성공했습니다. 실제 CLI 실행·내보내기 모드는 그래픽 장치를 확인하는 단계에서 `No Graphics Card is detected` 오류로 종료됐습니다. **도움말 실행 성공은 Lens 빌드 성공을 의미하지 않습니다.** [실측 로그](https://github.com/KHANABBA/lookbom/actions/runs/52252326283)

해당 작업의 녹색 상태는 진단 스크립트가 결과를 수집했다는 뜻입니다. 내부 Lens Studio 내보내기 프로세스는 종료 코드 1이었으며, 자체 헤어 Lens가 생성·발행되지 않았습니다. 현재 원인은 표준 Windows 실행 환경의 GPU 부재입니다. 전 세계 모든 클라우드 환경이 불가능하다는 결론으로 확대하지 않습니다.

`LOOKBOM_lens_authoring/cloud_plugin/`은 기본 프로젝트 생성, 자체 bob import, HeadCenter 부착, 깊이 가림, 스크립트 검사와 프로젝트 저장을 위한 소스입니다. mock Editor 테스트 4개는 통과했지만 실제 Lens Studio에서 이 플러그인을 실행하거나 완성 Lens를 내보낸 결과는 아직 없습니다.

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

이전 Snap 경로에서 남은 제작 단계는 자체 헤어 모델·얼굴 맞춤·가림을 완성하고, 허가된 Lens Studio 제작 환경에서 웹 호환 Lens를 만들고 발행한 뒤 실기기에서 검증하는 것입니다. [Camera Kit Lens 업로드](https://docs.lensstudio.com/develop/camera-kit/ar-content/upload-lenses)

